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
