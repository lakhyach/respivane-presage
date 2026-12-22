import { visualTempo, hitQuality } from '/engine.mjs';

const $ = id => document.getElementById(id);
const canvas = $('canvas'), ctx = canvas.getContext('2d');
const trace = $('trace'), tx = trace.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let server = { status: 'idle', rate: null, message: 'Camera is off.' };
let preview = false, score = 0, phase = 0, last = 0, lastSignal = 0, frame = 0;
let recorder = null, recording = false, chunks = [], lastSample = 0, lastLabel = '';
const history = [], bands = [];
const colors = ['#80ddce','#e7a5ce','#83b5f2','#dac28c'];
const live = () => server.status === 'live' && Date.now() - lastSignal < 20000;
const active = () => preview || live();
const time = () => new Date().toISOString().slice(11,19);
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
  tx.clearRect(0,0,w,h); tx.strokeStyle = '#26383e'; tx.lineWidth = 1;
  for(let x=0;x<w;x+=22){tx.beginPath();tx.moveTo(x,0);tx.lineTo(x,h);tx.stroke()}
  for(let y=0;y<h;y+=25){tx.beginPath();tx.moveTo(0,y);tx.lineTo(w,y);tx.stroke()}
  if (!history.length) return;
  tx.strokeStyle = preview ? '#e7a5ce' : '#80ddce'; tx.lineWidth = 2.5; tx.beginPath();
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
  $('validation').textContent=preview?'Simulated':isLive?'Valid':busy?'Pending':'Waiting';
  $('quality').textContent=preview?'SAMPLE':isLive?'VALID':'OFFLINE';
  $('camera').textContent=busy?'ON':'OFF'; $('recStatus').textContent=recording?'ON':'OFF';
  $('bridge').textContent=events.readyState===EventSource.OPEN?'CONNECTED':'RECONNECTING';
  $('message').textContent=preview?'Simulated input. No camera is active.':server.status==='live'&&!isLive?'Signal is stale. Reposition or end the session.':server.message;
  $('sourceTab').classList.toggle('selected',!preview); $('sampleTab').classList.toggle('selected',preview);
  $('progress').style.width=running?'100%':busy?'55%':'10%';
  $('consent').disabled=busy||recording; $('preview').disabled=busy||recording||preview;
  $('weave').disabled=!running; $('record').disabled=!isLive&&!recording; $('stop').disabled=!preview&&!busy;
  $('score').textContent=String(score).padStart(2,'0');
  $('samples').textContent=String(history.length).padStart(2,'0')+' SAMPLES';
  [...$('meter').children].forEach((el,i)=>el.className=running&&i<12?'on':'');
  [...$('segments').children].forEach((el,i)=>el.className=running&&i<14?'on':'');
  [...$('bands').children].forEach((el,i)=>{el.style.background=bands[i]||''});
  if(recording&&!isLive) finishRecording();
}
async function command(path) {
  try {
    const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    if(!response.ok) throw new Error(); server=await response.json();
  } catch {server={status:'error',rate:null,message:'Local server unavailable. Restart Veyra and try again.'}}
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
$('agree').onchange=()=>{$('confirm').disabled=!$('agree').checked};
$('dialog').addEventListener('close',()=>{
  if($('dialog').returnValue==='start'&&$('agree').checked){preview=false;reset();void command('/start')}
  $('dialog').returnValue='';
});
function reset(){score=0;phase=0;bands.length=0;history.length=0;lastSample=0;drawTrace();$('feedback').textContent='Catch the indicator inside the center window.'}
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

// Project a deformed 3D surface into the field viewport. Points are grouped by
// depth and latitude so the glow remains crisp without expensive blur filters.
const rings=82, steps=160, points=[];
for(let j=1;j<rings;j++){
  const v=Math.PI*j/rings;
  for(let i=0;i<steps;i++){
    const u=2*Math.PI*i/steps;
    points.push([Math.sin(v),Math.cos(v),Math.cos(u),Math.sin(u),u,v]);
  }
}
function field(t){
  ctx.setTransform(1,0,0,canvas.height/800,0,0);
  const w=canvas.width,h=800,cx=w/2,cy=h*.49;
  ctx.clearRect(0,0,w,h);
  ctx.strokeStyle='#758c9224';ctx.lineWidth=1;
  for(let x=0;x<w;x+=25){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}
  for(let y=0;y<h;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}
  ctx.strokeStyle='#71888d38';ctx.lineWidth=1;
  for(let k=0;k<5;k++){
    ctx.beginPath();ctx.ellipse(cx,cy,300+k*27,225+k*23,-.13,0,Math.PI*2);ctx.stroke();
  }
  const pulse=active()?Math.sin(phase*Math.PI*2)*.045:0;
  const turn=t*.085, ct=Math.cos(turn),st=Math.sin(turn);
  const groups=Array.from({length:6},()=>[]);
  for(const [sv,cv,cu,su,u,v] of points){
    const ripple=1+.115*Math.sin(3*u+2*v+t*.42)+.075*Math.cos(5*u-3*v-t*.27)+pulse;
    const x0=sv*cu*ripple, y0=cv*ripple, z0=sv*su*ripple;
    const x=x0*ct+z0*st,z=-x0*st+z0*ct;
    const yy=y0*.88-z*.28, zz=y0*.28+z*.88;
    const px=cx+x*320*(1+zz*.09),py=cy+yy*253*(1+zz*.09);
    const depth=zz>.35?2:zz>-.35?1:0;
    const tint=(Math.sin(u*2-v*2+t*.15)>.4)?1:0;
    groups[depth*2+tint].push(px,py);
  }
  const shades=['#41777e','#745771','#70b9bd','#c487b3','#a5f0e4','#f0b5dd'];
  groups.forEach((p,g)=>{
    ctx.fillStyle=shades[g]; const size=g>3?2:1.65;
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
  ctx.strokeStyle='#a2c3c768';ctx.lineWidth=1;
  for(const [x,y,sx,sy] of [[105,110,1,1],[895,110,-1,1],[105,675,1,-1],[895,675,-1,-1]]){
    ctx.beginPath();ctx.moveTo(x+18*sx,y);ctx.lineTo(x,y);ctx.lineTo(x,y+18*sy);ctx.stroke();
  }
  if(recording){
    ctx.font='18px Consolas, monospace';ctx.fillStyle='#b7f3e5';ctx.textAlign='left';
    ctx.fillText('VEYRA / SMARTSPECTRA LIVE',30,38);ctx.fillText('WOVEN BANDS / '+score,30,h-25);
  }
}
function draw(t){
  const dt=Math.min(.05,(t-(last||t))/1000);last=t;
  if(active())phase=(phase+dt*visualTempo(preview?12:server.rate)/60)%1;
  $('needle').style.left=(phase*100)+'%';
  if(preview)sample(12);
  if(!reduced.matches||frame===0)field(reduced.matches?0:t/1000);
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
    const a=document.createElement('a');a.href=url;a.download='veyra-live-demo.webm';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),10000);
  };
  recorder.start();recording=true;$('record').textContent='Finish & download demo';render();
};
window.addEventListener('pagehide',()=>{
  if(!['idle','error'].includes(server.status))navigator.sendBeacon('/stop',new Blob(['{}'],{type:'application/json'}));
});
function tick(){$('clock').textContent=time()+' UTC';render()}
setInterval(tick,1000);tick();drawTrace();requestAnimationFrame(draw);
