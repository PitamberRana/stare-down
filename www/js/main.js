"use strict";
// Stare Down — main
// Starts everything. Loaded last.

document.addEventListener('pointerdown', e => { if(e.target.closest('button')) SFX.click(); });
if(!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
requestAnimationFrame(loop);

// Anonymous install count: tells the server "one more device opened the game" and how
// (Android app, iPhone home screen, browser...). Sends a random id made on this phone, nothing else.
(function ping(){
  try {
    let id = localStorage.getItem('staredown-id');
    if(!id){ id = crypto.randomUUID ? crypto.randomUUID() : ([1e7]+-1e3+-4e3+-8e3+-1e11).replace(/[018]/g, c => (c ^ Math.random()*16 >> c/4).toString(16)); localStorage.setItem('staredown-id', id); }
    const day = new Date().toISOString().slice(0,10);
    if(localStorage.getItem('staredown-pinged') === day) return; // once a day is enough
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const home = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    const kind = NATIVE ? (window.Capacitor.getPlatform() === 'ios' ? 'ios-app' : 'android-app') : home ? (ios ? 'ios-home' : 'android-home') : 'web';
    fetch(API('ping'), { method:'POST', headers:{ 'Content-Type':'application/json' }, body: JSON.stringify({ id, kind }) })
      .then(r => { if(r.ok) localStorage.setItem('staredown-pinged', day); }).catch(()=>{});
  } catch {}
})();

// iPhone install guide: after "Install on iPhone" on the download page (?install=1)
(function installGuide(){
  const q = new URLSearchParams(location.search);
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const home = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if(!q.has('install') || !ios || home || NATIVE) return;
  const ua = navigator.userAgent;
  const notSafari = /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|musical_ly|Twitter/.test(ua);
  $('howto').classList.add('hidden');
  $('installGuide').classList.remove('hidden');
  $('igSafari').classList.toggle('hidden', notSafari);
  $('igOther').classList.toggle('hidden', !notSafari);
  $('igArrow').classList.toggle('hidden', notSafari);
  $('igCopy').onclick = async () => {
    const link = location.origin + location.pathname + '?install=1';
    try { await navigator.clipboard.writeText(link); $('igCopy').textContent = 'Copied ✓ Now open Safari and paste'; }
    catch { prompt('Copy this link, then open it in Safari:', link); }
  };
  document.querySelectorAll('[data-ig-close]').forEach(b => b.onclick = () => $('installGuide').classList.add('hidden'));
})();

// hidden sample recorder: open the game with ?record=1
if(new URLSearchParams(location.search).has('record')) setTimeout(() => { $('howto').classList.add('hidden'); openRecorder(); }, 0);
