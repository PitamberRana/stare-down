// Stare Down server: serves the game and download page, pairs duel phones, keeps daily scores and install counts.
// Run: node server.js   (PORT env var, default 8765)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');
const crypto = require('crypto');
const store = require('./store');

const PORT = +process.env.PORT || 8765;
const ROOT = __dirname;
const WWW = path.join(ROOT, 'www');            // the game (also bundled into the phone apps)
const DOWNLOADS = path.join(ROOT, 'downloads'); // app files offered on the /get page
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.task': 'application/octet-stream',
  '.apk': 'application/vnd.android.package-archive' };
const REPO = process.env.GITHUB_REPO || 'PitamberRana/stare-down';
const APK_URL = `https://github.com/${REPO}/releases/latest/download/StareDown.apk`; // GitHub counts these downloads
const STATS_KEY = process.env.STATS_KEY || '';     // password for the private /stats page
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type, ngrok-skip-browser-warning', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };

// only serve files that really sit inside the given folder
function sendFile(res, dir, rel, extra = {}) {
  const file = path.normalize(path.join(dir, rel));
  if (!file.startsWith(dir + path.sep)) { res.writeHead(404); return res.end('not found'); }
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) { res.writeHead(404); return res.end('not found'); }
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': TYPES[ext] || 'application/octet-stream', 'Content-Length': st.size,
      'Cache-Control': rel.startsWith('vendor/') ? 'public, max-age=604800' : 'no-cache', ...extra });
    fs.createReadStream(file).pipe(res);
  });
}

// ---------- Daily challenge ----------
const today = () => new Date().toISOString().slice(0, 10); // UTC day
const seedFor = d => [...d].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 2147483646 + 1;

// scores live in a sorted set per day: score:<date>  name -> best seconds
async function board(date, n = 20) {
  const [flat, total] = await store.run(['ZREVRANGE', 'score:' + date, '0', String(n - 1), 'WITHSCORES'], ['ZCARD', 'score:' + date]);
  const top = []; for (let i = 0; i < flat.length; i += 2) top.push({ name: flat[i], seconds: +flat[i + 1] });
  return { top, total };
}

// ---------- Counting (anonymous numbers only) ----------
const platformOf = ua => /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'desktop';
const count = (name) => { const d = today(); store.bump(['INCR', `c:${name}`], ['INCR', `c:${name}:${d}`]); };
const KINDS = ['android-app', 'ios-app', 'ios-home', 'android-home', 'web'];

let ghCache = { at: 0, total: null, releases: [] };
async function githubDownloads() {
  if (Date.now() - ghCache.at < 10 * 60e3) return ghCache;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=100`, { headers: { 'User-Agent': 'stare-down-server' } });
    const rel = await r.json();
    const releases = rel.map(x => ({ tag: x.tag_name, date: (x.published_at || '').slice(0, 10),
      downloads: x.assets.filter(a => a.name.endsWith('.apk')).reduce((s, a) => s + a.download_count, 0) }));
    ghCache = { at: Date.now(), total: releases.reduce((s, x) => s + x.downloads, 0), releases };
  } catch { ghCache.at = Date.now() - 9 * 60e3; } // retry in a minute
  return ghCache;
}

// ---- eye samples (from the hidden recorder, ?record=1) ----
// Numbers only (eyelid gaps, tracker scores, brightness). Stored under a short random code
// for 60 days; whoever has the code can read them back. No names, no device info.
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const SAMPLE_TTL = 60 * 86400, MAX_PER_CODE = 40;
const upHits = new Map(); // ip -> [timestamps], a simple flood guard
function newCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; return Array.from(crypto.randomBytes(6), b => A[b % A.length]).join(''); }
function samplesUpload(req, res) {
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
  const hits = (upHits.get(ip) || []).filter(t => Date.now() - t < 3600e3);
  if (hits.length >= 30) return json(res, 429, { error: 'too many uploads, try again later' });
  hits.push(Date.now()); upHits.set(ip, hits);
  readBody(req, 1.5e6, async b => {
    const s = b?.session;
    const ok = s && s.v === 1 && Array.isArray(s.f) && s.f.length > 0 && s.f.length <= 30000 && Array.isArray(s.cues) && s.cues.length <= 200
      && ['daylight', 'indoor', 'evening', 'dark'].includes(s.light) && s.f.every(r => Array.isArray(r) && r.length <= 20 && r.every(v => v === null || typeof v === 'number' || typeof v === 'string' && v.length < 8));
    if (!ok) return json(res, 400, { error: 'not a valid sample' });
    const clean = { v: 1, light: s.light, glasses: !!s.glasses, day: String(s.day || '').slice(0, 10), sens: String(s.sens || '').slice(0, 10),
      cal: s.cal && typeof s.cal === 'object' ? { T: +s.cal.T || null, wE: +s.cal.wE || null, wB: +s.cal.wB || null, noise: +s.cal.noise || null } : null,
      fps: +s.fps || null, lumAvg: +s.lumAvg || null, steps: (s.steps || []).slice(0, 20).map(x => String(x).slice(0, 12)),
      cols: (s.cols || []).slice(0, 20).map(x => String(x).slice(0, 8)), cues: s.cues, f: s.f };
    try {
      let code = String(b.code || '');
      if (code && (!CODE_RE.test(code) || !(await store.run(['GET', `samples:${code}:n`]))[0])) code = '';
      if (!code) code = newCode();
      const [n] = await store.run(['INCR', `samples:${code}:n`]);
      if (n > MAX_PER_CODE) return json(res, 400, { error: 'this code is full' });
      await store.run(['SET', `samples:${code}:${n}`, JSON.stringify(clean), 'EX', String(SAMPLE_TTL)], ['EXPIRE', `samples:${code}:n`, String(SAMPLE_TTL)]);
      json(res, 200, { code, n, permanent: store.ONLINE });
    } catch (e) { console.warn('sample upload failed:', e.message); json(res, 500, { error: 'storage error' }); }
  });
}
async function samplesGet(res, code) {
  if (!CODE_RE.test(code)) return json(res, 404, { error: 'not found' });
  try {
    const [n] = await store.run(['GET', `samples:${code}:n`]);
    if (!+n) return json(res, 404, { error: 'not found' });
    const keys = Array.from({ length: Math.min(+n, MAX_PER_CODE) }, (_, i) => `samples:${code}:${i + 1}`);
    const [vals] = await store.run(['MGET', ...keys]);
    json(res, 200, vals.filter(Boolean).map(v => JSON.parse(v)));
  } catch (e) { json(res, 500, { error: 'storage error' }); }
}

function readBody(req, max, cb) {
  let body = '';
  req.on('data', c => { body += c; if (body.length > max) req.destroy(); });
  req.on('end', () => { try { cb(JSON.parse(body)); } catch { cb(null); } });
}

function json(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  try { handle(req, res); }
  catch { if (!res.headersSent) res.writeHead(400); res.end('bad request'); } // bad URLs never crash the server
});

function handle(req, res) {
  const url = new URL(req.url.replace(/^\/+/, '/'), 'http://x');
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); return res.end(); }

  // download page + app files
  if (url.pathname === '/get' || url.pathname === '/get/') { count('get:' + platformOf(req.headers['user-agent'] || '')); return sendFile(res, WWW, 'get.html'); }
  if (url.pathname === '/api/apps') return json(res, 200, { android: '/download/StareDown.apk' });
  if (url.pathname === '/download/StareDown.apk') {
    count('apk');
    // on your Mac, serve the freshly built file; online, send people to the GitHub release
    if (fs.existsSync(path.join(DOWNLOADS, 'StareDown.apk')) && !process.env.RENDER) return sendFile(res, DOWNLOADS, 'StareDown.apk', { 'Content-Disposition': 'attachment; filename="StareDown.apk"' });
    res.writeHead(302, { Location: APK_URL, 'Cache-Control': 'no-store' }); return res.end();
  }
  if (url.pathname === '/api/ping' && req.method === 'POST') {
    // an app or home-screen launch: counted once per device (a random id made on the phone, nothing personal)
    return readBody(req, 300, b => {
      const id = String(b?.id || ''), kind = String(b?.kind || '');
      if (!/^[a-f0-9-]{36}$/.test(id) || !KINDS.includes(kind)) return json(res, 400, { error: 'bad ping' });
      const d = today();
      store.run(['SADD', `dev:${kind}`, id], ['SADD', `active:${d}`, id])
        .then(([isNew]) => { if (isNew) store.bump(['INCR', `c:new:${kind}:${d}`]); })
        .catch(e => console.warn('ping failed:', e.message));
      json(res, 200, { ok: true });
    });
  }
  if (url.pathname === '/api/samples' && req.method === 'POST') return samplesUpload(req, res);
  if (url.pathname.startsWith('/api/samples/') && req.method === 'GET') return samplesGet(res, url.pathname.slice(13));
  if (url.pathname === '/stats') return stats(req, res, url);
  if (url.pathname === '/api/qr.svg') {
    const target = (req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host + '/get';
    return QRCode.toString(target, { type: 'svg', margin: 1, color: { dark: '#07070d', light: '#ffffff' } }, (err, svg) => {
      if (err) { res.writeHead(500); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }); res.end(svg);
    });
  }

  if (url.pathname === '/api/daily') {
    const d = today();
    return board(d).then(b => json(res, 200, { date: d, seed: seedFor(d), top: b.top }))
      .catch(() => json(res, 200, { date: d, seed: seedFor(d), top: [] }));
  }

  if (url.pathname === '/api/score' && req.method === 'POST') {
    return readBody(req, 2000, async b => {
      const n = String(b?.name || '').replace(/[^\w .\-]/g, '').trim().slice(0, 16);
      const s = Math.round(+b?.seconds * 10) / 10;
      if (!n || !(s > 0 && s < 900)) return json(res, 400, { error: 'bad score' });
      const d = today(), key = 'score:' + d;
      try {
        const [, rank] = await store.run(['ZADD', key, 'GT', String(s), n], ['ZREVRANK', key, n]); // keeps each player's best
        const { top, total } = await board(d);
        json(res, 200, { rank: rank + 1, total, top });
      } catch { json(res, 500, { error: 'scores unavailable' }); }
    });
  }

  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  sendFile(res, WWW, rel);
}

// ---------- Private stats page: /stats?key=YOUR_STATS_KEY ----------
const esc = v => String(v ?? 0).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function stats(req, res, url) {
  const given = Buffer.from(url.searchParams.get('key') || ''), want = Buffer.from(STATS_KEY);
  if (!STATS_KEY || given.length !== want.length || !crypto.timingSafeEqual(given, want)) { res.writeHead(404); return res.end('not found'); }
  const days = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - i * 864e5).toISOString().slice(0, 10));
  const totals = ['apk', 'get:android', 'get:ios', 'get:desktop'].map(k => 'c:' + k);
  const daily = days.flatMap(d => ['apk', 'get:android', 'get:ios', 'get:desktop', ...KINDS.map(k => 'new:' + k)].map(k => `c:${k}:${d}`));
  let r;
  try { r = await store.run(['MGET', ...totals, ...daily], ...KINDS.map(k => ['SCARD', 'dev:' + k]), ...days.map(d => ['SCARD', 'active:' + d])); }
  catch (e) { res.writeHead(500); return res.end('storage error: ' + e.message); }
  const vals = r[0].map(v => +v || 0), T = vals.slice(0, 4), D = vals.slice(4);
  const dev = Object.fromEntries(KINDS.map((k, i) => [k, r[1 + i]])), active = r.slice(1 + KINDS.length);
  const gh = await githubDownloads();
  const per = 4 + KINDS.length;
  const rows = days.map((d, i) => { const v = D.slice(i * per, i * per + per);
    return `<tr><td>${d}</td><td>${v[0]}</td><td>${v[4]}</td><td>${v[6]}</td><td>${v[5]}</td><td>${v[1]}</td><td>${v[2]}</td><td>${v[3]}</td><td>${active[i]}</td></tr>`; }).join('');
  const card = (n, l, s = '') => `<div class="c"><b>${esc(n)}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' });
  res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Stare Down stats</title>
<style>body{font-family:ui-rounded,system-ui,sans-serif;background:#07070d;color:#eef1ff;margin:0;padding:24px}h1{font-size:24px;margin:0 0 4px}p{color:#9aa3c7;margin:0 0 20px}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:24px}.c{background:#ffffff0f;border:1px solid #ffffff1f;border-radius:16px;padding:14px}
.c b{display:block;font-size:30px}.c span{color:#9aa3c7;font-size:13px}.c small{display:block;color:#9aa3c7;font-size:11px;margin-top:4px}
table{border-collapse:collapse;width:100%;font-size:13px;font-variant-numeric:tabular-nums}th,td{padding:8px;border-bottom:1px solid #ffffff14;text-align:right}th:first-child,td:first-child{text-align:left}th{color:#9aa3c7;font-weight:600}
.wrap{overflow-x:auto}</style></head><body>
<h1>👁️ Stare Down stats</h1><p>Anonymous counts. Storage: ${store.ONLINE ? 'Upstash (permanent)' : 'local file (not permanent!)'}.</p>
<div class="g">
${card(gh.total ?? '–', '🤖 Android downloads', 'counted by GitHub, all versions')}
${card(dev['android-app'], '🤖 Android app installs', 'phones that opened the app')}
${card(dev['ios-home'], '📱 iPhone home-screen installs', 'opened from the home screen')}
${card(dev['ios-app'], '📱 iPhone app (Xcode)', 'your own test installs')}
${card(dev.web, '🌐 Played in a browser', 'devices')}
${card(T[0], '⬇︎ Download taps on /get')}
${card(T[1] + T[2] + T[3], '👀 /get page visits', `${T[1]} Android · ${T[2]} iPhone · ${T[3]} computer`)}
</div>
<div class="wrap"><table><tr><th>Day (UTC)</th><th>Download taps</th><th>New Android installs</th><th>New iPhone home-screen</th><th>New iPhone app</th><th>/get Android</th><th>/get iPhone</th><th>/get computer</th><th>Players</th></tr>${rows}</table></div>
${gh.releases.length ? `<p style="margin-top:20px">GitHub downloads per version: ${gh.releases.map(x => `${esc(x.tag)} (${esc(x.date)}): <b>${esc(x.downloads)}</b>`).join(' · ')}</p>` : ''}
</body></html>`);
}

// ---------- Duel rooms (pairs two phones, relays messages) ----------
const rooms = new Map(); // code -> [ws, ws]
const wss = new WebSocketServer({ server, path: '/ws' });
const code4 = () => Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
const send = (ws, m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));

wss.on('connection', ws => {
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'create') {
      let c; do c = code4(); while (rooms.has(c));
      rooms.set(c, [ws]); ws.room = c; ws.host = true;
      return send(ws, { t: 'created', code: c });
    }
    if (m.t === 'join') {
      const c = String(m.code || '').toUpperCase(), r = rooms.get(c);
      if (!r) return send(ws, { t: 'error', msg: 'No room with that code' });
      if (r.length >= 2) return send(ws, { t: 'error', msg: 'That room is full' });
      r.push(ws); ws.room = c; ws.host = false;
      send(ws, { t: 'joined', code: c });
      return send(r[0], { t: 'peer-joined' });
    }
    // anything else is relayed to the other phone
    const r = rooms.get(ws.room); if (!r) return;
    send(r.find(p => p !== ws), m);
  });
  ws.on('close', () => {
    const r = rooms.get(ws.room); if (!r) return;
    const other = r.find(p => p !== ws);
    send(other, { t: 'peer-left' });
    rooms.delete(ws.room);
    if (other) other.room = null;
  });
});

server.listen(PORT, () => console.log(`Stare Down on http://localhost:${PORT}`));
