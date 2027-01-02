"use strict";
// Stare Down — monsters
// The 7 monsters: their looks, and how each one is drawn.

// ---------- Monsters ----------
// 6 monsters, then the Boss. Times climb: 8s → 15s → 25s → 40s → 60s → 90s → 2 min.
// Beat the Boss and Solo turns into endless "Beat your record".
const GHOSTS = [
  { name:'Grub',         hue:95,  sat:35, light:34, eyeHue:55,  layout:'cyclops', goal:8,   tricks:0, horns:0, spikes:0,  teeth:8,  fangs:false, mouthW:55, wide:1.05, slit:false, seed:11 },
  { name:'Snarl',        hue:15,  sat:45, light:30, eyeHue:40,  layout:'pair',    goal:15,  tricks:1, horns:1, spikes:0,  teeth:10, fangs:true,  mouthW:75, wide:1.0,  slit:true,  seed:23 },
  { name:'The Widow',    hue:290, sat:30, light:22, eyeHue:330, layout:'spider',  goal:25,  tricks:2, horns:0, spikes:14, teeth:12, fangs:true,  mouthW:60, wide:.95, slit:true,  seed:37 },
  { name:'Cyclops King', hue:0,   sat:40, light:26, eyeHue:20,  layout:'king',    goal:40,  tricks:3, horns:2, spikes:18, teeth:14, fangs:true,  mouthW:85, wide:1.1,  slit:true,  seed:41, tentacles:0 },
  { name:'The Abyss',    hue:230, sat:35, light:18, eyeHue:180, layout:'swarm',   goal:60,  tricks:4, horns:2, spikes:24, teeth:16, fangs:true,  mouthW:90, wide:1.08, slit:true,  seed:59, tentacles:6 },
  { name:'The Warden',   hue:32,  sat:40, light:26, eyeHue:0,   layout:'triad',   goal:90,  tricks:4, horns:3, spikes:20, teeth:18, fangs:true,  mouthW:95, wide:1.12, slit:true,  seed:67, stitches:true },
  { name:'The Void King',hue:268, sat:45, light:15, eyeHue:48,  layout:'crown',   goal:120, tricks:5, horns:2, spikes:28, teeth:20, fangs:true,  mouthW:100,wide:1.1,  slit:true,  seed:83, tentacles:8, crown:true, boss:true },
];
const LEVELS = GHOSTS.length; // 7
const ghostFor = r => r < LEVELS ? GHOSTS[r]
  : { ...GHOSTS[LEVELS-1], name:'Beat your record', goal:Infinity, tricks:5, endless:true, boss:false };
const fmtTime = s => s < 60 ? `${Math.round(s)}s` : `${Math.floor(s/60)} min${s%60 ? ' ' + Math.round(s%60) + 's' : ''}`;


function rng(seed){ return () => { seed = (seed*16807) % 2147483647; return (seed-1)/2147483646; }; }

function eyeLayout(m){
  switch(m.layout){
    case 'cyclops': return [[0,-40,62]];
    case 'pair':    return [[-52,-45,36],[52,-45,36]];
    case 'spider':  return [[-38,-40,30],[38,-40,30],[-86,-78,18],[86,-78,18],[-20,-100,13],[20,-100,13]];
    case 'king':    return [[0,-45,70],[-105,-60,16],[105,-60,16]];
    case 'triad':   return [[-78,-38,30],[0,-58,40],[78,-38,30]];
    case 'crown':   return [[0,-40,60], ...[-150,-118,-90,-62,-30].map((d,i) => { const a = d*Math.PI/180; return [Math.cos(a)*122, Math.sin(a)*108-10, i===2?20:15]; }), [-128,20,13], [128,20,13]];
    case 'swarm':   return [[-50,-40,32],[50,-40,32],[0,-105,24],[-100,-95,17],[100,-95,17],[-130,-20,12],[130,-20,12],[0,-10,14]];
  }
}

function drawEye(t, ex, ey, er, m, prog, lid, i){
  const accent = m.eyeHue;
  // socket shadow
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.beginPath(); ctx.ellipse(ex, ey+er*.08, er*1.18, er*1.08, 0, 0, Math.PI*2); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.ellipse(ex, ey, er, er*.92, 0, 0, Math.PI*2); ctx.clip();
  // sclera
  const sg = ctx.createRadialGradient(ex-er*.25, ey-er*.3, er*.1, ex, ey, er);
  sg.addColorStop(0,'#fffbe6'); sg.addColorStop(.7,'#e8dcb0'); sg.addColorStop(1,'#a8884c');
  ctx.fillStyle = sg; ctx.fillRect(ex-er, ey-er, er*2, er*2);
  // veins (grow with the stare)
  const r = rng(i*97+13);
  ctx.strokeStyle = `rgba(190,20,20,${.35+prog*.5})`; ctx.lineWidth = Math.max(1, er*.035);
  for(let v=0; v<7; v++){
    const a = r()*Math.PI*2; let x = ex+Math.cos(a)*er, y = ey+Math.sin(a)*er;
    ctx.beginPath(); ctx.moveTo(x,y);
    for(let s=0;s<4;s++){ x += (ex-x)*.25 + (r()-.5)*er*.25; y += (ey-y)*.25 + (r()-.5)*er*.25; ctx.lineTo(x,y); }
    ctx.stroke();
  }
  // iris, looking at you with a little twitch
  const lx = Math.sin(t*.9+i)*er*.06 + (Math.sin(t*7+i*3)>0.97 ? er*.12 : 0), ly = Math.cos(t*.7+i)*er*.04;
  const ix = ex+lx, iy = ey+ly, ir = er*.58;
  ctx.shadowColor = `hsl(${accent},100%,55%)`; ctx.shadowBlur = 18+prog*25;
  const ig = ctx.createRadialGradient(ix, iy, ir*.15, ix, iy, ir);
  ig.addColorStop(0,`hsl(${accent},100%,${70+prog*15}%)`); ig.addColorStop(.6,`hsl(${accent},90%,42%)`); ig.addColorStop(1,`hsl(${accent},80%,14%)`);
  ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI*2); ctx.fill();
  ctx.shadowBlur = 0;
  // iris streaks
  ctx.strokeStyle = `hsla(${accent},100%,85%,.35)`; ctx.lineWidth = 1;
  for(let s=0;s<16;s++){ const a = s/16*Math.PI*2; ctx.beginPath(); ctx.moveTo(ix+Math.cos(a)*ir*.3, iy+Math.sin(a)*ir*.3); ctx.lineTo(ix+Math.cos(a)*ir*.9, iy+Math.sin(a)*ir*.9); ctx.stroke(); }
  // slit pupil that narrows as you hold the stare
  ctx.fillStyle = '#000';
  const pw = ir*(m.slit ? (.32 - prog*.2) : (.45 - prog*.15)), ph = ir*(m.slit ? .85 : .45 - prog*.15);
  ctx.beginPath(); ctx.ellipse(ix, iy, Math.max(1.5,pw), ph, 0, 0, Math.PI*2); ctx.fill();
  // wet highlight
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.beginPath(); ctx.ellipse(ex-er*.32, ey-er*.38, er*.16, er*.1, -.5, 0, Math.PI*2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.4)';  ctx.beginPath(); ctx.arc(ex+er*.3, ey+er*.3, er*.06, 0, Math.PI*2); ctx.fill();
  // eyelids: an angry droop, plus a full close when it loses
  const upper = .12 + lid*.9, lower = .06 + lid*.1;
  ctx.fillStyle = `hsl(${m.hue},${m.sat}%,${m.light-6}%)`;
  ctx.beginPath(); ctx.moveTo(ex-er*1.2, ey-er*1.2); ctx.lineTo(ex+er*1.2, ey-er*1.2);
  const tilt = (ex < 0 ? 1 : ex > 0 ? -1 : 0) * er*.25;
  ctx.lineTo(ex+er*1.2, ey-er + upper*er*2 + tilt); ctx.quadraticCurveTo(ex, ey-er + upper*er*2.2, ex-er*1.2, ey-er + upper*er*2 - tilt); ctx.fill();
  ctx.beginPath(); ctx.moveTo(ex-er*1.2, ey+er*1.2); ctx.lineTo(ex+er*1.2, ey+er*1.2);
  ctx.lineTo(ex+er*1.2, ey+er - lower*er*2); ctx.quadraticCurveTo(ex, ey+er - lower*er*2.4, ex-er*1.2, ey+er - lower*er*2); ctx.fill();
  ctx.restore();
  // lid rim
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = er*.08;
  ctx.beginPath(); ctx.ellipse(ex, ey, er, er*.92, 0, 0, Math.PI*2); ctx.stroke();
}

function drawMonster(t, m, prog, lid){
  const r = rng(m.seed);
  const skin = `hsl(${m.hue},${m.sat}%,${m.light}%)`;
  const breathe = Math.sin(t*1.6)*5;

  // back tentacles
  if(m.tentacles){
    for(let k=0;k<m.tentacles;k++){
      const a = Math.PI*(.15 + .7*k/(m.tentacles-1)) ; const side = Math.cos(a);
      ctx.strokeStyle = `hsl(${m.hue},${m.sat+10}%,${m.light+8}%)`; ctx.lineCap='round';
      for(let w=3; w>=0; w--){
        ctx.lineWidth = 8 + w*7;
        ctx.beginPath(); ctx.moveTo(side*100, 60);
        const sx = Math.sin(t*2+k)*40;
        ctx.bezierCurveTo(side*200+sx, 120+Math.sin(a)*80, side*240-sx, 220, side*(180+k*15)+sx, 280+Math.sin(t*1.5+k)*20);
        ctx.stroke();
      }
    }
  }

  // horns
  if(m.horns){
    for(const side of [-1,1]){
      for(let h=0; h<m.horns; h++){
        const bx = side*(70+h*35), by = -125+h*20, len = 110 - h*30;
        const hg = ctx.createLinearGradient(bx, by, bx+side*len*.7, by-len);
        hg.addColorStop(0,'#3a2c22'); hg.addColorStop(.6,'#b8a58a'); hg.addColorStop(1,'#f2e8d4');
        ctx.fillStyle = hg;
        ctx.beginPath(); ctx.moveTo(bx-side*22, by+10);
        ctx.quadraticCurveTo(bx+side*len*.9, by-len*.2, bx+side*len*.55, by-len);
        ctx.quadraticCurveTo(bx+side*len*.4, by-len*.35, bx+side*22, by+14); ctx.fill();
        ctx.strokeStyle='rgba(0,0,0,.25)'; ctx.lineWidth=2;
        for(let g=1; g<5; g++){ const f=g/5; ctx.beginPath(); ctx.moveTo(bx+side*(len*.55*f)-10, by-len*f*.8+6); ctx.lineTo(bx+side*(len*.55*f)+10, by-len*f*.8); ctx.stroke(); }
      }
    }
  }

  // head: lumpy, with spikes on scarier monsters
  ctx.shadowColor = `hsla(${m.eyeHue},100%,50%,${.3+prog*.4})`; ctx.shadowBlur = 50;
  const head = new Path2D(); const pts = 48;
  for(let i=0;i<=pts;i++){
    const a = i/pts*Math.PI*2;
    let rad = 160 + breathe + Math.sin(a*3+m.seed)*10 + Math.sin(a*7+t*1.2)*3;
    if(m.spikes && i%4===0 && Math.sin(a) < .3) rad += m.spikes;
    const x = Math.cos(a)*rad*m.wide, y = Math.sin(a)*rad*(Math.sin(a)>0 ? 1.05 : 1);
    i ? head.lineTo(x,y) : head.moveTo(x,y);
  }
  head.closePath();
  const hg = ctx.createRadialGradient(-40,-70,20, 0,0,200);
  hg.addColorStop(0,`hsl(${m.hue},${m.sat}%,${m.light+14}%)`); hg.addColorStop(.6,skin); hg.addColorStop(1,`hsl(${m.hue},${m.sat}%,${m.light-14}%)`);
  ctx.fillStyle = hg; ctx.fill(head); ctx.shadowBlur = 0;

  ctx.save(); ctx.clip(head);
  // skin spots and warts
  for(let i=0;i<26;i++){
    const x = (r()-.5)*320*m.wide, y = (r()-.5)*320, s = 4+r()*14;
    ctx.fillStyle = `hsla(${m.hue},${m.sat}%,${m.light-12}%,.6)`;
    ctx.beginPath(); ctx.ellipse(x,y,s,s*.8,r()*3,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = `hsla(${m.hue},${m.sat}%,${m.light+10}%,.35)`;
    ctx.beginPath(); ctx.arc(x-s*.25,y-s*.25,s*.3,0,Math.PI*2); ctx.fill();
  }
  // brow ridge shadow
  const bg = ctx.createLinearGradient(0,-150,0,-20);
  bg.addColorStop(0,'rgba(0,0,0,0)'); bg.addColorStop(.6,'rgba(0,0,0,.35)'); bg.addColorStop(1,'rgba(0,0,0,0)');
  ctx.fillStyle = bg; ctx.fillRect(-250,-150,500,130);
  // stitched scars (The Warden)
  if(m.stitches){
    ctx.strokeStyle = 'rgba(20,8,4,.75)'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    for(const [x1,y1,x2,y2] of [[-150,-90,-40,20],[60,-140,150,-40],[-60,110,90,120]]){
      ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
      const n = 7, dx = (x2-x1)/n, dy = (y2-y1)/n, nx = -dy*.35, ny = dx*.35;
      ctx.lineWidth = 3;
      for(let k=1;k<n;k++){ const cx = x1+dx*k, cy = y1+dy*k; ctx.beginPath(); ctx.moveTo(cx-nx, cy-ny); ctx.lineTo(cx+nx, cy+ny); ctx.stroke(); }
      ctx.lineWidth = 4;
    }
  }
  // cheek rim light
  ctx.strokeStyle = `hsla(${m.eyeHue},100%,70%,.25)`; ctx.lineWidth = 10; ctx.stroke(head);
  ctx.restore();

  // golden crown (the Boss)
  if(m.crown){
    const cg = ctx.createLinearGradient(0,-260,0,-150);
    cg.addColorStop(0,'#fff2b0'); cg.addColorStop(.5,'#f0b429'); cg.addColorStop(1,'#8a5a00');
    ctx.fillStyle = cg; ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 30 + Math.sin(t*3)*10;
    ctx.beginPath(); ctx.moveTo(-105,-150);
    [[-105,-235],[-62,-185],[-30,-255],[0,-195],[30,-255],[62,-185],[105,-235],[105,-150]].forEach(([x,y]) => ctx.lineTo(x,y));
    ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#8a5a00'; ctx.fillRect(-108,-165,216,18);
    [[-62,-156,'#ff4d6d'],[0,-156,'#7fd3ff'],[62,-156,'#5ee6a0']].forEach(([x,y,c]) => { ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(x,y,7,0,Math.PI*2); ctx.fill(); });
    ctx.shadowBlur = 0;
  }

  // eyes
  eyeLayout(m).forEach(([ex,ey,er], i) => drawEye(t, ex, ey, er*(1+prog*.12+lunge*.1), m, prog, lid, i));

  // nostrils
  ctx.fillStyle = 'rgba(0,0,0,.7)';
  for(const s of [-1,1]){ ctx.beginPath(); ctx.ellipse(s*14, 20, 5, 9, s*.4, 0, Math.PI*2); ctx.fill(); }

  // mouth with teeth
  const open = 16 + lunge*60 + prog*14 + Math.sin(t*2)*3;
  const mw = m.mouthW;
  ctx.fillStyle = '#1a0306';
  ctx.beginPath(); ctx.moveTo(-mw, 62);
  ctx.quadraticCurveTo(0, 48, mw, 62);
  ctx.quadraticCurveTo(mw*.6, 62+open*1.6, 0, 66+open*1.8);
  ctx.quadraticCurveTo(-mw*.6, 62+open*1.6, -mw, 62); ctx.fill();
  // gums / tongue
  ctx.fillStyle = '#7a1424'; ctx.beginPath(); ctx.ellipse(0, 62+open*1.4, mw*.35, open*.35, 0, 0, Math.PI*2); ctx.fill();
  // teeth
  const tc = m.teeth;
  for(let i=0;i<tc;i++){
    const f = (i+.5)/tc, x = -mw + f*mw*2, yTop = 62 - Math.sin(f*Math.PI)*12;
    const big = m.fangs && (i===1 || i===tc-2);
    const len = (big ? 34 : 14) + r()*6;
    const tg = ctx.createLinearGradient(x, yTop, x, yTop+len);
    tg.addColorStop(0,'#fff8e0'); tg.addColorStop(1,'#c9b27a');
    ctx.fillStyle = tg;
    ctx.beginPath(); ctx.moveTo(x-mw/tc*.9, yTop); ctx.lineTo(x+mw/tc*.9, yTop); ctx.lineTo(x, yTop+len); ctx.fill();
    // bottom teeth
    if(i%2===0){ const yb = 66+open*1.6 - Math.sin(f*Math.PI)*8; ctx.beginPath(); ctx.moveTo(x-mw/tc*.8, yb); ctx.lineTo(x+mw/tc*.8, yb); ctx.lineTo(x, yb-12-r()*5); ctx.fill(); }
  }
  // drool
  ctx.strokeStyle = 'rgba(200,240,220,.55)'; ctx.lineWidth = 3;
  const dx = mw*.45, drop = 30 + ((t*20)%50);
  ctx.beginPath(); ctx.moveTo(dx, 66+open); ctx.quadraticCurveTo(dx+4, 66+open+drop*.5, dx, 66+open+drop); ctx.stroke();
  ctx.fillStyle = 'rgba(200,240,220,.6)'; ctx.beginPath(); ctx.arc(dx, 66+open+drop, 4, 0, Math.PI*2); ctx.fill();
}
