import { visualTempo, hitQuality } from '/engine.mjs';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');
let serverState = { status: 'idle', rate: null, message: 'Camera is off.' };
let preview = false, score = 0, phase = 0, last = 0, lastSignal = 0;
let recorder = null, chunks = [], recording = false;
const bands = [];
const palette = ['#71e2bd', '#5ea8e4', '#ffbe78', '#a8a0ef', '#e88db0'];
const live = () => serverState.status === 'live' && Date.now() - lastSignal < 20000;
const active = () => preview || live();

function renderControls() {
  const isLive = live();
  $('rate').textContent = preview ? '12.0' : isLive ? serverState.rate.toFixed(1) : '—';
  $('connection').textContent = preview ? 'SAMPLE MODE' : isLive ? 'LIVE SIGNAL' : serverState.status === 'starting' ? 'CONNECTING' : 'CAMERA OFF';
  document.querySelector('.badge').classList.toggle('live', isLive);
  $('mode').textContent = preview ? 'SAMPLE' : isLive ? 'LIVE · SDK' : 'IDLE';
  $('message').textContent = preview ? 'Sample rhythm is simulated for interface preview. No camera is active.' :
    serverState.status === 'live' && !isLive ? 'Signal is stale. Reposition or end the session.' : serverState.message;
  $('weave').disabled = !active();
  $('record').disabled = !isLive && !recording;
  $('stop').disabled = !preview && ['idle', 'error'].includes(serverState.status);
  $('preview').disabled = !['idle', 'error'].includes(serverState.status) || recording;
  $('consent').disabled = !['idle', 'error'].includes(serverState.status) || recording;
  $('score').textContent = String(score).padStart(2, '0');
  if (recording && !isLive) finishRecording();
}

async function command(path) {
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
    if (!response.ok) throw new Error('Request rejected');
    serverState = await response.json();
  } catch {
    serverState = { status: 'error', rate: null, message: 'Local server unavailable. Restart PaceCanvas and try again.' };
  }
  renderControls();
}
const events = new EventSource('/events');
events.onmessage = ({ data }) => {
  const next = JSON.parse(data);
  if (next.status === 'live' && typeof next.rate === 'number') lastSignal = Date.now();
  serverState = next;
  if (next.status !== 'idle' && next.status !== 'error') preview = false;
  renderControls();
};
events.onerror = () => {
  lastSignal = 0;
  serverState = { status: 'error', rate: null, message: 'Connection lost. Reconnect to the local server.' };
  renderControls();
};

$('consent').onclick = () => {
  $('agree').checked = false;
  $('confirm').disabled = true;
  $('dialog').showModal();
};
$('agree').onchange = () => { $('confirm').disabled = !$('agree').checked; };
$('dialog').addEventListener('close', () => {
  if ($('dialog').returnValue === 'start' && $('agree').checked) {
    preview = false;
    resetWeave();
    void command('/start');
  }
  $('dialog').returnValue = '';
});
function resetWeave() { score = 0; bands.length = 0; phase = 0; $('feedback').textContent = 'Catch the ring at the center of its cycle.'; }
$('preview').onclick = () => { preview = true; resetWeave(); renderControls(); };
$('stop').onclick = () => {
  preview = false;
  resetWeave();
  if (!['idle', 'error'].includes(serverState.status)) void command('/stop');
  else renderControls();
};
function weave() {
  if (!active()) return;
  const quality = hitQuality(phase);
  $('feedback').textContent = quality === 'Outside window' ? 'Outside the window. Try the center of the cycle.' : quality + ' · band woven.';
  if (quality !== 'Outside window') {
    score++;
    bands.push(palette[(score - 1) % palette.length]);
    if (bands.length > 12) bands.shift();
  }
  renderControls();
}
$('weave').onclick = weave;
document.addEventListener('keydown', e => {
  if (e.code === 'Space' && !e.repeat && !$('dialog').open && !['BUTTON','INPUT','A'].includes(document.activeElement?.tagName)) {
    e.preventDefault(); weave();
  }
});

function draw(t) {
  const dt = Math.min(0.05, (t - (last || t)) / 1000);
  last = t;
  if (active()) phase = (phase + dt * visualTempo(preview ? 12 : serverState.rate) / 60) % 1;
  const w = canvas.width, h = canvas.height, cx = w * .5, cy = h * .49;
  ctx.fillStyle = '#10222c'; ctx.fillRect(0, 0, w, h);
  const glow = ctx.createRadialGradient(cx, cy, 20, cx, cy, 490);
  glow.addColorStop(0, '#25444b'); glow.addColorStop(1, '#10222c');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#9cc6cc18'; ctx.lineWidth = 1;
  for (let x = 24; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
  for (let y = 24; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
  ctx.setLineDash([4, 8]); ctx.strokeStyle = '#b0d6ce4a';
  ctx.beginPath(); ctx.arc(cx, cy, 258, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  const shift = active() ? phase * Math.PI * 2 : 0;
  for (let layer = 0; layer < 12; layer++) {
    ctx.beginPath();
    for (let j = 0; j <= 360; j++) {
      const a = j / 360 * Math.PI * 2;
      const r = 99 + layer * 10 + 22 * Math.sin(5 * a + layer * .19 + shift) + 12 * Math.cos(3 * a - layer * .27 - shift * .5);
      const x = cx + Math.cos(a) * r * 1.38;
      const y = cy + Math.sin(a) * r * .87;
      if (j === 0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
    }
    ctx.closePath();
    ctx.strokeStyle = bands[layer - (12 - bands.length)] || (layer % 3 === 0 ? '#ffbe78aa' : '#71e2bda0');
    ctx.lineWidth = 1.8; ctx.stroke();
  }
  const p = active() ? phase : .5;
  const r = 28 + p * 230;
  ctx.strokeStyle = '#ffbe78'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#e7f1ed'; ctx.textAlign = 'center';
  ctx.font = '600 14px Consolas, monospace'; ctx.fillText('RHYTHM / LOOM', cx, cy + 5);
  ctx.fillStyle = '#9ab9bd'; ctx.font = '13px Consolas, monospace';
  ctx.fillText('TIMING WINDOW', cx, cy + 287);
  ctx.strokeStyle = '#314b52'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(cx-110,cy+307); ctx.lineTo(cx+110,cy+307); ctx.stroke();
  ctx.strokeStyle = '#71e2bd'; ctx.beginPath(); ctx.moveTo(cx-12,cy+307); ctx.lineTo(cx+12,cy+307); ctx.stroke();
  ctx.fillStyle = '#ffbe78'; ctx.beginPath(); ctx.arc(cx-110+p*220,cy+307,6,0,Math.PI*2); ctx.fill();
  if (recording) {
    ctx.textAlign = 'left'; ctx.font = '600 20px Consolas, monospace'; ctx.fillStyle = '#71e2bd';
    ctx.fillText('SMARTSPECTRA LIVE  /  SIGNAL RECEIVED', 32, 42);
    ctx.fillStyle = '#ffbe78'; ctx.fillText('WOVEN BANDS  ' + score, 32, h-28);
  }
  requestAnimationFrame(draw);
}
function finishRecording() {
  if (!recorder || recorder.state === 'inactive') return;
  recorder.stop(); recording = false;
  $('record').textContent = 'Record live demo';
}
$('record').onclick = () => {
  if (recording) { finishRecording(); return; }
  if (!live() || !canvas.captureStream || typeof MediaRecorder === 'undefined') return;
  const stream = canvas.captureStream(30);
  try { recorder = new MediaRecorder(stream, { mimeType: 'video/webm' }); }
  catch { stream.getTracks().forEach(t=>t.stop()); $('feedback').textContent = 'WebM recording is unavailable in this browser.'; return; }
  chunks = [];
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    stream.getTracks().forEach(t=>t.stop());
    const url = URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
    const a = document.createElement('a'); a.href = url; a.download = 'pacecanvas-live-demo.webm'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
  recorder.start(); recording = true; $('record').textContent = 'Finish & download demo';
};
window.addEventListener('pagehide', () => {
  if (!['idle','error'].includes(serverState.status))
    navigator.sendBeacon('/stop', new Blob(['{}'], { type: 'application/json' }));
});
setInterval(renderControls, 1000);
renderControls(); requestAnimationFrame(draw);
