// Stare Down server: serves the game, runs the daily leaderboard, and pairs duel phones.
// Run: node server.js   (PORT env var, default 8765)
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const PORT = +process.env.PORT || 8765;
const ROOT = __dirname;
const SCORES = path.join(ROOT, 'scores.json');
const WWW = path.join(ROOT, 'www');            // the game (also bundled into the phone apps)
const DOWNLOADS = path.join(ROOT, 'downloads'); // app files offered on the /get page
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.task': 'application/octet-stream',
  '.apk': 'application/vnd.android.package-archive' };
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

let scores = {};
try { scores = JSON.parse(fs.readFileSync(SCORES, 'utf8')); } catch {}
const save = () => fs.writeFile(SCORES, JSON.stringify(scores), () => {});

function board(date) {
  return Object.entries(scores[date] || {})
    .map(([name, seconds]) => ({ name, seconds }))
    .sort((a, b) => b.seconds - a.seconds);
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
  if (url.pathname === '/get' || url.pathname === '/get/') return sendFile(res, WWW, 'get.html');
  if (url.pathname === '/api/apps') {
    const has = f => fs.existsSync(path.join(DOWNLOADS, f));
    return json(res, 200, { android: has('StareDown.apk') ? '/download/StareDown.apk' : null });
  }
  if (url.pathname === '/api/qr.svg') {
    const target = (req.headers['x-forwarded-proto'] || 'http') + '://' + req.headers.host + '/get';
    return QRCode.toString(target, { type: 'svg', margin: 1, color: { dark: '#07070d', light: '#ffffff' } }, (err, svg) => {
      if (err) { res.writeHead(500); return res.end(); }
      res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' }); res.end(svg);
    });
  }
  if (url.pathname.startsWith('/download/')) {
    const name = decodeURIComponent(url.pathname.slice(10));
    return sendFile(res, DOWNLOADS, name, { 'Content-Disposition': `attachment; filename="${path.basename(name)}"` });
  }

  if (url.pathname === '/api/daily') {
    const d = today();
    return json(res, 200, { date: d, seed: seedFor(d), top: board(d).slice(0, 20) });
  }

  if (url.pathname === '/api/score' && req.method === 'POST') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 2000) req.destroy(); });
    req.on('end', () => {
      try {
        const { name, seconds } = JSON.parse(body);
        const n = String(name || '').replace(/[^\w .\-]/g, '').trim().slice(0, 16);
        const s = Math.round(+seconds * 10) / 10;
        if (!n || !(s > 0 && s < 900)) return json(res, 400, { error: 'bad score' });
        const d = today();
        scores[d] = scores[d] || {};
        if (!(scores[d][n] >= s)) scores[d][n] = s; // keep each player's best
        save();
        const all = board(d);
        json(res, 200, { rank: all.findIndex(e => e.name === n) + 1, total: all.length, top: all.slice(0, 20) });
      } catch { json(res, 400, { error: 'bad json' }); }
    });
    return;
  }

  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (!rel || rel.endsWith('/')) rel += 'index.html';
  sendFile(res, WWW, rel);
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
