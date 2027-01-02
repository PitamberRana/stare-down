"use strict";
// Stare Down — eyes
// Camera + blink detection, and the saved settings.

// ---------- Eye tracking ----------
// Two signals per eye, fused into one "closure" score (0 = open, 1 = fully shut):
//  1. Lid gap: average gap between 3 pairs of eyelid points / eye width, vs YOUR open eye.
//  2. The face tracker's own blink score (works better than the lid gap behind glasses).
// The eye check measures how well each signal separates a blink from a squint for you
// (with or without glasses) and weights them to match. A blink must then be DEEP
// (well past your squint), in BOTH eyes, and FAST. Slowly narrowing your eyes has to
// be held much longer before it counts, so squints and tired eyes don't end the game.
const EYE_L = { c:[33,133], v:[[160,144],[159,145],[158,153]] };
const EYE_R = { c:[362,263], v:[[385,380],[386,374],[387,373]] };
const d2 = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const ear = (p,e) => e.v.reduce((s,[a,b]) => s + d2(p[a],p[b]), 0) / 3 / d2(p[e.c[0]],p[e.c[1]]);
const median = a => { const b = [...a].sort((x,y)=>x-y); return b[Math.floor(b.length/2)] || 0; };
const pct = (a,q) => { const b = [...a].sort((x,y)=>x-y); return b[Math.min(b.length-1, Math.floor(b.length*q))] || 0; };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

// settings + personal calibration (saved on the phone, one for glasses and one without)
const opts = Object.assign({ sound:true, vibe:true, sens:'normal', glasses:false }, JSON.parse(localStorage.getItem('staredown-opts') || '{}'));
const calKey = () => opts.glasses ? 'staredown-cal-glasses' : 'staredown-cal2';
const loadCal = () => { const c = JSON.parse(localStorage.getItem(calKey()) || 'null'); return c && c.v === 2 ? c : null; };
let cal = loadCal(); // { v:2, T, closedO, closedB, wE, wB }
// defaults before the eye check (glasses lean on the tracker's blink score)
const calOr = () => cal || (opts.glasses ? { T:.6, closedO:.45, closedB:.6, wE:.35, wB:.65 } : { T:.62, closedO:.25, closedB:.65, wE:.5, wB:.5 });
const SENS_OFF = { relaxed:.04, normal:0, strict:-.05 };   // relaxed = must close more
const HOLD_MS  = { relaxed:130, normal:90, strict:60 };     // how long a fast blink must stay shut
const T_now = () => Math.min(.9, Math.max(.4, calOr().T + (SENS_OFF[opts.sens] || 0)));
const thrNow = () => 1 - T_now();                           // as an "openness" line for the meters
let BLINK_RATIO = thrNow();
const saveOpts = () => {
  localStorage.setItem('staredown-opts', JSON.stringify(opts)); cal = loadCal(); BLINK_RATIO = thrNow();
  document.getElementById('eyeline').style.left = (BLINK_RATIO/1.2*100) + '%'; if(master) master.gain.value = opts.sound ? 1 : 0;
};
const vibe = p => { if(opts.vibe) navigator.vibrate?.(p); };

let landmarker, lastVideoTime = -1;
let openness = 1, faceSeen = false, calib = [];
// ---------- Light meter ----------
// Average brightness of your face in the camera picture (0-255), checked 4 times a second.
// Phone cameras brighten dark scenes on their own, so the face can look fine while being
// too grainy to track; a jittery eye signal also counts as "dim".
const light = { lum: 128, level: 'good', lastT: 0, jit: 0, last: 0 };
const LIGHT_DIM = 70, LIGHT_DARK = 38;
const tooDark = () => light.level === 'dark';
const lcv = document.createElement('canvas'); lcv.width = 48; lcv.height = 36;
const lctx = lcv.getContext('2d', { willReadFrequently: true });
function measureLight(p, now, raw){
  light.jit += (Math.abs(raw - light.last) - light.jit) * .1; light.last = raw; // frame-to-frame jitter
  if(now - light.lastT < 250) return; light.lastT = now;
  try {
    lctx.drawImage(video, 0, 0, 48, 36);
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for(const i of [10, 152, 234, 454, 1, 33, 263]){ const q = p[i]; x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
    const ax = Math.max(0, Math.floor(x0*48)), bx = Math.min(48, Math.ceil(x1*48)), ay = Math.max(0, Math.floor(y0*36)), by = Math.min(36, Math.ceil(y1*36));
    if(bx - ax < 2 || by - ay < 2) return;
    const d = lctx.getImageData(ax, ay, bx-ax, by-ay).data; let sum = 0;
    for(let i = 0; i < d.length; i += 4) sum += d[i]*.299 + d[i+1]*.587 + d[i+2]*.114;
    const lum = sum / (d.length/4);
    light.lum += (lum - light.lum) * .35;
  } catch { return; }
  const shaky = light.jit > .09;
  const lv = light.lum < LIGHT_DARK || (light.lum < LIGHT_DIM && light.jit > .14) ? 'dark' : (light.lum < LIGHT_DIM || shaky) ? 'dim' : 'good';
  // a little hysteresis so the warning doesn't flicker
  if(lv !== light.level){
    if(light.pend === lv) light.pendN++; else { light.pend = lv; light.pendN = 1; }
    if(light.pendN >= 3){ light.level = lv; light.pend = null; light.pendN = 0; }
  } else { light.pend = null; light.pendN = 0; }
}
const det = { baseL:0, baseR:0, openB:.05, below:0, fired:false, lastOpenT:0, aboveT:0, hist:[], rise:[], ep:null, onBlink:null, rec:null };
function resetBase(){ det.baseL = det.baseR = 0; }
// re-learn "your open eyes" from a recording (countdown or eye check)
function relearn(rec){
  const open = rec.filter(r => r.bl < .3);
  if(open.length < 5) return false;
  det.baseL = median(open.map(r => r.eL)); det.baseR = median(open.map(r => r.eR));
  det.openB = median(open.map(r => r.bl));
  det.below = 0; det.fired = false; det.aboveT = 0; det.hist = []; det.rise = []; det.ep = null;
  return true;
}
// closure of one eye from its lid gap (o: 1 open) and tracker score (b: 0 open)
function closure(o, b, c){
  const cE = clamp01((1 - o) / Math.max(.2, 1 - c.closedO));
  const cB = clamp01((b - det.openB) / Math.max(.15, c.closedB - det.openB));
  return { c: c.wE*cE + c.wB*cB, cE, cB };
}

function readEyes(now){
  if(!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const res = landmarker.detectForVideo(video, now);
  const p = res.faceLandmarks?.[0];
  if(!p){ faceSeen = false; det.below = 0; det.aboveT = 0; det.tap?.({ t: now, face: 0 }); return; }
  faceSeen = true;
  const bs = res.faceBlendshapes?.[0]?.categories || [];
  const g = n => bs.find(c => c.categoryName === n)?.score || 0;
  const eL = ear(p, EYE_L), eR = ear(p, EYE_R);
  const bL = g('eyeBlinkLeft'), bR = g('eyeBlinkRight'), bl = (bL + bR) / 2;
  const down = (g('eyeLookDownLeft') + g('eyeLookDownRight')) / 2;
  if(det.rec) det.rec.push({ eL, eR, bL, bR, bl });   // calibration / countdown recording
  if(!det.baseL){ if(bl > .35){ det.tap?.({ t: now, face: 1, eL, eR, bL, bR, dn: down, sq: 0, lum: light.lum, lv: light.level, fire: 0 }); return; } det.baseL = eL; det.baseR = eR; det.openB = bl; }

  const c = calOr(), T = T_now();
  const L = closure(eL/det.baseL, bL, c), R = closure(eR/det.baseR, bR, c);
  // smooth out one-frame glitches (glasses glare, motion) with a median of the last 3 frames
  const raw = (L.c + R.c) / 2;
  det.hist.push(raw); if(det.hist.length > 3) det.hist.shift();
  const C = det.hist.length === 3 ? median(det.hist) : raw;
  const both = Math.min(L.c, R.c);                    // a blink closes BOTH eyes
  measureLight(p, now, raw);
  openness = 1 - Math.max(C, raw * .5);
  if(raw < T * .45) det.lastOpenT = now;              // eyes clearly open
  // how fast the eyes are closing: rise over the last 200 ms. Blinks snap shut, squints creep.
  det.rise.push([now, raw]); while(det.rise.length && now - det.rise[0][0] > 200) det.rise.shift();
  const noise = c.noise || .05;                       // how jittery YOUR signal is (measured in the eye check)
  const fastClose = raw - Math.min(...det.rise.map(r => r[1])) >= Math.max(.3, noise * 3);
  // lid gap AND tracker both say shut (a signal the eye check found unreliable, e.g. behind glare, isn't asked)
  const okE = c.wE < .35 || Math.min(L.cE, R.cE) > T*.6, okB = c.wB < .35 || Math.min(L.cB, R.cB) > T*.6;
  const agree = okE && okB && Math.max(c.wE >= .35 ? Math.min(L.cE,R.cE) : 0, c.wB >= .35 ? Math.min(L.cB,R.cB) : 0) > T*.8;

  let blink = false;
  if(raw >= T && both >= T * .7){
    if(!det.aboveT){ det.aboveT = now; det.ep = { fast: fastClose, agree:false, start: now }; }
    if(agree) det.ep.agree = true;
    const held = now - det.aboveT;
    const need = (det.ep.fast ? (HOLD_MS[opts.sens] || 90) : 450) + Math.max(0, noise - .06) * 1500; // noisy = wait a bit longer   // crept shut slowly = squint-ish, must hold much longer
    if(C >= T && held >= need) blink = true;
    det.below++;
  } else {
    // a quick blink can be over in 1-2 camera frames: count it when the eyes reopen,
    // if it snapped shut, both signals agreed, and it was short
    if(det.ep && !det.ep.done && raw < T * .7 && det.ep.fast && det.ep.agree && now - det.ep.start < 500) blink = true;
    if(raw < T * .7) det.ep = null;
    det.aboveT = 0; det.below = 0;
  }
  if(raw < T * .6) det.fired = false;
  if(down > .45 && bl < .5) blink = false;           // looking down at the phone, not blinking
  if(tooDark()) blink = false;                        // can't see well enough to judge: never end a game on it
  det.lastFire = blink && !det.fired;
  if(blink && !det.fired){ det.fired = true; if(det.ep) det.ep.done = true; det.onBlink?.(now); }
  // sample recorder: every raw number for this frame, plus what the detector decided
  det.tap?.({ t: now, face: 1, eL, eR, bL, bR, dn: down, sq: (g('eyeSquintLeft') + g('eyeSquintRight')) / 2,
    lum: light.lum, jit: light.jit, lv: light.level, raw, C, T, fire: det.lastFire ? 1 : 0 });

  // keep learning your open eyes (only while clearly open)
  if(raw < T * .3 && bl < .3){
    det.baseL += (eL-det.baseL)*.03; det.baseR += (eR-det.baseR)*.03; det.openB += (bl-det.openB)*.03;
  }
}

async function init(){
  setStatus('Loading eye tracker…');
  const { FaceLandmarker, FilesetResolver } = await import(new URL('vendor/vision_bundle.mjs', document.baseURI).href);
  const files = await FilesetResolver.forVisionTasks("./vendor/wasm");
  landmarker = await FaceLandmarker.createFromOptions(files, {
    baseOptions:{ modelAssetPath:"./vendor/face_landmarker.task", delegate:"GPU" },
    outputFaceBlendshapes:true, runningMode:"VIDEO", numFaces:1
  });
  setStatus('Allow the camera…');
  const stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:'user', width:{ideal:640}, height:{ideal:480}, frameRate:{ ideal:60, min:24 } }, audio:false });
  video.srcObject = stream; await video.play();
  setStatus('');
}
