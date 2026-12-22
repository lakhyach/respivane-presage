import { visualTempo, hitQuality, relativeTrace, ribbonContour, surfaceBandPoint } from '/engine.mjs';

const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const trace = $('trace'), tx = trace.getContext('2d');
const dial = $('dial').getContext('2d');
const scope = $('scope').getContext('2d');
const traceSamples = [];
let traceStamp = null, traceAt = 0, traceSampleAt = 0, traceMotion = 0, scaledTrace = null, traceStable = false;
let rateStamp = null;
let fieldAspect=1;
const resizeField=()=>{
  const width=canvas.clientWidth, height=canvas.clientHeight;
  if(!width||!height)return;
  fieldAspect=height/width;
  canvas.width=1000;canvas.height=Math.round(1000*fieldAspect);
  if(reduced.matches)field(0);
};
new ResizeObserver(resizeField).observe(canvas);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const orbit={yaw:0,pitch:0,zoom:1,dirty:true};
const view={yaw:0,pitch:0,zoom:1};
let dispersed=false, dispersion=0, rippleClock=0, rippleOrigin=[0,0], rippleAge=Infinity, easedTempo=0;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
function toggleDispersion(origin=[0,0]){
  dispersed=!dispersed;
  rippleOrigin=origin;rippleAge=0;orbit.dirty=true;
  $('disperse').textContent=dispersed?'Reassemble':'Disperse';
  $('disperse').setAttribute('aria-pressed',String(dispersed));
  $('orbitHelp').textContent=dispersed?'Drag to orbit · Click to reassemble':'Drag to orbit · Click to disperse';
}
let drag=null;
function changeOrbit(yaw=0,pitch=0,zoom=1){
  orbit.yaw+=yaw;
  orbit.pitch=Math.max(-1.15,Math.min(1.15,orbit.pitch+pitch));
  orbit.zoom=Math.max(.7,Math.min(1.4,orbit.zoom*zoom));
  orbit.dirty=true;
}
function resetOrbit(){
  Object.assign(orbit,{yaw:0,pitch:0,zoom:1,dirty:true});
  if(dispersed)toggleDispersion();
}
function easeView(dt){
  const blend=reduced.matches?1:1-Math.exp(-dt*8);
  const targetTempo=live()?visualTempo(server.rate):0;
  easedTempo+= (targetTempo-easedTempo)*(1-Math.exp(-dt*3));
  const scaled=Date.now()-traceAt<5000&&live()?scaledTrace:null;
  const traceTarget=scaled?.at(-1)??0;
  traceMotion+=(traceTarget-traceMotion)*(reduced.matches?1:1-Math.exp(-dt*4));
  let moving=false;
  for(const key of ['yaw','pitch','zoom']){
    const delta=orbit[key]-view[key];
    view[key]=Math.abs(delta)<.0001?orbit[key]:view[key]+delta*blend;
    moving ||= view[key]!==orbit[key];
  }
  const target=dispersed?1:0;
  dispersion=reduced.matches?target:dispersion+(target-dispersion)*blend*.7;
  if(Math.abs(target-dispersion)<.001)dispersion=target;
  rippleAge+=dt;
  rippleClock+=dt*(1+easedTempo/12);
  return moving||dispersion!==target||rippleAge<2;
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,moved:false};
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>5)drag.moved=true;
  if(!drag.moved)return;
  changeOrbit((e.clientX-drag.x)*.008,(e.clientY-drag.y)*.008);
  drag.x=e.clientX;drag.y=e.clientY;
});
function endDrag(e){
  if(drag?.id!==e.pointerId)return;
  if(e.type==='pointerup'&&!drag.moved){
    const rect=canvas.getBoundingClientRect();
    toggleDispersion([clamp((e.clientX-rect.left)/rect.width*2-1,-1,1),clamp((e.clientY-rect.top)/rect.height*2-1,-1,1)]);
  }
  drag=null;canvas.classList.remove('dragging');
}
canvas.addEventListener('pointerup',endDrag);
canvas.addEventListener('pointercancel',endDrag);
canvas.addEventListener('lostpointercapture',endDrag);
canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey)return;
  e.preventDefault();
  changeOrbit(0,0,Math.exp(-Math.max(-100,Math.min(100,e.deltaY))*.002));
},{passive:false});
canvas.addEventListener('keydown',e=>{
  const actions={
    ArrowLeft:()=>changeOrbit(-.12),ArrowRight:()=>changeOrbit(.12),
    ArrowUp:()=>changeOrbit(0,-.12),ArrowDown:()=>changeOrbit(0,.12),
    '+':()=>changeOrbit(0,0,1.1),'=':()=>changeOrbit(0,0,1.1),
    '-':()=>changeOrbit(0,0,1/1.1),'0':resetOrbit,
    Enter:()=>{if(!e.repeat)toggleDispersion()}
  };
  if(actions[e.key]){e.preventDefault();actions[e.key]()}
});
$('resetOrbit').addEventListener('click',resetOrbit);
$('disperse').addEventListener('click',()=>toggleDispersion());
let server = { status: 'idle', rate: null, message: 'Camera is off.' };
let score = 0, phase = 0, playPhase = 0, last = 0, lastSignal = 0, frame = 0;
let recorder = null, recording = false, chunks = [], lastSample = 0, lastLabel = '';
const history = [], bands = [];
const colors = ['#e2e0dc','#d2b993','#a4a3a7','#f2f0ec'];
const live = () => server.status === 'live' && Date.now() - lastSignal < 20000;
const active = live;
const traceReady = () => live() && Date.now()-traceAt<5000 && scaledTrace!==null;
const time = () => new Date().toISOString().slice(11,19);
const views={
  '#field':{id:'field'},
  '#telemetry':{id:'signal',eyebrow:'INSTRUMENTS / 02',title:'Signal monitor',description:'Inspect the current input, recent readings and processing path.'},
  '#controls':{id:'session',eyebrow:'WORKSPACE / 03',title:'Session studio',description:'Manage capture, recording and the interactive field.'},
};
function updateNavigation(){
  const current=Object.hasOwn(views,location.hash)?location.hash:'#field';
  const view=views[current];
  document.querySelector('.console').dataset.view=view.id;
  $('viewHeading').hidden=view.id==='field';
  if(view.id!=='field'){
    $('viewEyebrow').textContent=view.eyebrow;
    $('viewTitle').textContent=view.title;
    $('viewDescription').textContent=view.description;
  }
  document.querySelectorAll('.nav a').forEach(a=>{
    if(a.getAttribute('href')===current)a.setAttribute('aria-current','page');
    else a.removeAttribute('aria-current');
  });
}
document.querySelectorAll('.nav a, .brand').forEach(a=>a.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  const hash=a.getAttribute('href');
  if(location.hash!==hash)historyPush(hash);
  updateNavigation();
  window.scrollTo({top:0,behavior:'instant'});
}));
function historyPush(hash){window.history.pushState(null,'',hash)}
window.addEventListener('hashchange',updateNavigation);
window.addEventListener('popstate',updateNavigation);
updateNavigation();
function log(message) {
  const li = document.createElement('li'), stamp = document.createElement('time');
  stamp.textContent = time() + ' UTC'; li.append(stamp, message); $('log').prepend(li);
  while ($('log').children.length > 4) $('log').lastChild.remove();
}
function cells(id, count) {
  $(id).replaceChildren(...Array.from({length:count}, () => document.createElement('i')));
}
cells('meter', 16); cells('segments', 18); cells('bands', 12);
function drawTrace() {
  const w = trace.width, h = trace.height;
  tx.clearRect(0,0,w,h); tx.strokeStyle = '#29292c'; tx.lineWidth = 1;
  for(let y=0;y<h;y+=25){tx.beginPath();tx.moveTo(0,y);tx.lineTo(w,y);tx.stroke()}
  if (!history.length) return;
  tx.strokeStyle = '#e2e0dc'; tx.lineWidth = 2.5; tx.beginPath();
  history.forEach((v,i) => {
    const x = i * w / Math.max(1,history.length-1), y = h - 8 - Math.min(40,v) / 40 * (h-16);
    if(i) tx.lineTo(x,y); else tx.moveTo(x,y);
  }); tx.stroke();
}
function sample(rate) {
  if (Date.now()-lastSample < 1000) return;
  lastSample=Date.now(); history.push(rate); if(history.length>60) history.shift(); drawTrace();
}
function render() {
  const isLive=live(), running=active(), busy=!['idle','error'].includes(server.status);
  const label=isLive?'LIVE':server.status==='starting'?'CONNECTING':server.status==='error'?'ERROR':'STANDBY';
  if(label!==lastLabel){log('Field state / '+label);lastLabel=label}
  $('connection').textContent=label; document.querySelector('.status').classList.toggle('live',running);
  $('mode').textContent=isLive?'LIVE FIELD':'STANDBY FIELD';
  $('rate').textContent=isLive?server.rate.toFixed(1):'—';
  $('source').textContent=isLive?'Camera':busy?'Starting':'Offline';
  $('readSource').textContent=isLive?'SMARTSPECTRA':'OFFLINE';
  $('fieldInput').textContent=isLive?'SDK SIGNAL':'OFFLINE';
  $('routeCapture').textContent=isLive?'ON':busy?'START':'OFF';
  $('routeDecode').textContent=isLive?'VALID':'WAIT';
  $('routeMap').textContent=running?'ACTIVE':'WAIT';
  $('routeRender').textContent=running?'ACTIVE':'IDLE';
  $('validation').textContent=isLive?(server.rateQuality==='stable'?'Stable':'Provisional'):busy?'Pending':'Waiting';
  $('quality').textContent=isLive?(server.rateQuality==='stable'?'STABLE':'PROVISIONAL'):'OFFLINE';
  $('camera').textContent=busy?'ON':'OFF'; $('recStatus').textContent=recording?'ON':'OFF';
  $('bridge').textContent=events.readyState===EventSource.OPEN?'CONNECTED':'RECONNECTING';
  $('config').textContent=typeof server.configured==='boolean'?(server.configured?'LOADED':'MISSING'):'UNKNOWN';
  $('auth').textContent=(server.auth||'unverified').toUpperCase();
  $('pipelineState').textContent=isLive?'LIVE':busy?'CONNECTING':'STANDBY';
  $('outputRead').textContent=score+' BANDS / LOCAL';
  $('message').textContent=server.status==='live'&&!isLive?'Signal is stale. Reposition or end the session.':server.message;
  $('sourceTab').classList.toggle('selected',isLive);


  $('sourceTab').disabled=busy||recording;
  $('progress').style.width=running?'100%':busy?'50%':'0%';
  $('consent').disabled=busy||recording;
  $('weave').disabled=!traceReady()||bands.length>=12; $('record').disabled=!isLive&&!recording; $('stop').disabled=!busy;
  $('undoBand').disabled=!bands.length||recording; $('clearBands').disabled=!bands.length||recording;
  $('exportArt').disabled=!bands.length||recording;
  $('score').textContent=String(score).padStart(2,'0');
  $('samples').textContent=String(history.length).padStart(2,'0')+' SAMPLES';
  const stage=running?16:busy?8:0, rate=isLive?server.rate:0;
  [...$('meter').children].forEach((el,i)=>el.className=i<stage?'on':'');
  [...$('segments').children].forEach((el,i)=>el.className=i<Math.round(Math.min(40,rate)/40*18)?'on':'');
  [...$('bands').children].forEach((el,i)=>{el.style.background=bands[i]?.color||''});
  if(recording&&!isLive) finishRecording();
}
async function command(path) {
  try {
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!response.ok) throw new Error(); server=await response.json();
  } catch {server={status:'error',rate:null,message:'Local server unavailable. Restart Respivane and try again.'}}
  render();
}
const events=new EventSource('/events');
events.onmessage=({data})=>{
  const next=JSON.parse(data);
  if(next.status==='live'&&typeof next.rate==='number'){
    lastSignal=Date.now();
    if(next.rateStamp==null||next.rateStamp!==rateStamp){sample(next.rate);rateStamp=next.rateStamp}
    traceStable=next.trace?.stable===true;
    if(next.trace&&next.trace.timestamp!==traceStamp){
      traceStamp=next.trace.timestamp;traceAt=Date.now();
      if(traceAt-traceSampleAt>=200){
        traceSampleAt=traceAt;traceSamples.push(next.trace.value);
        if(traceSamples.length>100)traceSamples.shift();
        scaledTrace=relativeTrace(traceSamples);
      }
    }
  }else{traceSamples.length=0;traceStamp=null;traceAt=0;traceSampleAt=0;scaledTrace=null;rateStamp=null}
  server=next; render();
};
events.onerror=()=>{lastSignal=0;server={status:'error',rate:null,message:'Connection lost. Reconnect to the local server.'};render()};
$('consent').onclick=()=>{$('agree').checked=false;$('confirm').disabled=true;$('dialog').showModal()};
$('sourceTab').onclick=()=>$('consent').click();

$('agree').onchange=()=>{$('confirm').disabled=!$('agree').checked};
$('dialog').addEventListener('close',()=>{
  if($('dialog').returnValue==='start'&&$('agree').checked){reset(false);void command('/start')}
  $('dialog').returnValue='';
});
function reset(clearArtwork=true){if(clearArtwork){score=0;bands.length=0}phase=0;playPhase=0;history.length=0;traceSamples.length=0;traceStamp=null;traceAt=0;traceSampleAt=0;traceMotion=0;scaledTrace=null;lastSample=0;drawTrace();$('feedback').textContent='Catch the indicator inside the center window.'}

$('stop').onclick=()=>{reset(false);if(!['idle','error'].includes(server.status))void command('/stop');else render()};
function weave(){
  if(!traceReady()||bands.length>=12)return;
  const quality=hitQuality(playPhase);
  $('feedback').textContent=quality==='Outside window'?'Outside the window. Try again.':quality+' · band woven.';
  if(quality!=='Outside window'){
    const contour=ribbonContour(scaledTrace);
    if(!contour)return;
    score++;bands.push({color:colors[(score-1)%colors.length],contour});orbit.dirty=true;log('Band woven / '+quality);
  }
  render();
}
$('weave').onclick=weave;
$('undoBand').onclick=()=>{if(bands.length&&!recording){bands.pop();score=bands.length;orbit.dirty=true;render()}};
$('clearBands').onclick=()=>{if(bands.length&&!recording&&confirm('Clear all woven bands from this artwork?')){bands.length=0;score=0;orbit.dirty=true;render()}};
$('exportArt').onclick=()=>{
  if(!bands.length||recording)return;
  field(reduced.matches?0:performance.now()/1000);
  const output=document.createElement('canvas');output.width=canvas.width;output.height=canvas.height;
  const paint=output.getContext('2d');paint.fillStyle='#050505';paint.fillRect(0,0,output.width,output.height);paint.drawImage(canvas,0,0);
  output.toBlob(blob=>{
    if(!blob){$('feedback').textContent='Artwork export failed. Try again.';return}
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download='respivane-woven-field.png';link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
    $('feedback').textContent='Artwork exported locally.';
  },'image/png');
};
document.addEventListener('keydown',e=>{
  if(e.code==='Space'&&!e.repeat&&!$('dialog').open&&!['BUTTON','INPUT','A'].includes(document.activeElement?.tagName)){e.preventDefault();weave()}
});

// A Fibonacci surface avoids visible latitude seams in the projected field.
const points=[], count=34000, golden=Math.PI*(3-Math.sqrt(5));
for(let i=0;i<count;i++){
  const y=1-2*(i+.5)/count, radius=Math.sqrt(1-y*y), angle=i*golden;
  const x=Math.cos(angle)*radius,z=Math.sin(angle)*radius;
  const jitterX=(Math.sin(i*127.1+311.7)*43758.5453)%1;
  const jitterY=(Math.sin(i*269.5+183.3)*24634.6345)%1;
  points.push([x,y,z,Math.atan2(z,x),Math.acos(y),jitterX,jitterY]);
}
function field(t){
  ctx.setTransform(1,0,0,canvas.height/800,0,0);
  const w=1000,h=800,cx=w/2,cy=h*.49;
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle='#a5a3a126';ctx.lineWidth=1;
  for(let k=0;k<5;k++){
    ctx.beginPath();
    for(let j=0;j<=160;j++){
      const a=j/160*Math.PI*2, r=1+.065*Math.sin(3*a+k*.4)+.035*Math.cos(5*a-k*.3);
      const x=cx+Math.cos(a)*(325+k*24)*r,y=cy+Math.sin(a)*(228+k*20)*r;
      if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  }
  const pulse=active()?(Date.now()-traceAt<5000&&scaledTrace?traceMotion*.055:Math.sin(phase*Math.PI*2)*.045):0;
  const turn=t*.085+view.yaw, ct=Math.cos(turn),st=Math.sin(turn);
  const cp=Math.cos(view.pitch),sp=Math.sin(view.pitch);
  // Compensate for the viewport aspect ratio so the projected volume stays round.
  const aspect=Math.min(1.2,fieldAspect*1000/800);
  const groups=Array.from({length:9},()=>[]);
  const projected=new Float64Array(3);
  // The surface and its woven contours share every deformation and camera transform.
  function project(sx,sy,sz,u,v,jx,jy){
    const ripple=1+.13*Math.sin(3*u+2*v+t*.42)+.075*Math.cos(5*u-3*v-t*.27)+.025*Math.sin(7*u+4*v+t*.18)+pulse;
    const x0=sx*ripple*(1-.16*sy)+.10*sy*sy, y0=sy*ripple, z0=sz*ripple;
    const x=x0*ct+z0*st,z=-x0*st+z0*ct;
    const yBase=y0*.88-z*.28,zBase=y0*.28+z*.88;
    const yy=yBase*cp-zBase*sp,zz=yBase*sp+zBase*cp;
    let px=cx+x*405*aspect*view.zoom*(1+zz*.09)+jx*.65,py=cy+yy*300*view.zoom*(1+zz*.09)+jy*.65;
    if(dispersion>0||rippleAge<2){
      const nx=(px-cx)/405,ny=(py-cy)/300;
      const distance=Math.hypot(nx-rippleOrigin[0],ny-rippleOrigin[1]);
      // A traveling wave follows the click, then settles into a gentle floating cloud.
      const wave=reduced.matches?0:Math.sin(distance*13-rippleAge*10)*Math.exp(-rippleAge*2)*Math.exp(-Math.abs(distance-rippleAge*1.5)*3);
      const drift=reduced.matches?0:Math.sin(rippleClock*1.4+u*3+v*4);
      const spread=dispersion*(-.26+.07*drift)+wave*.10;
      px+=nx*405*spread+dispersion*(jx*32+Math.sin(rippleClock+v*5)*20*(reduced.matches?0:1));
      py+=ny*300*spread+dispersion*(jy*25+Math.cos(rippleClock*.8+u*4)*18*(reduced.matches?0:1));
    }
    projected[0]=px;projected[1]=py;projected[2]=zz;
  }
  for(const [sx,sy,sz,u,v,jx,jy] of points){
    project(sx,sy,sz,u,v,jx,jy);
    const [px,py,zz]=projected;
    const depth=zz>.35?2:zz>-.35?1:0;
    const tint=sy<-.25&&Math.sin(u*2-v*2+t*.15)>-.5?2:sy>.15?0:1;
    groups[depth*3+tint].push(px,py);
  }
  const shades=['#555456','#646366','#726656','#858487','#a5a3a2','#aa967c','#c5c3c1','#e4e2de','#dbc4a2'];
  const bandSegments=Array.from({length:3},()=>[]);
  const bandParticles=Array.from({length:3},()=>[]);
  bands.forEach(({color,contour},index)=>{
    const vertices=contour.map((value,j)=>{
      const a=j/contour.length*Math.PI*2;
      const [x,y,z]=surfaceBandPoint(a,value,index);
      project(x,y,z,Math.atan2(z,x),Math.acos(y),0,0);
      return Array.from(projected);
    });
    for(let j=0;j<vertices.length;j++){
      const a=vertices[j],b=vertices[(j+1)%vertices.length],depth=(a[2]+b[2])/2;
      bandSegments[depth>.35?2:depth>-.35?1:0].push([a,b,color]);
    }
    // Release the contour into drifting particles as the field disperses.
    if(dispersion>.001)for(let j=0;j<contour.length*3;j++){
      const position=j/3, left=Math.floor(position), fraction=position-left;
      const value=contour[left]*(1-fraction)+contour[(left+1)%contour.length]*fraction;
      const a=j/(contour.length*3)*Math.PI*2;
      const [x,y,z]=surfaceBandPoint(a,value,index);
      const seed=j+index*997;
      const jx=(Math.sin(seed*127.1+311.7)*43758.5453)%1;
      const jy=(Math.sin(seed*269.5+183.3)*24634.6345)%1;
      project(x,y,z,Math.atan2(z,x),Math.acos(y),jx,jy);
      const [px,py,depth]=projected;
      bandParticles[depth>.35?2:depth>-.35?1:0].push([px,py,color]);
    }
  });
  groups.forEach((p,g)=>{
    ctx.fillStyle=shades[g]; const size=g>5?1.8:1.5;
    for(let i=0;i<p.length;i+=2)ctx.fillRect(p[i],p[i+1],size,size);
    // Draw each depth slice with the corresponding particle layer.
    if(g%3===2){
      ctx.lineWidth=1.6;ctx.lineCap='round';
      for(const [a,b,color] of bandSegments[Math.floor(g/3)]){
        ctx.strokeStyle=color;ctx.globalAlpha=.82*(1-dispersion);ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
      }
      ctx.globalAlpha=dispersion;
      for(const [x,y,color] of bandParticles[Math.floor(g/3)]){
        ctx.fillStyle=color;ctx.fillRect(x,y,1.8,1.8);
      }
      ctx.globalAlpha=1;
    }
  });
  ctx.strokeStyle='#aaa8a85c';ctx.lineWidth=1;
  for(const [x,y,sx,sy] of [[105,110,1,1],[895,110,-1,1],[105,675,1,-1],[895,675,-1,-1]]){
    ctx.beginPath();ctx.moveTo(x+18*sx,y);ctx.lineTo(x,y);ctx.lineTo(x,y+18*sy);ctx.stroke();
  }
  if(recording){
    ctx.fillStyle='#090909df';ctx.fillRect(18,12,420,60);ctx.fillRect(18,h-70,510,54);
    ctx.textAlign='left';ctx.fillStyle='#f0eff0';ctx.font='bold 22px Consolas, monospace';
    ctx.fillText('RESPIVANE / SMARTSPECTRA',30,39);
    ctx.font='15px Consolas, monospace';ctx.fillStyle='#d2b993';ctx.fillText('LIVE SDK SIGNAL  •  LOCAL CANVAS',30,60);
    ctx.fillStyle='#f0eff0';ctx.font='bold 20px Consolas, monospace';
    ctx.fillText('BREATHING  '+(live()?server.rate.toFixed(1):'—')+' / MIN',30,h-40);
    ctx.font='15px Consolas, monospace';ctx.fillText('BANDS / '+score,360,h-40);
    ctx.fillStyle='#505050';ctx.fillRect(30,h-29,470,5);
    ctx.fillStyle='#d2b993';ctx.fillRect(30,h-29,470*playPhase,5);
  }
}
function drawDial(){
  const c=55;dial.clearRect(0,0,110,110);
  dial.strokeStyle='#444448';dial.lineWidth=2;
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18;dial.beginPath();
    dial.moveTo(c+Math.cos(a)*39,c+Math.sin(a)*39);
    dial.lineTo(c+Math.cos(a)*(i%3===0?48:44),c+Math.sin(a)*(i%3===0?48:44));dial.stroke();
  }
  dial.strokeStyle='#e2e0dc';dial.lineWidth=3;dial.beginPath();
  dial.arc(c,c,32,-Math.PI/2,-Math.PI/2+Math.max(.005,phase)*Math.PI*2);dial.stroke();
  dial.fillStyle='#d2b993';dial.beginPath();dial.arc(c+Math.cos(phase*Math.PI*2-Math.PI/2)*32,c+Math.sin(phase*Math.PI*2-Math.PI/2)*32,4,0,Math.PI*2);dial.fill();
}
function drawScope(){
  const w=400,h=100;
  scope.clearRect(0,0,w,h);scope.lineWidth=1;scope.strokeStyle='#303034';
  for(let y=0;y<h;y+=25){scope.beginPath();scope.moveTo(0,y);scope.lineTo(w,y);scope.stroke()}
  const scaled=active()&&Date.now()-traceAt<5000?scaledTrace:null;
  $('scopeStatus').textContent=scaled?(traceStable?'LIVE':'PROVISIONAL'):active()?'CALIBRATING':'OFF';
  if(!scaled)return;
  scope.strokeStyle='#e2e0dc';scope.lineWidth=2;scope.beginPath();
  scaled.forEach((v,i)=>{
    const x=i*w/Math.max(1,scaled.length-1),y=h/2-v*(h*.34);
    if(i===0)scope.moveTo(x,y);else scope.lineTo(x,y);
  });scope.stroke();
}
function draw(t){
  if(last && t-last<28){requestAnimationFrame(draw);return}
  const dt=Math.min(.05,(t-(last||t))/1000);last=t;
  if(active())phase=(phase+dt*easedTempo/60)%1;
  const settling=easeView(dt);
  const hasTrace=traceReady();
  playPhase=hasTrace?clamp((traceMotion+1)/2,0,1):phase;
  $('needle').style.left=(playPhase*100)+'%';
  $('trackSource').textContent=hasTrace?'CHEST TRACE':active()?'RATE PACED':'OFF';
  if(document.querySelector('.console').dataset.view!=='signal'&&(!reduced.matches||orbit.dirty||settling)){
    field(reduced.matches?0:t/1000);orbit.dirty=false;
  }
  drawDial();drawScope();
  requestAnimationFrame(draw);
}
function finishRecording(){if(recorder&&recorder.state!=='inactive')recorder.stop();recording=false;$('record').textContent='Record live demo';}
$('record').onclick=()=>{
  if(recording){finishRecording();render();return}
  if(!live()||!canvas.captureStream||typeof MediaRecorder==='undefined')return;
  const stream=canvas.captureStream(30);
  try{recorder=new MediaRecorder(stream,{mimeType:'video/webm'})}
  catch{stream.getTracks().forEach(t=>t.stop());$('feedback').textContent='WebM recording unavailable in this browser.';return}
  chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onstop=async()=>{
    stream.getTracks().forEach(t=>t.stop());
    const blob=new Blob(chunks,{type:'video/webm'});
    try{
      const response=await fetch('/recording',{method:'POST',headers:{'Content-Type':'video/webm'},body:blob});
      if(!response.ok)throw new Error();
      const result=await response.json();
      $('feedback').textContent='Demo saved locally: '+result.file;
    }catch{$('feedback').textContent='Local save failed. The browser download is still available.'}
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=url;a.download='respivane-live-demo.webm';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  };
  recorder.start();recording=true;$('record').textContent='Finish & download demo';render();
};
window.addEventListener('pagehide',()=>{
  if(!['idle','error'].includes(server.status))navigator.sendBeacon('/stop',new Blob(['{}'],{type:'application/json'}));
});
function tick(){$('clock').textContent=time()+' UTC';render()}
setInterval(tick,1000);tick();drawTrace();requestAnimationFrame(draw);
