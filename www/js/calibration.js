"use strict";
// Stare Down — calibration
// The eye check and the "try to fool it" blink test.

// ---------- Eye check (calibration) + blink test ----------
const PHASES = [
  { k:'open',   title:'Eyes open',  text:'Look at the screen with your eyes relaxed and open.', ms:2500 },
  { k:'squint', title:'Squint',     text:"Squint a little, like in bright sun. Don't close them.", ms:3000 },
  { k:'blink',  title:'Blink',      text:'Now blink normally, 3 or 4 times.', ms:4500 },
];
let calPhase = -1, calT0 = 0, calData = {}, calAfter = null, testCount = 0;
const calShow = (id, on) => $(id).classList.toggle('hidden', !on);
function runCalibration(after){
  calAfter = after ?? calAfter; hideAll(); state = 'calib'; calPhase = -1; det.onBlink = null; det.rec = null;
  $('calibScr').classList.remove('hidden'); $('cam').classList.remove('hidden');
  $('calStep').textContent = 'EYE CHECK'; $('calTitle').textContent = "Let's learn your eyes";
  $('calText').textContent = '10 seconds so blinks always get caught and squints never do. Hold the phone at face height in good light.';
  $('calInfo').textContent = '';
  $('calGlasses').checked = opts.glasses; calShow('calGlassesRow', true);
  calShow('calStart', true); calShow('calBtns', false); calShow('calMeterWrap', false); calShow('calProgWrap', false); calShow('calCountWrap', false);
}
function calStartPhase(i){
  calPhase = i; calT0 = performance.now(); det.rec = [];
  const ph = PHASES[i];
  $('calStep').textContent = `STEP ${i+1} OF 3`; $('calTitle').textContent = ph.title; $('calText').textContent = ph.text;
  calShow('calGlassesRow', false);
  calShow('calStart', false); calShow('calProgWrap', true); calShow('calMeterWrap', false); calShow('calCountWrap', false); calShow('calBtns', false);
  SFX.tick(3 - i);
}
function calFail(msg){ runCalibration(); $('calInfo').textContent = msg; $('calStart').textContent = 'Try again'; }
function calFinish(){
  const openRec = calData.open.filter(r => r.bl < .35);
  if(openRec.length < 10 || calData.blink.length < 10 || calData.squint.length < 5) return calFail("Couldn't see your face clearly. Try better light.");
  relearn(openRec);
  const bL = det.baseL, bR = det.baseR, oB = det.openB;
  const oOf = r => (r.eL/bL + r.eR/bR) / 2;
  // the 3rd deepest frame: robust to one glitch, and still works when a slow camera catches only ~1 shut frame per blink
  const top3 = a => [...a].sort((x,y)=>y-x)[Math.min(2, a.length-1)];
  const closedO = Math.min(.8, -top3(calData.blink.map(r => -oOf(r))));
  const closedB = Math.max(oB + .15, top3(calData.blink.map(r => r.bl)));
  const cE = r => clamp01((1 - oOf(r)) / Math.max(.2, 1 - closedO));
  const cB = r => clamp01((r.bl - oB) / Math.max(.15, closedB - oB));
  const sd = a => { const m = a.reduce((x,y)=>x+y,0)/a.length; return Math.sqrt(a.reduce((x,y)=>x+(y-m)**2,0)/a.length); };
  // how cleanly each signal tells a blink from a squint, against its jitter with open eyes
  const sep = f => Math.max(0, top3(calData.blink.map(f)) - pct(calData.squint.map(f), .9)) / (sd(openRec.map(f)) + .05);
  let wE = Math.max(.2, sep(cE)), wB = Math.max(.2, sep(cB)); const sum = wE + wB; wE /= sum; wB /= sum;
  wE = Math.min(.8, Math.max(.2, wE)); wB = 1 - wE;
  const fused = r => wE*cE(r) + wB*cB(r);
  const squintC = pct(calData.squint.map(fused), .9), blinkC = top3(calData.blink.map(fused));
  let dips = 0, was = false; for(const r of calData.blink){ const d = fused(r) > (squintC + blinkC)/2; if(d && !was) dips++; was = d; }
  if(blinkC < .55 || dips < 1) return calFail("We didn't catch a blink. Blink fully and try again.");
  const noise = sd(openRec.map(fused)) + sd(calData.squint.map(fused));
  let T = squintC + (blinkC - squintC) * .4;           // between your squint and your blink (nearer the squint, so quick half-caught blinks count)…
  T = Math.max(T, squintC + .12, squintC + noise * 1.5); // …always clearly past the squint, even with jitter
  T = Math.min(.72, Math.max(.45, T));                  // capped so even a very quick half-caught blink still counts
  cal = { v:2, T:+T.toFixed(3), closedO:+closedO.toFixed(3), closedB:+closedB.toFixed(3), wE:+wE.toFixed(2), wB:+wB.toFixed(2), noise:+noise.toFixed(3), glasses: opts.glasses, at: Date.now() };
  localStorage.setItem(calKey(), JSON.stringify(cal));
  BLINK_RATIO = thrNow(); $('eyeline').style.left = (BLINK_RATIO/1.2*100) + '%';
  det.rec = null;
  const close = blinkC - squintC < .2;
  // blink test, using the exact same detector as the game
  calPhase = 3; testCount = 0; $('calCount').textContent = '0';
  $('calStep').textContent = 'TEST IT'; $('calTitle').textContent = 'Try to fool it';
  $('calText').textContent = 'Blink and the counter goes up. Squint or look around and it should stay the same.';
  $('calInfo').textContent = close ? "Tip: your squint looked close to a blink. If squints count, tap Redo or pick Relaxed in Settings." : '';
  calShow('calProgWrap', false); calShow('calMeterWrap', true); calShow('calCountWrap', true); calShow('calBtns', true);
  SFX.win();
  det.onBlink = () => { if(state === 'calib' && calPhase === 3){ testCount++; $('calCount').textContent = testCount; $('calMeter').classList.add('hit'); setTimeout(() => $('calMeter').classList.remove('hit'), 250); SFX.tick(1); vibe(25); } };
}
function calibTick(now){
  if(calPhase < 0) return;
  $('calFill').style.width = (Math.min(openness, 1.2)/1.2*100) + '%';
  $('calThr').style.left = (BLINK_RATIO/1.2*100) + '%';
  if(calPhase > 2) return;
  if(!faceSeen){ calT0 += 16.7; $('calInfo').textContent = "Can't see your face"; }
  else if(tooDark()){ calT0 += 16.7; $('calInfo').textContent = '🌙 Too dark to see your eyes. Find more light'; }
  else $('calInfo').textContent = light.level === 'dim' ? '💡 A bit dark. Face a light for best results' : '';
  const ph = PHASES[calPhase], f = (now - calT0) / ph.ms;
  $('calProg').style.width = Math.min(100, f*100) + '%';
  if(f >= 1){ calData[ph.k] = det.rec; det.rec = null; calPhase < 2 ? calStartPhase(calPhase + 1) : calFinish(); }
}
$('calGlasses').onchange = e => { opts.glasses = e.target.checked; saveOpts(); $('optGlasses').checked = opts.glasses; };
$('calStart').onclick = () => { $('calStart').textContent = 'Start eye check'; calStartPhase(0); };
$('calRedo').onclick = () => { runCalibration(); calStartPhase(0); };
$('calDone').onclick = () => {
  det.onBlink = null; $('calibScr').classList.add('hidden'); $('cam').classList.add('hidden'); state = 'menu'; calPhase = -1;
  if(calAfter){ const f = calAfter; calAfter = null; f(); } else { $('start').classList.remove('hidden'); updateStats(); }
};
$('openCalib').onclick = async () => {
  try { audioInit(); if(!landmarker){ $('settings').classList.add('hidden'); $('start').classList.remove('hidden'); await init(); } }
  catch(e){ setStatus('Could not start: ' + e.message); return; }
  calAfter = null; runCalibration(null);
};
