import http from 'node:http';
import { readFile, mkdir, open, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { readBreathingRate, readBreathingTrace, readRateQuality } from './engine.mjs';

const port = Number(process.env.PORT || 4173);
const host = '127.0.0.1';
const clients = new Set();
let sdk = null;
let starting = false;
let generation = 0;
let lastSignalAt = 0;
let lastValidationMessage = '';
const configured = Boolean(process.env.SMARTSPECTRA_API_KEY?.trim());
let state = { status: 'idle', rate: null, rateStamp: null, rateQuality: null, trace: null, message: 'Camera is off.', configured, auth: 'unverified' };
const assets = new Map([
  ['/', ['public/index.html', 'text/html; charset=utf-8']],
  ['/mark.svg', ['public/mark.svg', 'image/svg+xml']],
  ['/app.js', ['public/app.js', 'text/javascript; charset=utf-8']],
  ['/style.css', ['public/style.css', 'text/css; charset=utf-8']],
  ['/engine.mjs', ['engine.mjs', 'text/javascript; charset=utf-8']],
]);

function broadcast(next) {
  state = { ...state, ...next };
  const event = 'data: ' + JSON.stringify(state) + '\n\n';
  for (const client of clients) client.write(event);
}

async function stop() {
  generation++;
  lastSignalAt = 0;
  lastValidationMessage = '';
  const current = sdk;
  sdk = null;
  if (current) {
    try { await current.stopAsync(); } catch {}
    try { await current.destroy(); } catch {}
  }
  broadcast({ status: 'idle', rate: null, rateStamp: null, rateQuality: null, trace: null, message: 'Camera is off.' });
}

async function start() {
  if (sdk || starting) return;
  if (!configured) {
    broadcast({ status: 'error', rate: null, message: 'Configure SMARTSPECTRA_API_KEY in .env and restart the server.' });
    return;
  }
  starting = true;
  const ticket = ++generation;
  broadcast({ status: 'starting', rate: null, auth: 'checking', message: 'Starting the SmartSpectra camera…' });
  try {
    const { SmartSpectraSDK, CameraSelection, breathingMetrics, decodeMetrics, SmartSpectraErrorCode } =
      await import('@smartspectra/node-sdk');
    if (ticket !== generation) return;
    const session = new SmartSpectraSDK({
      apiKey: process.env.SMARTSPECTRA_API_KEY,
      requestedMetrics: breathingMetrics,
      enableTelemetry: false,
    });
    sdk = session;
    session.on('metrics', (buffer) => {
      if (sdk !== session) return;
      const metrics = decodeMetrics(buffer);
      const rate = readBreathingRate(metrics);
      const trace = readBreathingTrace(metrics);
      if (rate !== null) {
        lastSignalAt = Date.now();
        const stamp = metrics.breathing.rate.at(-1).timestamp;
        broadcast({ status: 'live', rate, rateStamp: stamp == null ? null : String(stamp), rateQuality: readRateQuality(metrics), trace, auth: 'verified', message: 'Live SmartSpectra breathing signal.' });
      } else if (trace && state.status === 'live' && Date.now() - lastSignalAt < 20_000) {
        broadcast({ trace });
      }
    });
    session.on('validationStatus', (code, _timestamp, hint) => {
      if (sdk !== session || state.rate !== null) return;
      const message = code !== 0 && typeof hint === 'string' && hint.trim()
        ? 'Camera guidance · ' + hint.trim().slice(0, 180)
        : 'Waiting for a usable signal. Keep your upper body in view and use even lighting.';
      if (message !== lastValidationMessage) {
        lastValidationMessage = message;
        broadcast({ status: 'starting', message });
      }
    });
    session.on('error', (code) => {
      if (sdk === session) {
        const rejected = code === SmartSpectraErrorCode.kAuthenticationFailed ||
          code === SmartSpectraErrorCode.kMetricNotAuthorized;
        void stop().then(() => broadcast({ status: 'error', rate: null,
          auth: rejected ? 'rejected' : 'unverified',
          message: rejected ? 'SmartSpectra rejected the key or breathing metric. Check your developer account and key.' :
            'SmartSpectra could not read the camera. Check camera permission and lighting.' }));
      }
    });
    session.useCamera(CameraSelection.default);
    session.start();
  } catch {
    await stop();
    broadcast({ status: 'error', rate: null, auth: 'unverified', message: 'Unable to start SmartSpectra. Check SDK installation, API key and camera access.' });
  } finally {
    starting = false;
  }
}

// Do not replay a stale reading to a newly connected browser.
const freshnessCheck = setInterval(() => {
  if (sdk && state.status === 'live' && Date.now() - lastSignalAt >= 20_000) {
    broadcast({ status: 'starting', rate: null, rateStamp: null, rateQuality: null, trace: null, message: 'Signal is stale. Check lighting and camera position.' });
  }
}, 1000);
freshnessCheck.unref();

const server = http.createServer(async (req, res) => {
  const allowedHosts = new Set(['127.0.0.1:' + port, 'localhost:' + port]);
  if (!allowedHosts.has(req.headers.host)) {
    res.writeHead(403).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' blob:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'");
  const path = new URL(req.url, 'http://' + req.headers.host).pathname;
  if (req.method === 'GET' && path === '/events') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('data: ' + JSON.stringify(state) + '\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.method === 'POST' && path === '/recording') {
    if (req.headers.origin !== 'http://' + req.headers.host || req.headers['content-type'] !== 'video/webm') {
      res.writeHead(403).end(); return;
    }
    let size = 0, handle, destination, created = false, prefix = Buffer.alloc(0);
    try {
      const directory = new URL('./recordings/', import.meta.url);
      await mkdir(directory, { recursive: true });
      const file = 'respivane-' + new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID().slice(0, 8) + '.webm';
      destination = new URL(file, directory);
      handle = await open(destination, 'wx');
      created = true;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 512 * 1024 * 1024) throw new Error('Recording too large');
        if (prefix.length < 4) prefix = Buffer.concat([prefix, chunk.subarray(0, 4 - prefix.length)]);
        await handle.writeFile(chunk);
      }
      await handle.close(); handle = null;
      if (prefix.length < 4 || prefix.readUInt32BE(0) !== 0x1a45dfa3) throw new Error('Invalid WebM');
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({ file: 'recordings/' + file }));
    } catch {
      if (handle) await handle.close().catch(() => {});
      if (created) await unlink(destination).catch(() => {});
      if (!res.headersSent) res.writeHead(400).end();
    }
    return;
  }
  if (req.method === 'POST' && (path === '/start' || path === '/stop')) {
    if (req.headers.origin !== 'http://' + req.headers.host ||
        req.headers['content-type'] !== 'application/json') {
      res.writeHead(403).end();
      return;
    }
    if (path === '/start') await start(); else await stop();
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify(state));
    return;
  }
  const asset = req.method === 'GET' && assets.get(path);
  if (!asset) { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(new URL(asset[0], import.meta.url));
    res.writeHead(200, { 'Content-Type': asset[1], 'Cache-Control': 'no-store' }).end(body);
  } catch { res.writeHead(500).end(); }
});

server.listen(port, host, () => console.log('Respivane is available at http://' + host + ':' + port));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    await stop();
    for (const client of clients) client.end();
    server.close(() => process.exit(0));
  });
}
