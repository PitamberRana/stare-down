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
  calShow('calStart', true); calShow('calBtns', false); calShow('calMeterWrap', false); calShow('calProgWrap', false); calShow('calCountWrap', false);
}
function calStartPhase(i){
  calPhase = i; calT0 = performance.now(); det.rec = [];
  const ph = PHASES[i];
  $('calStep').textContent = `STEP ${i+1} OF 3`; $('calTitle').textContent = ph.title; $('calText').textContent = ph.text;
  calShow('calStart', false); calShow('calProgWrap', true); calShow('calMeterWrap', false); calShow('calCountWrap', false); calShow('calBtns', false);
  SFX.tick(3 - i);
}
function calFail(msg){ runCalibration(); $('calInfo').textContent = msg; $('calStart').textContent = 'Try again'; }
function calFinish(){
  const open = calData.open.filter(r => r.bl < .35);
  if(open.length < 10 || calData.blink.length < 10) return calFail("Couldn't see your face clearly. Try better light.");
  const bL = median(open.map(r => r.eL)), bR = median(open.map(r => r.eR));
  const oOf = r => (r.eL/bL + r.eR/bR) / 2;
  const squint = pct(calData.squint.map(oOf), .3);
  const blinkOs = calData.blink.map(oOf), closed = pct(blinkOs, .05);
  let dips = 0, was = false; for(const o of blinkOs){ const d = o < closed + (1-closed)*.5; if(d && !was) dips++; was = d; }
  if(closed > .6 || dips < 1) return calFail("We didn't catch a blink. Blink fully and try again.");
  let thr = closed + (1 - closed) * .42;                          // between closed and open…
  if(squint - closed > .12) thr = Math.min(thr, closed + (squint - closed) * .5); // …and safely below your squint
  thr = Math.min(.75, Math.max(.15, thr));
  cal = { thr, closed:+closed.toFixed(3), squint:+squint.toFixed(3), at: Date.now() };
  localStorage.setItem('staredown-cal', JSON.stringify(cal));
  BLINK_RATIO = thrNow(); $('eyeline').style.left = (BLINK_RATIO/1.2*100) + '%';
  det.baseL = bL; det.baseR = bR; det.below = 0; det.fired = false; det.rec = null;
  // blink test, using the exact same detector as the game
  calPhase = 3; testCount = 0; $('calCount').textContent = '0';
  $('calStep').textContent = 'TEST IT'; $('calTitle').textContent = 'Try to fool it';
  $('calText').textContent = 'Blink and the counter goes up. Squint or look around and it should stay the same.';
  $('calInfo').textContent = squint - closed > .12 ? '' : "Tip: your squint looked close to a blink. If squints count, tap Redo or pick Relaxed in Settings.";
  calShow('calProgWrap', false); calShow('calMeterWrap', true); calShow('calCountWrap', true); calShow('calBtns', true);
  SFX.win();
  det.onBlink = () => { if(state === 'calib' && calPhase === 3){ testCount++; $('calCount').textContent = testCount; $('calMeter').classList.add('hit'); setTimeout(() => $('calMeter').classList.remove('hit'), 250); SFX.tick(1); vibe(25); } };
}
function calibTick(now){
  if(calPhase < 0) return;
  $('calFill').style.width = (Math.min(openness, 1.2)/1.2*100) + '%';
  $('calThr').style.left = (BLINK_RATIO/1.2*100) + '%';
  if(calPhase > 2) return;
  if(!faceSeen){ calT0 += 16.7; $('calInfo').textContent = "Can't see your face"; } else $('calInfo').textContent = '';
  const ph = PHASES[calPhase], f = (now - calT0) / ph.ms;
  $('calProg').style.width = Math.min(100, f*100) + '%';
  if(f >= 1){ calData[ph.k] = det.rec; det.rec = null; calPhase < 2 ? calStartPhase(calPhase + 1) : calFinish(); }
}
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
