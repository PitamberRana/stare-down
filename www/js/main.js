"use strict";
// Stare Down — main
// Starts everything. Loaded last.

document.addEventListener('pointerdown', e => { if(e.target.closest('button')) SFX.click(); });
if(!NATIVE && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
requestAnimationFrame(loop);
