"use strict";
// Stare Down — daily
// Daily Challenge scoreboard.

// ---------- Daily leaderboard ----------
let lastDaily = 0;
function renderBoard(top, me){
  const lb = $('lb'); lb.innerHTML = '';
  if(!top.length){ lb.innerHTML = '<li>No stares yet today. Be the first!</li>'; return; }
  top.forEach((e,i) => {
    const li = document.createElement('li'); if(e.name === me) li.className = 'me';
    const a = document.createElement('span'); a.textContent = `${i+1}. ${e.name}`;
    const b = document.createElement('span'); b.textContent = e.seconds.toFixed(1) + 's';
    li.append(a,b); lb.append(li);
  });
}
$('submit').onclick = async () => {
  const name = $('pname').value.trim(); if(!name){ $('pname').focus(); return; }
  localStorage.setItem('staredown-name', name);
  const best = +localStorage.getItem('staredown-daily-'+daily.date) || lastDaily;
  $('submit').disabled = true; $('submit').textContent = 'Posting…';
  try {
    const r = await (await fetch(API('score'), { method:'POST', headers:{ 'Content-Type':'application/json', ...HDRS }, body: JSON.stringify({ name, seconds: best }) })).json();
    if(r.error) throw 0;
    daily.top = r.top; renderBoard(r.top, name);
    $('submit').textContent = `#${r.rank} of ${r.total}`;
  } catch { $('submit').disabled = false; $('submit').textContent = 'Failed, tap to retry'; }
};
