"use strict";
// Stare Down — eyes
// Camera + blink detection, and the saved settings.

// ---------- Eye tracking ----------
// Each eye's openness = average gap between 3 pairs of eyelid points / eye width.
// It's compared against YOUR open-eye size, which keeps re-learning as you move.
// A blink = lids dropping below your personal threshold (set by calibration, between
// your squint and your closed eyes). Catches fast blinks from a single camera frame
// when the face tracker agrees, so short blinks aren't missed.
const EYE_L = { c:[33,133], v:[[160,144],[159,145],[158,153]] };
const EYE_R = { c:[362,263], v:[[385,380],[386,374],[387,373]] };
const d2 = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const ear = (p,e) => e.v.reduce((s,[a,b]) => s + d2(p[a],p[b]), 0) / 3 / d2(p[e.c[0]],p[e.c[1]]);
const median = a => { const b = [...a].sort((x,y)=>x-y); return b[Math.floor(b.length/2)] || 0; };
const pct = (a,q) => { const b = [...a].sort((x,y)=>x-y); return b[Math.min(b.length-1, Math.floor(b.length*q))] || 0; };

// settings + personal calibration (saved on the phone)
const opts = Object.assign({ sound:true, vibe:true, sens:'normal' }, JSON.parse(localStorage.getItem('staredown-opts') || '{}'));
let cal = JSON.parse(localStorage.getItem('staredown-cal') || 'null'); // { thr, closed, squint }
const SENS_OFF = { relaxed:-.07, normal:0, strict:.07 };
const thrNow = () => Math.min(.75, Math.max(.15, (cal?.thr ?? .42) + (SENS_OFF[opts.sens] || 0)));
let BLINK_RATIO = thrNow();
const saveOpts = () => { localStorage.setItem('staredown-opts', JSON.stringify(opts)); BLINK_RATIO = thrNow(); document.getElementById('eyeline').style.left = (BLINK_RATIO/1.2*100) + '%'; if(master) master.gain.value = opts.sound ? 1 : 0; };
const vibe = p => { if(opts.vibe) navigator.vibrate?.(p); };

let landmarker, lastVideoTime = -1;
let openness = 1, faceSeen = false, calib = [];
const det = { baseL:0, baseR:0, below:0, fired:false, lastOpenT:0, onBlink:null, rec:null };
function resetBase(){ det.baseL = det.baseR = 0; }

function readEyes(now){
  if(!landmarker || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  lastVideoTime = video.currentTime;
  const res = landmarker.detectForVideo(video, now);
  const p = res.faceLandmarks?.[0];
  if(!p){ faceSeen = false; det.below = 0; return; }
  faceSeen = true;
  const bs = res.faceBlendshapes?.[0]?.categories || [];
  const g = n => bs.find(c => c.categoryName === n)?.score || 0;
  const eL = ear(p, EYE_L), eR = ear(p, EYE_R);
  const bl = (g('eyeBlinkLeft') + g('eyeBlinkRight')) / 2;
  const down = (g('eyeLookDownLeft') + g('eyeLookDownRight')) / 2;
  if(det.rec) det.rec.push({ eL, eR, bl });           // calibration / countdown recording
  if(!det.baseL){ if(bl > .35) return; det.baseL = eL; det.baseR = eR; }
  const o = ((eL/det.baseL) + (eR/det.baseR)) / 2;
  openness = o;
  if(o > .8) det.lastOpenT = now;

  const thr = BLINK_RATIO;
  if(o < thr) det.below++; else { det.below = 0; det.fired = false; }
  // 2+ frames below = blink. 1 frame = blink only if it was a sudden drop and the tracker agrees.
  let blink = det.below >= 2 || (det.below === 1 && bl > .45 && now - det.lastOpenT < 350);
  if(down > .45 && bl < .5) blink = false;           // looking down at the phone, not blinking
  if(blink && !det.fired){ det.fired = true; det.onBlink?.(now); }

  // keep learning your open-eye size (ignores squints and blinks)
  if(o > .82 && o < 1.4 && det.below === 0 && bl < .3){ det.baseL += (eL-det.baseL)*.03; det.baseR += (eR-det.baseR)*.03; }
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
