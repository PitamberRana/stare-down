// Permanent storage for counters and daily scores.
// Online: a free Upstash Redis database (set UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN on Render).
// Without those (e.g. on your Mac) it falls back to a local file, stats.json.
const fs = require('fs');
const path = require('path');

const URL_ = (process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || '';
const ONLINE = !!(URL_ && TOKEN);

// ---- local fallback: a tiny in-memory Redis for the few commands we use ----
const FILE = path.join(__dirname, 'stats.json');
let mem = {};
if (!ONLINE) { try { mem = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch {} }
let saveTimer = null;
const persist = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => fs.writeFile(FILE, JSON.stringify(mem), () => {}), 500); };

function local([cmd, key, ...a]) {
  cmd = cmd.toUpperCase();
  switch (cmd) {
    case 'INCR': mem[key] = (+mem[key] || 0) + 1; persist(); return mem[key];
    case 'GET': return mem[key] ?? null;
    case 'SET': mem[key] = String(a[0]); persist(); return 'OK'; // expiry (EX) is ignored locally
    case 'EXPIRE': return 1;
    case 'MGET': return [key, ...a].map(k => mem[k] ?? null);
    case 'SADD': { const s = new Set(mem[key] || []); const n = s.size; a.forEach(m => s.add(m)); mem[key] = [...s]; persist(); return s.size - n; }
    case 'SCARD': return (mem[key] || []).length;
    case 'ZADD': { // ZADD key GT score member
      const z = mem[key] || {}; const gt = a[0] === 'GT'; const [score, member] = gt ? a.slice(1) : a;
      const had = member in z; if (!gt || !had || +score > z[member]) z[member] = +score; mem[key] = z; persist(); return had ? 0 : 1; }
    case 'ZCARD': return Object.keys(mem[key] || {}).length;
    case 'ZREVRANGE': { // key start stop WITHSCORES
      const e = Object.entries(mem[key] || {}).sort((x, y) => y[1] - x[1]).slice(+a[0], +a[1] + 1);
      return e.flatMap(([m, s]) => [m, String(s)]); }
    case 'ZREVRANK': { const e = Object.entries(mem[key] || {}).sort((x, y) => y[1] - x[1]); const i = e.findIndex(([m]) => m === a[0]); return i < 0 ? null : i; }
    default: throw new Error('unsupported ' + cmd);
  }
}

// Run several commands at once; returns their results in order.
async function run(...cmds) {
  if (!ONLINE) return cmds.map(local);
  const r = await fetch(URL_ + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('upstash ' + r.status);
  return (await r.json()).map(x => { if (x.error) throw new Error(x.error); return x.result; });
}
// Fire-and-forget version for counters: a storage hiccup never breaks the game.
const bump = (...cmds) => { run(...cmds).catch(e => console.warn('counter failed:', e.message)); };

module.exports = { run, bump, ONLINE };
