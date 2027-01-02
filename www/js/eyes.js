"use strict";
// Stare Down — eyes
// Camera + blink detection, and the saved settings.

// ---------- Eye tracking ----------
// Tuned on real recordings (indoor, with glasses, 54 fps). What we learned:
//  - a real blink takes BOTH eyes down to ~5-12% of their open size, and the face
//    tracker's blink score jumps to ~0.7 in the same frames;
//  - squints, "nearly closed" and tired eyes stay at ~27% open or more, even with glasses.
// So a blink = the MORE-open eye drops below your line (about 17% open; set by the eye
// check) while the tracker agrees, for 2 camera frames (1 frame if it's extra deep).
const EYE_L = { c:[33,133], v:[[160,144],[159,145],[158,153]] };
const EYE_R = { c:[362,263], v:[[385,380],[386,374],[387,373]] };
const d2 = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const ear = (p,e) => e.v.reduce((s,[a,b]) => s + d2(p[a],p[b]), 0) / 3 / d2(p[e.c[0]],p[e.c[1]]);
const median = a => { const b = [...a].sort((x,y)=>x-y); return b[Math.floor(b.length/2)] || 0; };
const pct = (a,q) => { const b = [...a].sort((x,y)=>x-y); return b[Math.min(b.length-1, Math.floor(b.length*q))] || 0; };
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

// settings + personal calibration (saved on the phone, one for glasses and one without)
const opts = Object.assign({ sound:true, vibe:true, sens:'normal', glasses:false }, JSON.parse(localStorage.getItem('staredown-opts') || '{}'));
const calKey = () => opts.glasses ? 'staredown-cal3-glasses' : 'staredown-cal3';
const loadCal = () => { const c = JSON.parse(localStorage.getItem(calKey()) || 'null'); return c && c.v === 3 ? c : null; };
let cal = loadCal(); // { v:3, X, closedB } : X = your blink line (share of open size), closedB = tracker score when shut
const calOr = () => cal || { X:.18, closedB:.72 };    // defaults from the recordings: work without an eye check
const SENS_MUL = { relaxed:.88, normal:1, strict:1.15 }; // relaxed = must close further
// your blinks, learned while you play: each quick, deep dip is remembered (per glasses on/off).
// Dim light and glasses make blinks look shallower (16-25% open instead of ~5%), so the line
// follows how YOUR blinks look right now: 1.5x their typical depth, between 18% and 30%.
const dipKey = () => opts.glasses ? 'staredown-dips-glasses' : 'staredown-dips';
let dips = (() => { try { return JSON.parse(localStorage.getItem(dipKey()) || '[]'); } catch { return []; } })();
dips = dips.filter(d => Array.isArray(d));
const learnedX = () => dips.length >= 3 ? Math.min(.3, Math.max(.18, 1.5 * median(dips.map(d => d[0])))) : null;
const learnedS = () => dips.length >= 3 ? median(dips.map(d => d[1])) : null;   // tracker score at the bottom of your blinks
const X_now = () => Math.min(.34, Math.max(.08, (learnedX() ?? calOr().X) * (SENS_MUL[opts.sens] || 1)));
const thrNow = () => X_now();                          // the white line on the eye meters
const T_now = X_now;                                   // (kept for the sample recorder)
let BLINK_RATIO = thrNow();
const saveOpts = () => {
  localStorage.setItem('staredown-opts', JSON.stringify(opts)); cal = loadCal();
  try { dips = JSON.parse(localStorage.getItem(dipKey()) || '[]').filter(d => Array.isArray(d)); } catch { dips = []; } BLINK_RATIO = thrNow();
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
  if(raw > .6 && light.last > .6) light.jit += (Math.abs(raw - light.last) - light.jit) * .1; // frame-to-frame jitter with open eyes
  light.last = raw;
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
const det = { baseL:0, baseR:0, openB:.1, dt:33, lastT:0, dip:null, below:0, fired:false, onBlink:null, rec:null, lastFire:false };
function resetBase(){ det.baseL = det.baseR = 0; }
// re-learn "your open eyes" from a recording (countdown or eye check)
function relearn(rec){
  const open = (rec || []).filter(r => r.bl < .3);
  if(open.length < 5) return false;
  det.baseL = median(open.map(r => r.eL)); det.baseR = median(open.map(r => r.eR));
  det.openB = median(open.map(r => r.bl)); det.below = 0; det.fired = false;
  return true;
}

function readEyes(now){
  if(!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const res = landmarker.detectForVideo(video, now);
  const p = res.faceLandmarks?.[0];
  if(!p){ faceSeen = false; det.below = 0; det.tap?.({ t: now, face: 0 }); return; }
  faceSeen = true;
  const bs = res.faceBlendshapes?.[0]?.categories || [];
  const g = n => bs.find(c => c.categoryName === n)?.score || 0;
  const eL = ear(p, EYE_L), eR = ear(p, EYE_R);
  const bL = g('eyeBlinkLeft'), bR = g('eyeBlinkRight'), bl = (bL + bR) / 2;
  const down = (g('eyeLookDownLeft') + g('eyeLookDownRight')) / 2;
  if(det.rec) det.rec.push({ eL, eR, bL, bR, bl });   // calibration / countdown recording
  if(!det.baseL){ if(bl > .35){ det.tap?.({ t: now, face: 1, eL, eR, bL, bR, dn: down, sq: 0, lum: light.lum, lv: light.level, fire: 0 }); return; } det.baseL = eL; det.baseR = eR; det.openB = bl; }

  const c = calOr();
  const x = Math.max(eL/det.baseL, eR/det.baseR);     // the MORE-open eye: a blink shuts both
  // (no special case for looking down: in the recordings, looking at the bottom of the phone
  //  never got below ~20% open, and closing lids raise the tracker's "look down" score anyway)
  const X = X_now();
  const sB = Math.min(bL, bR);                        // the tracker's score for the less-shut eye
  const closedB = learnedS() ?? c.closedB;
  const bNeed = det.openB + (Math.max(closedB, det.openB + .2) - det.openB) * .7; // tracker must agree too
  openness = x;
  measureLight(p, now, x);

  // camera speed: a fast blink lasts ~40-150 ms, so a slow camera may catch only one shut frame
  if(det.lastT) det.dt += (Math.min(200, now - det.lastT) - det.dt) * .05; det.lastT = now;
  // shut = below your line with the tracker agreeing, OR a little above the line with the tracker
  // as sure as it is at the bottom of your usual blinks (blinking while squinting in dim light)
  const sureB = learnedS() != null ? Math.max(bNeed, learnedS() - .03) : 2;
  const deep = (x <= X && sB >= bNeed) || (x <= X * 1.3 && sB >= sureB);
  if(deep){ if(!det.below) det.deepT = now; det.below++; } else det.below = 0;
  // shut for at least ~55 ms (real blinks: 100-300 ms; lid flickers while squinting: 40-70 ms).
  // Each frame counts for its own length, so a slow camera's single shut frame (~66 ms) is enough.
  const shutMs = deep ? now - det.deepT + det.dt : 0;
  // on a slow camera (under ~35 fps) one shut frame is enough if it's clearly deep (flickers are shallow)
  let blink = shutMs >= 50 || (det.dt > 28 && deep && (x <= X * .7 || sB >= sureB + .05));
  if(x > X * 1.6) det.fired = false;                  // eyes opened again: ready for the next blink
  if(tooDark()) blink = false;                        // can't see well enough to judge: never end a game on it
  det.lastFire = blink && !det.fired;
  if(blink && !det.fired){ det.fired = true; det.onBlink?.(now); }
  // learn from quick deep dips (a blink, whether or not it counted): <600 ms, under 38% open, tracker agreeing
  if(x < .4){ if(!det.dip) det.dip = { t: now, x, s: sB }; else { det.dip.x = Math.min(det.dip.x, x); det.dip.s = Math.max(det.dip.s, sB); } }
  else if(det.dip && x > .6){
    const d = det.dip; det.dip = null;
    if(now - d.t < 600 && d.x < .38 && d.s > det.openB + .3 && !tooDark()){
      dips.push([+d.x.toFixed(3), +d.s.toFixed(3)]); if(dips.length > 9) dips.shift();
      try { localStorage.setItem(dipKey(), JSON.stringify(dips)); } catch {}
    }
  }
  // sample recorder: every raw number for this frame, plus what the detector decided
  det.tap?.({ t: now, face: 1, eL, eR, bL, bR, dn: down, sq: (g('eyeSquintLeft') + g('eyeSquintRight')) / 2,
    lum: light.lum, jit: light.jit, lv: light.level, raw: x, C: sB, T: X, fire: det.lastFire ? 1 : 0 });

  // keep learning your open eyes (only while clearly open)
  if(x > .8 && x < 1.3 && bl < .3){
    det.baseL += (eL-det.baseL)*.02; det.baseR += (eR-det.baseR)*.02; det.openB += (bl-det.openB)*.02;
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
