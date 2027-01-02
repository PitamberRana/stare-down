"use strict";
// Stare Down — game
// Menus, modes, rounds, countdown, rest breaks, scares and the main loop.

// ---------- Game ----------
let state = 'menu', round = 0, t0 = 0, elapsed = 0, nextTrick = 0;
let shake = 0, lunge = 0, fade = 0, glitch = 0;
let best = +localStorage.getItem('staredown-best') || 0;            // most levels beaten in Solo
let record = +localStorage.getItem('staredown-record') || 0;        // longest single stare in Solo (seconds)
let recordBroken = false, recordFlash = 0;
const saveRecord = s => { if(s > record){ record = +s.toFixed(1); localStorage.setItem('staredown-record', record); } };
const pillText = gh => mode !== 'solo' ? '' : gh.endless ? `RECORD ${record ? record.toFixed(1)+'s' : '–'}` : `BEST ${Math.min(best, LEVELS)}/${LEVELS}`;
$('best').textContent = `BEST ${Math.min(best, LEVELS)}/${LEVELS}`;
$('eyeline').style.left = (BLINK_RATIO/1.2*100) + '%';

let mode = 'solo', daily = null, dailyRng = Math.random;
const DUEL_MON = { ...GHOSTS[1], name:'Your opponent', goal:Infinity, tricks:0 };
const rand = () => mode === 'daily' ? dailyRng() : Math.random();
function cur(){ return mode === 'daily' && daily ? daily.mon : mode === 'duel' ? DUEL_MON : ghostFor(round); }
const hideAll = () => ['start','over','duel','rest','settings','howto','calibScr','recScr'].forEach(id => $(id).classList.add('hidden'));
function setStatus(t){ const el = $('status'); el.textContent = t; if(t.endsWith('…')){ const sp = document.createElement('span'); sp.className = 'spin'; el.prepend(sp); } }
function showHUD(on){ ['hud','eye','cam'].forEach(id => $(id).classList.toggle('hidden', !on)); if(!on) $('time').textContent = ''; }
const todayKey = () => 'staredown-daily-' + new Date().toISOString().slice(0,10);
function updateStats(){
  $('statBest').textContent = best >= LEVELS ? `👑 ${record ? fmtTime(record) : 'Boss'}` : `${best} / ${LEVELS}`;
  const d = +localStorage.getItem(todayKey()); $('statDaily').textContent = d ? d.toFixed(1) + 's' : '–';
}
updateStats();
// sheets
$('openSettings').onclick = () => $('settings').classList.remove('hidden');
$('openHow').onclick = () => $('howto').classList.remove('hidden');
document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { b.closest('.screen').classList.add('hidden'); localStorage.setItem('staredown-seen-howto', 1); });
if(!localStorage.getItem('staredown-seen-howto')) $('howto').classList.remove('hidden');
$('optSound').checked = opts.sound; $('optVibe').checked = opts.vibe; $('optGlasses').checked = opts.glasses;
$('optGlasses').onchange = e => { opts.glasses = e.target.checked; saveOpts(); }; // switches to your glasses / no-glasses eye check
$('optSound').onchange = e => { opts.sound = e.target.checked; saveOpts(); };
$('optVibe').onchange = e => { opts.vibe = e.target.checked; saveOpts(); if(opts.vibe) vibe(40); };
const segs = [...document.querySelectorAll('#optSens button')];
const paintSeg = () => segs.forEach(b => b.classList.toggle('on', b.dataset.v === opts.sens));
segs.forEach(b => b.onclick = () => { opts.sens = b.dataset.v; saveOpts(); paintSeg(); }); paintSeg();
const inviteCode = new URLSearchParams(location.search).get('duel');
if(inviteCode) setStatus(`You're invited to a duel! Tap "Duel a friend".`);

document.querySelectorAll('[data-mode]').forEach(b => b.onclick = async () => {
  try { audioInit(); SFX.click(); if(!landmarker) await init(); }
  catch(e){ setStatus('Could not start: ' + e.message); return; }
  mode = b.dataset.mode; startDrone();
  // no forced eye check: the built-in settings come from real recordings. The eye check is in Settings.
  if(mode === 'daily'){
    setStatus("Loading today's challenge…");
    try { daily = await (await fetch(API('daily'), { headers: HDRS })).json(); }
    catch { setStatus("Couldn't reach the leaderboard server."); return; }
    const base = GHOSTS[daily.seed % GHOSTS.length];
    daily.mon = { ...base, name: base.name + ' (Daily)', goal: Infinity, tricks: 4, boss: false };
    setStatus('');
  }
  hideAll();
  if(mode === 'duel'){ $('duel').classList.remove('hidden'); if(inviteCode) $('joinCode').value = inviteCode.toUpperCase().slice(0,4); return; }
  showHUD(true); round = 0; startRound();
});

function restart(){
  hideAll(); $('flash').style.opacity=0; lunge = shake = glitch = 0;
  if(mode === 'duel') return enterDuelRest();
  round = 0; startRound();
}
function backToMenu(){
  hideAll(); state = 'menu'; showHUD(false); updateStats(); $('codeBox').classList.add('hidden'); $('create').classList.remove('hidden'); $('shareCode').textContent = 'Share invite'; $('duelStatus').textContent = ''; $('start').classList.remove('hidden');
  if(ws){ ws.onclose = null; ws.close(); ws = null; } if(pc){ pc.close(); pc = null; } $('peer').srcObject = null;
}
$('again').onclick = restart;
$('reset').onclick = backToMenu;
$('toMenu').onclick = backToMenu;
$('duelBack').onclick = backToMenu;

let lastBeep = -1;
const REST_S = 8;
function endRest(){
  if(state !== 'rest') return;
  if(mode === 'duel'){ if(meReady) return; meReady = true; wsSend({t:'ready'}); $('ready').textContent = 'Waiting for opponent…'; return maybeDuelStart(); }
  $('rest').classList.add('hidden'); startRound();
}
$('ready').onclick = endRest;
function startRound(){ lastBeep = -1; state = 'countdown'; t0 = performance.now(); det.rec = []; det.onBlink = null; nextTrick = 2.5; fade = 0; if(mode==='daily') dailyRng = rng(daily.seed); const g0 = cur(); recordBroken = false;
  $('round').textContent = mode==='solo' ? (g0.boss ? '👑 BOSS' : g0.endless ? '♾️ RECORD RUN' : `LEVEL ${round+1}/${LEVELS}`) : mode==='daily' ? 'DAILY ' + daily.date.slice(5) : 'DUEL';
  $('best').textContent = mode === 'solo' ? pillText(g0) : $('best').textContent;
  SFX.roundIn(); ambTension(0); }

function trick(gh){
  const opts = ['lunge','flicker','flash','shake','scream'];
  const k = opts[Math.floor(rand()*Math.min(opts.length, gh.tricks+1))];
  if(k==='flash'){ const f=$('flash'); f.style.transition='none'; f.style.opacity=.5; requestAnimationFrame(()=>{ f.style.transition='opacity .5s'; f.style.opacity=0; }); SFX.flash(); }
  if(k==='shake'){ shake = 1; SFX.shake(); }
  if(k==='lunge'){ lunge = 1; SFX.lunge(); }
  if(k==='flicker'){ glitch = 1; SFX.flicker(); }
  if(k==='scream'){ lunge = 1; shake = .7; SFX.scream(); }
  vibe(k==='shake'?[40,40,80]:60);
}

function loop(now){
  readEyes(now);
  const gh = cur();
  if(state === 'calib') calibTick(now);
  if(state === 'record') recTick(now);
  $('eyebar').style.width = (Math.min(openness,1.2)/1.2*100) + '%';

  if(state === 'countdown'){
    elapsed = (now - t0)/1000;
    const n = Math.ceil(3 - elapsed);
    if(n !== lastBeep && n >= 1){ lastBeep = n; SFX.tick(n); vibe(20); }
    const open = (det.rec || []).filter(r => r.bl < .3);
    if(elapsed > 3 && open.length > 8 && !tooDark()){
      SFX.go();
      relearn(det.rec); det.rec = null;
      det.onBlink = () => { if(state === 'stare' && elapsed > .25) lose(cur()); };
      state = 'stare'; t0 = now;
    }
  } else if(state === 'stare'){
    if(!faceSeen || tooDark()) t0 += 16.7; // pause if face lost or too dark to see your eyes
    elapsed = (now - t0)/1000;
    const tp = Math.min(elapsed/(isFinite(gh.goal) ? gh.goal : gh.endless ? Math.max(record, 60) : 60), 1); heartbeat(tp); if(now - lastAmb > 250){ lastAmb = now; ambTension(tp); }
    if(gh.tricks && elapsed > nextTrick){ trick(gh); nextTrick = elapsed + (mode==='daily' ? Math.max(1, 3.5 - elapsed/20) : Math.max(1.2, 4 - gh.tricks*0.6)) + rand()*2; }
    if(gh.endless && record > 0 && !recordBroken && elapsed > record){ // passed your record: celebrate, keep going
      recordBroken = true; recordFlash = 1; SFX.win(); vibe([40,40,40,40,120]);
    }
    if(elapsed >= gh.goal){ state = 'win'; t0 = now; saveRecord(gh.goal); SFX.win(); if(gh.boss) setTimeout(() => SFX.win(), 450); ambTension(0, true); vibe(gh.boss ? [60,60,60,60,200] : [30,60,30]); }
  } else if(state === 'win'){
    fade = Math.min(1, (now - t0)/1400);
    if(now - t0 > (gh.boss ? 3500 : 2000)){
      round++; if(round > best){ best = round; localStorage.setItem('staredown-best', best); } $('best').textContent = pillText(ghostFor(round));
      state = 'rest'; t0 = now; SFX.rest(); ambTension(0, true);
      const nx = ghostFor(round);
      $('restNext').textContent = nx.endless
        ? (record ? `Endless round: beat your record of ${fmtTime(record)}` : 'Endless round: stare as long as you can')
        : `Next: ${nx.boss ? '👑 the Boss, ' : ''}${nx.name}. Hold for ${fmtTime(nx.goal)}` + (nx.goal >= 60 ? '. If your eyes sting, just blink.' : '');
      $('rest').classList.remove('hidden');
    }
  } else if(state === 'rest'){
    const left = REST_S - (now - t0)/1000;
    if(mode !== 'duel') $('ready').textContent = `I'm ready (${Math.max(0,Math.ceil(left))})`;
    if(mode !== 'duel' && left <= 0) endRest();
  }

  $('time').textContent = state==='stare' ? (isFinite(gh.goal) ? `${elapsed.toFixed(1)} / ${gh.goal}s` : `${elapsed.toFixed(1)}s`) : '';
  recordFlash *= 0.985;
  draw(now, gh);
  shake *= 0.9; lunge *= 0.94; glitch *= 0.9;
  requestAnimationFrame(loop);
}

function showOver(title, good, text, againLabel, stat=''){
  $('overStat').textContent = stat;
  $('overTitle').textContent = title;
  $('overTitle').style.color = good ? '#9ff0c0' : '#ff8a95';
  $('overText').textContent = text;
  $('again').textContent = againLabel;
  $('dailyBox').classList.toggle('hidden', mode !== 'daily');
  $('over').classList.remove('hidden');
}
function lose(gh){
  state = 'over'; lunge = 1.4; shake = 1;
  SFX.lose(); ambTension(0, true); vibe(300);
  const held = elapsed;
  if(mode === 'duel') wsSend({ t:'blink', at: held });
  setTimeout(()=>{
    if(mode === 'solo'){
      const prev = record; saveRecord(held);
      if(gh.endless) showOver(held > prev ? 'NEW RECORD!' : 'YOU BLINKED', held > prev,
        held > prev ? `Old record: ${prev ? prev.toFixed(1)+'s' : 'none'}. Come back and beat it again!` : `Your record: ${prev.toFixed(1)}s. So close, try again!`, 'Try again', held.toFixed(1)+'s');
      else showOver('YOU BLINKED', false, `${gh.name} caught you after ${held.toFixed(1)}s. You beat ${round} of ${LEVELS} monsters.` + (record ? ` Longest stare: ${record.toFixed(1)}s.` : ''), 'Try again', `${round} / ${LEVELS}`);
    }
    if(mode === 'duel') showOver('YOU BLINKED', false, 'Your opponent wins this one.', 'Rematch', held.toFixed(1)+'s');
    if(mode === 'daily'){
      lastDaily = held;
      const pb = +localStorage.getItem('staredown-daily-'+daily.date) || 0;
      if(held > pb) localStorage.setItem('staredown-daily-'+daily.date, held);
      showOver(held > pb ? 'NEW BEST!' : 'YOU BLINKED', held > pb, `Your best today: ${Math.max(pb,held).toFixed(1)}s`, 'Try again', held.toFixed(1)+'s');
      $('submitRow').classList.remove('hidden'); $('submit').disabled = false; $('submit').textContent = 'Post';
      $('pname').value = localStorage.getItem('staredown-name') || '';
      renderBoard(daily.top || []);
    }
  }, 700);
}
