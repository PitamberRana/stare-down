"use strict";
// Stare Down — eye sample recorder
// Hidden tool (open the game with ?record=1). Guides you through open eyes, blinks,
// squints, nearly-closed eyes and looking around, and records the raw numbers the
// detector sees: no video, no photos. You upload them (you get a short code) or save a file.

const REC_STEPS = [
  { k:'open',    big:'👀', title:'Eyes open',        text:'Look at the screen normally. Blink only if you really need to.', ms:10000 },
  { k:'blink',   big:'😑', title:'Blink on the beep', text:'Keep your eyes open. Every time it beeps and says BLINK, blink once, normally.', ms:22000, cues:10 },
  { k:'squint',  big:'😣', title:'Squint',            text:"Squint a little, like in bright sun. Don't close your eyes.", ms:8000 },
  { k:'nearly',  big:'😌', title:'Nearly closed',     text:'Almost close your eyes, but keep a tiny gap. Hold it.', ms:8000 },
  { k:'sqblink', big:'😖', title:'Squint + blink',    text:'Keep squinting. Blink on each beep.', ms:12000, cues:5 },
  { k:'down',    big:'⬇️', title:'Look down',         text:'Look at the bottom edge of your phone, eyes open.', ms:6000 },
  { k:'around',  big:'👁️', title:'Look around',       text:'Look left, right, up and around the screen. No blinking on purpose.', ms:8000 },
  { k:'tired',   big:'🥱', title:'Relaxed, tired eyes', text:'Let your eyes relax and get a little heavy, like late at night. Blink on each beep.', ms:12000, cues:4 },
];
const REC_KEY = 'staredown-samples', REC_CODE = 'staredown-sample-code';
let rec = null; // the session being recorded
const recOpts = { light: 'indoor', glasses: !!opts.glasses };
const r3 = v => v == null ? null : Math.round(v * 1000) / 1000;
const LV = { good:0, dim:1, dark:2 };

function recSessions(){ try { return JSON.parse(localStorage.getItem(REC_KEY) || '[]'); } catch { return []; } }
function recSave(list){ try { localStorage.setItem(REC_KEY, JSON.stringify(list)); return true; } catch { return false; } }

function openRecorder(){
  hideAll(); showHUD(false); state = 'recsetup';
  $('recScr').classList.remove('hidden'); $('cam').classList.remove('hidden');
  $('recStep').textContent = 'EYE SAMPLES'; $('recTitle').textContent = 'Record eye samples';
  $('recText').textContent = 'About 2 minutes. Numbers only, no video or photos. Nothing leaves your phone until you tap Upload.';
  ['recSetup','recStart'].forEach(id => $(id).classList.remove('hidden'));
  ['recBig','recProgWrap','recDoneBox'].forEach(id => $(id).classList.add('hidden'));
  $('recGlasses').checked = recOpts.glasses; recSegs();
  $('recInfo').textContent = ''; recLiveLoop();
  const n = recSessions().length;
  $('recStart').textContent = n ? `Start recording (${n} saved)` : 'Start recording';
}
function recSegs(){ document.querySelectorAll('#recLight button').forEach(b => b.classList.toggle('on', b.dataset.v === recOpts.light)); }
document.querySelectorAll('#recLight button').forEach(b => b.onclick = () => { recOpts.light = b.dataset.v; recSegs(); });
$('recGlasses').onchange = e => { recOpts.glasses = e.target.checked; };

// live readout on the setup screen so you can see what the camera thinks
let recLiveT = 0;
function recLiveLoop(){
  if(state !== 'recsetup' && state !== 'record') return;
  const now = performance.now();
  if(now - recLiveT > 300){
    recLiveT = now;
    const word = { good:'✅ Good light', dim:'💡 A bit dark', dark:'🌙 Too dark' }[light.level];
    $('recLive').textContent = !landmarker ? '' : !faceSeen ? "Can't see your face" : `${word} · brightness ${Math.round(light.lum)}`;
  }
  requestAnimationFrame(recLiveLoop);
}

$('recStart').onclick = async () => {
  try { audioInit(); if(!landmarker || !video.srcObject || video.readyState < 2) await init(); }
  catch(e){ $('recInfo').textContent = 'Could not start the camera: ' + e.message; return; }
  rec = { v:1, light: recOpts.light, glasses: recOpts.glasses, day: new Date().toISOString().slice(0,10),
          sens: opts.sens, cal: cal ? { X: cal.X, closedB: cal.closedB, blinkX: cal.blinkX, squintX: cal.squintX } : null,
          steps: REC_STEPS.map(s => s.k), cols: ['t','step','face','eL','eR','bL','bR','dn','sq','lum','jit','raw','C','T','fire','lv'],
          f: [], cues: [] };
  ['recSetup','recStart'].forEach(id => $(id).classList.add('hidden'));
  ['recBig','recProgWrap'].forEach(id => $(id).classList.remove('hidden'));
  rec.t0 = performance.now(); recStartStep(0);
  det.onBlink = null; state = 'record';
  det.tap = fr => {
    if(!rec || rec.step == null) return;
    rec.f.push([Math.round(fr.t - rec.t0), rec.step, fr.face, r3(fr.eL), r3(fr.eR), r3(fr.bL), r3(fr.bR), r3(fr.dn), r3(fr.sq),
                Math.round(fr.lum ?? 0), r3(fr.jit), r3(fr.raw), r3(fr.C), r3(fr.T), fr.fire ?? 0, LV[fr.lv] ?? null]);
  };
};

function recStartStep(i){
  const s = REC_STEPS[i]; rec.step = i; rec.stepT = performance.now();
  $('recStep').textContent = `STEP ${i+1} OF ${REC_STEPS.length}`; $('recTitle').textContent = s.title; $('recText').textContent = s.text;
  $('recBig').textContent = s.big; $('recBig').style.color = '';
  // spread the beeps out with a little randomness, so you can't anticipate them
  rec.plan = [];
  if(s.cues){ const gap = (s.ms - 2500) / s.cues; for(let c = 0; c < s.cues; c++) rec.plan.push(1500 + c*gap + Math.random()*gap*.5); }
  SFX.tick(2); vibe(30);
}

function recTick(now){
  if(!rec || rec.step == null) return;
  const s = REC_STEPS[rec.step], el = now - rec.stepT;
  $('recProg').style.width = Math.min(100, el / s.ms * 100) + '%';
  $('recInfo').textContent = !faceSeen ? "Can't see your face" : tooDark() ? '🌙 Very dark. Keep going, this is useful too' : '';
  if(rec.plan.length && el >= rec.plan[0]){
    rec.plan.shift(); rec.cues.push([Math.round(now - rec.t0), rec.step]);
    SFX.tick(1); vibe(40); $('recBig').textContent = 'BLINK'; $('recBig').style.color = '#5ee6a0';
    setTimeout(() => { if(rec && REC_STEPS[rec.step] === s){ $('recBig').textContent = s.big; $('recBig').style.color = ''; } }, 450);
  }
  if(el >= s.ms){ rec.step + 1 < REC_STEPS.length ? recStartStep(rec.step + 1) : recFinish(); }
}

function recFinish(){
  det.tap = null; state = 'recdone'; SFX.win(); vibe([30,60,30]);
  const done = rec; rec = null; delete done.plan; delete done.stepT; delete done.step; delete done.t0;
  if(done.f.filter(r => r[2]).length < 100){ // the camera never saw a face: don't keep an empty sample
    openRecorder(); $('recInfo').textContent = "The camera couldn't see your face, so nothing was saved. Face the phone in some light and try again."; return;
  }
  const secs = done.f.length ? done.f[done.f.length-1][0] / 1000 : 1;
  done.fps = Math.round(done.f.length / secs);
  done.lumAvg = Math.round(done.f.reduce((a, r) => a + r[9], 0) / Math.max(1, done.f.length));
  const list = recSessions(); list.push(done);
  const ok = recSave(list);
  $('recStep').textContent = 'DONE'; $('recTitle').textContent = 'Thanks! Sample saved';
  $('recText').textContent = `${done.f.length} frames at about ${done.fps} per second, ${done.cues.length} blinks on cue.`;
  ['recBig','recProgWrap'].forEach(id => $(id).classList.add('hidden'));
  $('recDoneBox').classList.remove('hidden'); $('recInfo').textContent = ok ? '' : 'Phone storage is full: upload now, or this one is lost.';
  if(!ok) window._recUnsaved = done;
  recShowSaved();
}
function recShowSaved(){
  const list = recSessions(); const up = list.filter(s => s.up).length;
  const by = list.map(s => `${s.light}${s.glasses ? ' 👓' : ''}`).join(', ');
  $('recSaved').textContent = list.length ? `${list.length} saved (${by}). ${up} uploaded.` : '';
  const code = localStorage.getItem(REC_CODE);
  $('recCodeBox').classList.toggle('hidden', !code); if(code) $('recCode').textContent = code;
}

$('recUpload').onclick = async () => {
  const list = recSessions(); if(window._recUnsaved){ list.push(window._recUnsaved); }
  const todo = list.filter(s => !s.up);
  if(!todo.length){ $('recInfo').textContent = 'Everything is already uploaded.'; return; }
  $('recUpload').disabled = true;
  try {
    for(const s of todo){
      $('recUpload').textContent = `Uploading ${todo.indexOf(s)+1} of ${todo.length}…`;
      const r = await fetch(API('samples'), { method:'POST', headers:{ 'Content-Type':'application/json' },
        body: JSON.stringify({ code: localStorage.getItem(REC_CODE) || '', session: { ...s, up: undefined } }) });
      const j = await r.json().catch(() => ({}));
      if(!r.ok || !j.code) throw new Error(j.error || ('server said ' + r.status));
      localStorage.setItem(REC_CODE, j.code); s.up = 1;
      if(j.permanent === false) window._recTemp = true;
    }
    delete window._recUnsaved; recSave(list);
    $('recInfo').textContent = window._recTemp ? 'Note: the server is using temporary storage right now, so also tap Save as file.' : ''; $('recUpload').textContent = '✓ Uploaded';
  } catch(e){
    recSave(list); $('recInfo').textContent = "Upload failed (" + e.message + "). Your samples are still saved. Try again, or use Save as file.";
    $('recUpload').textContent = '⬆︎ Upload samples';
  }
  $('recUpload').disabled = false; recShowSaved();
};
$('recDownload').onclick = async () => {
  const list = recSessions(); if(window._recUnsaved) list.push(window._recUnsaved);
  const blob = new Blob([JSON.stringify(list)], { type:'application/json' });
  const name = `stare-down-samples-${new Date().toISOString().slice(0,10)}.json`;
  const file = new File([blob], name, { type:'application/json' });
  if(navigator.canShare?.({ files:[file] })){ try { await navigator.share({ files:[file], title:'Stare Down eye samples' }); return; } catch {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
};
$('recAgain').onclick = () => openRecorder();
$('recClose').onclick = () => { det.tap = null; rec = null; state = 'menu'; $('recScr').classList.add('hidden'); $('cam').classList.add('hidden'); $('start').classList.remove('hidden'); };
