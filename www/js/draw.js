"use strict";
// Stare Down — draw
// Draws each frame: background, monster or opponent video, countdown and text.

// ---------- Drawing ----------
const motes = Array.from({length:60}, () => ({ x:Math.random(), y:Math.random(), s:Math.random()*2+.5, v:Math.random()*.02+.005 }));

function draw(now, gh){
  const t = now/1000;
  const prog = state==='stare' ? Math.min(elapsed/(isFinite(gh.goal) ? gh.goal : 60),1) : state==='win' ? 1 : 0;

  // background fog
  ctx.fillStyle = '#05040a'; ctx.fillRect(0,0,W,H);
  const bg = ctx.createRadialGradient(W/2,H*0.42,10,W/2,H*0.42,Math.max(W,H)*0.75);
  bg.addColorStop(0,`hsla(${gh.hue},55%,${14+prog*6}%,1)`); bg.addColorStop(1,'#05040a');
  ctx.fillStyle = bg; ctx.fillRect(0,0,W,H);
  for(const m of motes){
    m.y -= m.v*0.016*3; if(m.y < 0){ m.y = 1; m.x = Math.random(); }
    ctx.fillStyle = `hsla(${gh.hue},80%,80%,${.15+.2*Math.sin(t*2+m.x*9)})`;
    ctx.beginPath(); ctx.arc(m.x*W + Math.sin(t+m.y*6)*10, m.y*H, m.s, 0, Math.PI*2); ctx.fill();
  }

  const size = Math.min(W, H*0.75)/420;
  const cx = W/2 + (Math.random()-.5)*shake*28 + Math.sin(t*0.7)*8;
  const cy = H*0.44 + Math.sin(t*1.3)*12 + (Math.random()-.5)*shake*28;
  const sc = size * (1 + lunge*0.55 + prog*0.2);
  const lid = state==='win' ? Math.min(1, fade*3) : 0;
  let alpha = (state==='win' ? 1 - Math.max(0,(fade-.6)/.4) : 1) * (glitch > .1 && Math.random() < .5 ? .25 : 1);

  const pv = $('peer');
  if(mode === 'duel' && pv.readyState >= 2 && pv.videoWidth){
    const k = Math.max(W/pv.videoWidth, H/pv.videoHeight);
    const vw = pv.videoWidth*k, vh = pv.videoHeight*k;
    ctx.save(); ctx.translate(W/2 + (Math.random()-.5)*shake*20, H/2); ctx.scale(-1,1);
    ctx.drawImage(pv, -vw/2, -vh/2, vw, vh); ctx.restore();
  } else {
    ctx.save(); ctx.translate(cx,cy); ctx.scale(sc,sc); ctx.globalAlpha = alpha;
    drawMonster(t, gh, prog, lid);
    ctx.restore(); ctx.globalAlpha = 1;
  }

  // vignette
  const v = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*0.3,W/2,H/2,Math.max(W,H)*0.7);
  v.addColorStop(0,'rgba(0,0,0,0)'); v.addColorStop(1,`rgba(0,0,0,${.6+prog*.3})`);
  ctx.fillStyle = v; ctx.fillRect(0,0,W,H);

  // text
  ctx.textAlign='center'; ctx.fillStyle='#e9f0ff';
  const ty = H*0.86;
  if(state==='countdown'){
    ctx.font='800 26px system-ui'; if(gh.boss) ctx.fillStyle = '#ffd166'; ctx.fillText((gh.boss ? '👑 ' : '') + gh.name.toUpperCase(), W/2, ty); ctx.fillStyle = '#e9f0ff';
    ctx.font='400 15px system-ui'; ctx.fillText(isFinite(gh.goal) ? `Don't blink for ${fmtTime(gh.goal)}` : mode==='duel' ? 'First to blink loses' : gh.endless && record ? `Beat your record: ${record.toFixed(1)}s` : 'Stare as long as you can', W/2, ty+26);
    // big countdown number
    const left = 3 - elapsed, n = Math.max(1, Math.ceil(left)), f = left - Math.floor(left); // 1→0 within each second
    const waiting = left <= 0; // still calibrating
    ctx.save(); ctx.translate(W/2, H*0.44);
    const s = waiting ? 1 : 0.7 + f*0.9;
    ctx.scale(s, s); ctx.globalAlpha = waiting ? 0.6 : Math.min(1, f*2.2);
    ctx.font = `900 ${Math.min(W,H)*0.42}px system-ui`; ctx.textBaseline='middle';
    ctx.lineWidth = 10; ctx.strokeStyle = '#000'; ctx.strokeText(waiting ? '…' : n, 0, 0);
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#ff5a6a'; ctx.shadowBlur = 40; ctx.fillText(waiting ? '…' : n, 0, 0);
    ctx.restore(); ctx.textBaseline='alphabetic';
    if(waiting){ ctx.font='600 15px system-ui'; ctx.fillStyle='#ffd166'; ctx.fillText(tooDark() ? '🌙 Too dark to see your eyes. Find more light' : 'Look at the screen with eyes open', W/2, ty+48); }
    else if(light.level === 'dim'){ ctx.font='600 14px system-ui'; ctx.fillStyle='#ffd166'; ctx.fillText('💡 A bit dark. Face a light for best results', W/2, ty+48); }
  }
  if(state==='win'){ ctx.fillStyle = gh.boss ? '#ffd166' : '#9ff0c0'; ctx.font='800 24px system-ui'; ctx.fillText(gh.boss ? '👑 You beat the Boss!' : `${gh.name} blinked! You win`, W/2, ty);
    if(gh.boss){ ctx.font='600 16px system-ui'; ctx.fillStyle='#e9f0ff'; ctx.fillText('Now: beat your own record', W/2, ty+26); } }
  if(recordFlash > .05){ // NEW RECORD burst (endless round)
    ctx.save(); ctx.globalAlpha = Math.min(1, recordFlash*1.5); ctx.textBaseline='middle';
    const sz = Math.min(W,H)*(0.12 + (1-recordFlash)*0.03);
    ctx.font=`900 ${sz}px system-ui`; ctx.fillStyle='#5ee6a0'; ctx.shadowColor='#5ee6a0'; ctx.shadowBlur=30;
    ctx.fillText('NEW RECORD!', W/2, H*0.2); ctx.restore(); ctx.textBaseline='alphabetic';
  }
  if(state==='stare' && elapsed < 0.8){
    ctx.save(); ctx.globalAlpha = 1 - elapsed/0.8; ctx.font=`900 ${Math.min(W,H)*0.18}px system-ui`; ctx.textBaseline='middle';
    ctx.fillStyle='#ff5a6a'; ctx.shadowColor='#ff5a6a'; ctx.shadowBlur=30; ctx.fillText('STARE!', W/2, H*0.44); ctx.restore(); ctx.textBaseline='alphabetic';
  }
  if(state==='stare'){
    if(!faceSeen || tooDark()){ ctx.fillStyle='#ffd166'; ctx.font='700 17px system-ui'; ctx.fillText(!faceSeen ? "Can't see your face" : '🌙 Too dark. Paused', W/2, ty); }
    ctx.strokeStyle='#ffffff22'; ctx.lineWidth=5; ctx.beginPath(); ctx.arc(W/2,ty+36,16,0,Math.PI*2); ctx.stroke();
    ctx.strokeStyle='#7fd3ff'; ctx.beginPath(); ctx.arc(W/2,ty+36,16,-Math.PI/2,-Math.PI/2+Math.PI*2*prog); ctx.stroke();
  }
}
