import { visualTempo, hitQuality } from '/engine.mjs';

const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const trace = $('trace'), tx = trace.getContext('2d');
const dial = $('dial').getContext('2d');
const scope = $('scope').getContext('2d'), phaseHistory = [];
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
let drag=null;
function changeOrbit(yaw=0,pitch=0,zoom=1){
  orbit.yaw+=yaw;
  orbit.pitch=Math.max(-1.15,Math.min(1.15,orbit.pitch+pitch));
  orbit.zoom=Math.max(.7,Math.min(1.4,orbit.zoom*zoom));
  orbit.dirty=true;
}
function resetOrbit(){
  Object.assign(orbit,{yaw:0,pitch:0,zoom:1,dirty:true});
}
canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add('dragging');
});
canvas.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  changeOrbit((e.clientX-drag.x)*.008,(e.clientY-drag.y)*.008);
  drag.x=e.clientX;drag.y=e.clientY;
});
function endDrag(e){
  if(drag?.id!==e.pointerId)return;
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
    '-':()=>changeOrbit(0,0,1/1.1),'0':resetOrbit
  };
  if(actions[e.key]){e.preventDefault();actions[e.key]()}
});
$('resetOrbit').addEventListener('click',resetOrbit);
let server = { status: 'idle', rate: null, message: 'Camera is off.' };
let preview = false, score = 0, phase = 0, last = 0, lastSignal = 0, frame = 0;
let recorder = null, recording = false, chunks = [], lastSample = 0, lastLabel = '';
const history = [], bands = [];
const colors = ['#e2e0dc','#d2b993','#a4a3a7','#f2f0ec'];
const live = () => server.status === 'live' && Date.now() - lastSignal < 20000;
const active = () => preview || live();
const time = () => new Date().toISOString().slice(11,19);
const views={
  '#field':{id:'field'},
  '#telemetry':{id:'signal',eyebrow:'INSTRUMENTS / 02',title:'Signal monitor',description:'Inspect the current input, recent readings and processing path.'},
  '#controls':{id:'session',eyebrow:'WORKSPACE / 03',title:'Session studio',description:'Manage capture, preview, recording and the interactive field.'},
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
  tx.strokeStyle = preview ? '#d2b993' : '#e2e0dc'; tx.lineWidth = 2.5; tx.beginPath();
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
  const label=preview?'SAMPLE':isLive?'LIVE':server.status==='starting'?'CONNECTING':server.status==='error'?'ERROR':'STANDBY';
  if(label!==lastLabel){log('Field state / '+label);lastLabel=label}
  $('connection').textContent=label; document.querySelector('.status').classList.toggle('live',running);
  $('mode').textContent=preview?'SIMULATED FIELD':isLive?'LIVE FIELD':'STANDBY FIELD';
  $('rate').textContent=preview?'12.0':isLive?server.rate.toFixed(1):'—';
  $('source').textContent=preview?'Sample':isLive?'Camera':busy?'Starting':'Offline';
  $('readSource').textContent=preview?'SAMPLE':isLive?'SMARTSPECTRA':'OFFLINE';
  $('fieldInput').textContent=preview?'SAMPLE':isLive?'SDK SIGNAL':'OFFLINE';
  $('routeCapture').textContent=isLive?'ON':busy?'START':'OFF';
  $('routeDecode').textContent=isLive?'VALID':preview?'SIM':'WAIT';
  $('routeMap').textContent=running?'ACTIVE':'WAIT';
  $('routeRender').textContent=running?'ACTIVE':'IDLE';
  $('validation').textContent=preview?'Simulated':isLive?'Valid':busy?'Pending':'Waiting';
  $('quality').textContent=preview?'SAMPLE':isLive?'VALID':'OFFLINE';
  $('camera').textContent=busy?'ON':'OFF'; $('recStatus').textContent=recording?'ON':'OFF';
  $('bridge').textContent=events.readyState===EventSource.OPEN?'CONNECTED':'RECONNECTING';
  $('config').textContent=typeof server.configured==='boolean'?(server.configured?'LOADED':'MISSING'):'UNKNOWN';
  $('auth').textContent=(server.auth||'unverified').toUpperCase();
  $('pipelineState').textContent=preview?'SAMPLE':isLive?'LIVE':busy?'CONNECTING':'STANDBY';
  $('tempo').textContent=running?visualTempo(preview?12:server.rate).toFixed(1)+' CYC/MIN':'OFF';
  $('outputRead').textContent=score+' BANDS / LOCAL';
  $('message').textContent=preview?'Simulated input. No camera is active.':server.status==='live'&&!isLive?'Signal is stale. Reposition or end the session.':server.message;
  $('sourceTab').classList.toggle('selected',!preview); $('sampleTab').classList.toggle('selected',preview);
  $('sourceTab').setAttribute('aria-pressed',String(!preview));
  $('sampleTab').setAttribute('aria-pressed',String(preview));
  $('sourceTab').disabled=busy||recording; $('sampleTab').disabled=busy||recording||preview;
  $('progress').style.width=running?'100%':busy?'50%':'0%';
  $('consent').disabled=busy||recording; $('preview').disabled=busy||recording||preview;
  $('weave').disabled=!running; $('record').disabled=!isLive&&!recording; $('stop').disabled=!preview&&!busy;
  $('score').textContent=String(score).padStart(2,'0');
  $('samples').textContent=String(history.length).padStart(2,'0')+' SAMPLES';
  const stage=running?16:busy?8:0, rate=preview?12:isLive?server.rate:0;
  [...$('meter').children].forEach((el,i)=>el.className=i<stage?'on':'');
  [...$('segments').children].forEach((el,i)=>el.className=i<Math.round(Math.min(40,rate)/40*18)?'on':'');
  [...$('bands').children].forEach((el,i)=>{el.style.background=bands[i]||''});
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
  if(next.status==='live'&&typeof next.rate==='number'){lastSignal=Date.now();sample(next.rate)}
  server=next; if(!['idle','error'].includes(next.status)) preview=false; render();
};
events.onerror=()=>{lastSignal=0;server={status:'error',rate:null,message:'Connection lost. Reconnect to the local server.'};render()};
$('consent').onclick=()=>{$('agree').checked=false;$('confirm').disabled=true;$('dialog').showModal()};
$('sourceTab').onclick=()=>$('consent').click();
$('sampleTab').onclick=()=>$('preview').click();
$('agree').onchange=()=>{$('confirm').disabled=!$('agree').checked};
$('dialog').addEventListener('close',()=>{
  if($('dialog').returnValue==='start'&&$('agree').checked){preview=false;reset();void command('/start')}
  $('dialog').returnValue='';
});
function reset(){score=0;phase=0;bands.length=0;history.length=0;phaseHistory.length=0;lastSample=0;drawTrace();$('feedback').textContent='Catch the indicator inside the center window.'}
$('preview').onclick=()=>{preview=true;reset();render()};
$('stop').onclick=()=>{preview=false;reset();if(!['idle','error'].includes(server.status))void command('/stop');else render()};
function weave(){
  if(!active())return;
  const quality=hitQuality(phase);
  $('feedback').textContent=quality==='Outside window'?'Outside the window. Try again.':quality+' · band woven.';
  if(quality!=='Outside window'){score++;bands.push(colors[(score-1)%colors.length]);if(bands.length>12)bands.shift();log('Band woven / '+quality)}
  render();
}
$('weave').onclick=weave;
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
  const pulse=active()?Math.sin(phase*Math.PI*2)*.045:0;
  const turn=t*.085+orbit.yaw, ct=Math.cos(turn),st=Math.sin(turn);
  const cp=Math.cos(orbit.pitch),sp=Math.sin(orbit.pitch);
  // Compensate for the viewport aspect ratio so the projected volume stays round.
  const aspect=Math.min(1.2,fieldAspect*1000/800);
  const groups=Array.from({length:9},()=>[]);
  for(const [sx,sy,sz,u,v,jx,jy] of points){
    const ripple=1+.13*Math.sin(3*u+2*v+t*.42)+.075*Math.cos(5*u-3*v-t*.27)+.025*Math.sin(7*u+4*v+t*.18)+pulse;
    const x0=sx*ripple*(1-.16*sy)+.10*sy*sy, y0=sy*ripple, z0=sz*ripple;
    const x=x0*ct+z0*st,z=-x0*st+z0*ct;
    const yBase=y0*.88-z*.28,zBase=y0*.28+z*.88;
    const yy=yBase*cp-zBase*sp,zz=yBase*sp+zBase*cp;
    const px=cx+x*405*aspect*orbit.zoom*(1+zz*.09)+jx*.65,py=cy+yy*300*orbit.zoom*(1+zz*.09)+jy*.65;
    const depth=zz>.35?2:zz>-.35?1:0;
    const tint=sy<-.25&&Math.sin(u*2-v*2+t*.15)>-.5?2:sy>.15?0:1;
    groups[depth*3+tint].push(px,py);
  }
  const shades=['#555456','#646366','#726656','#858487','#a5a3a2','#aa967c','#c5c3c1','#e4e2de','#dbc4a2'];
  groups.forEach((p,g)=>{
    ctx.fillStyle=shades[g]; const size=g>5?1.8:1.5;
    for(let i=0;i<p.length;i+=2)ctx.fillRect(p[i],p[i+1],size,size);
  });
  // Each successful interaction adds a visible color band to the field.
  bands.forEach((color,i)=>{
    ctx.strokeStyle=color+'a0';ctx.lineWidth=1.2;
    ctx.beginPath();
    for(let j=0;j<=180;j++){
      const a=j/180*Math.PI*2, r=190+i*7+8*Math.sin(3*a+t*.5+i*.2);
      const x=cx+Math.cos(a)*r*1.35,y=cy+Math.sin(a)*r*.82;
      if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
    }
    ctx.stroke();
  });
  ctx.strokeStyle='#aaa8a85c';ctx.lineWidth=1;
  for(const [x,y,sx,sy] of [[105,110,1,1],[895,110,-1,1],[105,675,1,-1],[895,675,-1,-1]]){
    ctx.beginPath();ctx.moveTo(x+18*sx,y);ctx.lineTo(x,y);ctx.lineTo(x,y+18*sy);ctx.stroke();
  }
  if(recording){
    ctx.font='18px Consolas, monospace';ctx.fillStyle='#f0eff0';ctx.textAlign='left';
    ctx.fillText('RESPIVANE / SMARTSPECTRA LIVE',30,38);ctx.fillText('WOVEN BANDS / '+score,30,h-25);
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
  if(active()){
    phaseHistory.push(Math.sin(phase*Math.PI*2));
    if(phaseHistory.length>120)phaseHistory.shift();
  }
  if(phaseHistory.length<2)return;
  scope.strokeStyle=preview?'#d2b993':'#e2e0dc';scope.lineWidth=2;scope.beginPath();
  phaseHistory.forEach((v,i)=>{
    const x=i*w/119,y=h/2-v*(h*.34);
    if(i===0)scope.moveTo(x,y);else scope.lineTo(x,y);
  });scope.stroke();
}
function draw(t){
  if(last && t-last<32){requestAnimationFrame(draw);return}
  const dt=Math.min(.05,(t-(last||t))/1000);last=t;
  if(active())phase=(phase+dt*visualTempo(preview?12:server.rate)/60)%1;
  $('needle').style.left=(phase*100)+'%';
  if(preview)sample(12);
  if(document.querySelector('.console').dataset.view!=='signal'&&(!reduced.matches||orbit.dirty)){
    field(reduced.matches?0:t/1000);orbit.dirty=false;
  }
  drawDial();drawScope();
  frame++;requestAnimationFrame(draw);
}
function finishRecording(){if(recorder&&recorder.state!=='inactive')recorder.stop();recording=false;$('record').textContent='Record live demo';}
$('record').onclick=()=>{
  if(recording){finishRecording();render();return}
  if(!live()||!canvas.captureStream||typeof MediaRecorder==='undefined')return;
  const stream=canvas.captureStream(30);
  try{recorder=new MediaRecorder(stream,{mimeType:'video/webm'})}
  catch{stream.getTracks().forEach(t=>t.stop());$('feedback').textContent='WebM recording unavailable in this browser.';return}
  chunks=[];recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
  recorder.onstop=()=>{
    stream.getTracks().forEach(t=>t.stop());
    const url=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));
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
