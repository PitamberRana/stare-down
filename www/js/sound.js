"use strict";
// Stare Down — sound
// Every sound, made live with the Web Audio API (no audio files).

// ---------- Sound design (all synthesized live, no audio files) ----------
let ac, master, verb, noiseBuf, amb = null;
function audioInit(){
  if(ac) return ac.resume();
  ac = new (window.AudioContext||window.webkitAudioContext)();
  const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  master = ac.createGain(); master.gain.value = opts.sound ? 1 : 0;
  master.connect(comp).connect(ac.destination);
  // reverb from a generated impulse
  verb = ac.createConvolver();
  const len = ac.sampleRate*2.8, ir = ac.createBuffer(2, len, ac.sampleRate);
  for(let c=0;c<2;c++){ const d = ir.getChannelData(c); for(let i=0;i<len;i++) d[i] = (Math.random()*2-1)*Math.pow(1-i/len, 2.6); }
  verb.buffer = ir;
  const vg = ac.createGain(); vg.gain.value = .45; verb.connect(vg).connect(master);
  noiseBuf = ac.createBuffer(1, ac.sampleRate*2, ac.sampleRate);
  const nd = noiseBuf.getChannelData(0); for(let i=0;i<nd.length;i++) nd[i] = Math.random()*2-1;
}
const now_ = () => ac ? ac.currentTime : 0; // safe even if sound never started
function out(node, wet=.3){ node.connect(master); if(wet){ const g = ac.createGain(); g.gain.value = wet; node.connect(g).connect(verb); } return node; }
function env(g, t, a, peak, d){ g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t+a); g.gain.exponentialRampToValueAtTime(0.0001, t+a+d); }
function osc(type, f, t, dur, peak, { to, a=.005, wet=.3, detune=0, filter } = {}){
  if(!ac || !opts.sound) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = detune;
  if(to) o.frequency.exponentialRampToValueAtTime(to, t+dur);
  env(g, t, a, peak, dur);
  let n = o.connect(g);
  if(filter){ const bq = ac.createBiquadFilter(); bq.type = filter[0]; bq.frequency.value = filter[1]; bq.Q.value = filter[2]||1; n = n.connect(bq); }
  out(n, wet); o.start(t); o.stop(t+a+dur+.05);
}
function noise(t, dur, peak, type, f0, f1, { a=.005, q=1, wet=.3 } = {}){
  if(!ac || !opts.sound) return;
  const s = ac.createBufferSource(), bq = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; bq.type = type; bq.Q.value = q;
  bq.frequency.setValueAtTime(f0, t); if(f1) bq.frequency.exponentialRampToValueAtTime(f1, t+dur);
  env(g, t, a, peak, dur);
  out(s.connect(bq).connect(g), wet); s.start(t); s.stop(t+a+dur+.05);
}

// Dark ambience: detuned drone + wind, gets louder/brighter with tension
function ambStart(){
  if(!ac || amb) return;
  const g = ac.createGain(); g.gain.value = 0; out(g, .5);
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; lp.connect(g);
  const oscs = [55, 55.4, 82.4, 110.7].map((f,i) => { const o = ac.createOscillator(); o.type = i<2 ? 'sawtooth' : 'triangle'; o.frequency.value = f; const og = ac.createGain(); og.gain.value = i<2 ? .05 : .03; o.connect(og).connect(lp); o.start(); return o; });
  const w = ac.createBufferSource(); w.buffer = noiseBuf; w.loop = true;
  const wf = ac.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = .8;
  const wg = ac.createGain(); wg.gain.value = .05; w.connect(wf).connect(wg).connect(g); w.start();
  const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = .13; lg.gain.value = 300; lfo.connect(lg).connect(wf.frequency); lfo.start();
  amb = { g, lp, oscs };
  g.gain.linearRampToValueAtTime(.55, now_()+2);
}
function ambTension(p, calm){ // p 0..1
  if(!amb) return;
  const t = now_();
  amb.g.gain.setTargetAtTime(calm ? .25 : .45 + p*.5, t, .3);
  amb.lp.frequency.setTargetAtTime(calm ? 200 : 260 + p*900, t, .3);
}

// Heartbeat, speeds up as you hold the stare
let nextBeat = 0, lastAmb = 0;
function heartbeat(p){
  if(!ac || !opts.sound) return;
  const t = now_(); if(t < nextBeat) return;
  const bpm = 62 + p*90; nextBeat = t + 60/bpm;
  const v = .35 + p*.45;
  osc('sine', 75, t, .16, v, { to: 38, wet: .05 });
  osc('sine', 68, t+.17, .2, v*.75, { to: 34, wet: .05 });
  noise(t, .05, v*.15, 'lowpass', 300, 0, { wet: 0 });
}

const SFX = {
  click(){ if(!ac) return; const t = now_(); osc('triangle', 1200, t, .04, .08, { wet: 0 }); },
  tick(n){ const t = now_(); const f = [0, 660, 590, 520][n] || 600;
    osc('triangle', f, t, .22, .35, { wet: .35 }); osc('sine', f*2, t, .1, .12, { wet: .2 }); noise(t, .03, .2, 'highpass', 3000, 0, { wet: 0 }); },
  go(){ const t = now_();
    osc('sine', 110, t, .9, .9, { to: 40, wet: .2 }); noise(t, .6, .5, 'lowpass', 2500, 120, { wet: .5 });
    [220, 233, 330].forEach(f => osc('sawtooth', f, t, 1.2, .08, { a: .01, wet: .6, filter: ['lowpass', 1400] })); },
  roundIn(){ const t = now_(); [55, 58.3].forEach(f => osc('sawtooth', f, t, 2.2, .18, { a: .4, wet: .7, filter: ['lowpass', 500] }));
    noise(t, 1.8, .15, 'bandpass', 200, 1600, { a: .6, q: 3, wet: .8 }); },
  flash(){ const t = now_(); noise(t, .25, .6, 'highpass', 2000, 0, { wet: .6 }); osc('square', 2200, t, .12, .1, { to: 900, wet: .4 }); },
  shake(){ const t = now_(); noise(t, .9, .7, 'lowpass', 180, 60, { a: .05, wet: .3 }); osc('sine', 42, t, .9, .6, { a: .05, wet: .1 }); },
  lunge(){ const t = now_(); noise(t, .45, .5, 'bandpass', 300, 3000, { a: .12, q: 2, wet: .4 });
    const o = ac && opts.sound && ac.createOscillator();
    if(o){ const g = ac.createGain(), tr = ac.createOscillator(), tg = ac.createGain(), f = ac.createBiquadFilter();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(60, t+.7);
      tr.frequency.value = 28; tg.gain.value = 30; tr.connect(tg).connect(o.frequency);
      f.type = 'lowpass'; f.frequency.value = 900; env(g, t, .06, .35, .7);
      out(o.connect(f).connect(g), .4); o.start(t); tr.start(t); o.stop(t+.9); tr.stop(t+.9); } },
  flicker(){ const t = now_(); for(let i=0;i<7;i++){ osc('square', 200+Math.random()*2400, t+i*.045, .035, .08, { wet: .1 }); } noise(t, .3, .15, 'highpass', 6000, 0, { wet: 0 }); },
  scream(){ const t = now_();
    [1, 1.06, 1.5, 2.02].forEach((m,i) => osc('sawtooth', 620*m, t, 1.1, .12, { to: 180*m, a: .04, detune: i*12, wet: .7, filter: ['bandpass', 1500, 1.5] }));
    noise(t, 1, .45, 'bandpass', 2500, 700, { a: .03, q: 1.2, wet: .7 }); },
  win(){ const t = now_(); [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f,i) => { osc('triangle', f, t+i*.09, .9, .22, { wet: .7 }); osc('sine', f*2, t+i*.09, .5, .06, { wet: .8 }); });
    noise(t, 1.4, .06, 'highpass', 6000, 0, { a: .3, wet: .9 }); },
  lose(){ const t = now_();
    noise(t, .5, .9, 'lowpass', 6000, 300, { wet: .5 }); osc('sine', 90, t, 1.2, 1, { to: 30, wet: .2 });
    [185, 196, 277, 293.7].forEach(f => osc('sawtooth', f, t, 1.6, .12, { to: f*.5, a: .01, wet: .8, filter: ['lowpass', 2200] })); },
  rest(){ const t = now_(); [261.6, 329.6, 392].forEach((f,i) => osc('sine', f, t+i*.12, 1.8, .07, { a: .25, wet: .9 })); },
  joined(){ const t = now_(); [440, 660].forEach((f,i) => osc('triangle', f, t+i*.1, .3, .2, { wet: .4 })); },
};
// kept for older call sites
function tone(freq, dur, type='sine', vol=.15, slide=0){ if(!ac) return; osc(type, freq, now_(), dur, vol, slide ? { to: freq*slide } : {}); }
function startDrone(){ ambStart(); }
