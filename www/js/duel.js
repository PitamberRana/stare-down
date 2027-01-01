"use strict";
// Stare Down — duel
// Two-phone Duel: room codes over WebSocket, live video over WebRTC.

// ---------- Duel: pairing over WebSocket, video over WebRTC ----------
let ws = null, pc = null, sigChain = Promise.resolve(), meReady = false, peerReady = false;
const wsSend = m => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
function duelStatus(t){ $('duelStatus').textContent = t; }
function openWS(){
  return new Promise((res, rej) => {
    ws = new WebSocket(SERVER ? SERVER.replace(/^http/, 'ws') + '/ws' : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + location.pathname.replace(/[^/]*$/, '') + 'ws');
    ws.onopen = res; ws.onerror = () => rej(new Error('server unreachable'));
    ws.onmessage = e => onMsg(JSON.parse(e.data));
    ws.onclose = () => { if(mode === 'duel' && state !== 'menu'){ backToMenu(); setStatus('Lost connection to the duel.'); } };
  });
}
$('shareCode').onclick = async () => {
  const code = $('code').textContent, url = WEB_URL.replace(/\/$/, '') + '/?duel=' + code;
  const text = `Stare down with me! First to blink loses. Code: ${code}`;
  try { if(navigator.share) await navigator.share({ title:'Stare Down duel', text, url }); else { await navigator.clipboard.writeText(text + ' ' + url); $('shareCode').textContent = 'Link copied ✓'; } } catch {}
};
$('create').onclick = async () => { try { if(!ws) await openWS(); wsSend({t:'create'}); } catch(e){ duelStatus("Couldn't reach the server."); } };
$('join').onclick = async () => {
  const c = $('joinCode').value.trim().toUpperCase(); if(c.length !== 4) return duelStatus('Enter the 4-letter code');
  try { if(!ws) await openWS(); wsSend({t:'join', code:c}); duelStatus('Joining…'); } catch(e){ duelStatus("Couldn't reach the server."); }
};
function startPeer(isHost){
  pc = new RTCPeerConnection({ iceServers:[{ urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302'] }] });
  video.srcObject.getTracks().forEach(tr => pc.addTrack(tr, video.srcObject));
  pc.ontrack = e => { const pv = $('peer'); pv.srcObject = e.streams[0]; pv.play().catch(()=>{}); };
  pc.onicecandidate = e => e.candidate && wsSend({ t:'signal', ice: e.candidate });
  if(isHost) pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => wsSend({ t:'signal', sdp: pc.localDescription }));
}
async function onSignal(m){
  if(!pc) startPeer(false);
  if(m.sdp){
    await pc.setRemoteDescription(m.sdp);
    if(m.sdp.type === 'offer'){ await pc.setLocalDescription(await pc.createAnswer()); wsSend({ t:'signal', sdp: pc.localDescription }); }
  } else if(m.ice){ try { await pc.addIceCandidate(m.ice); } catch {} }
}
function enterDuelRest(){
  hideAll(); state = 'rest'; t0 = performance.now(); meReady = false;
  $('restNext').textContent = 'Both tap ready to start the countdown';
  $('ready').textContent = "I'm ready";
  $('rest').classList.remove('hidden'); showHUD(true);
}
function maybeDuelStart(){ if(meReady && peerReady && state === 'rest'){ meReady = peerReady = false; $('rest').classList.add('hidden'); startRound(); } }
function onMsg(m){
  if(m.t === 'created'){ $('code').textContent = m.code; $('codeBox').classList.remove('hidden'); $('create').classList.add('hidden'); duelStatus('Waiting for your friend to join…'); }
  if(m.t === 'error') duelStatus(m.msg);
  if(m.t === 'joined'){ SFX.joined(); peerReady = false; enterDuelRest(); }
  if(m.t === 'peer-joined'){ SFX.joined(); peerReady = false; startPeer(true); enterDuelRest(); }
  if(m.t === 'signal') sigChain = sigChain.then(() => onSignal(m)).catch(()=>{});
  if(m.t === 'ready'){ peerReady = true; maybeDuelStart(); }
  if(m.t === 'blink' && state === 'stare'){
    state = 'over'; SFX.win(); ambTension(0, true); vibe([30,60,30]);
    showOver('YOU WIN!', true, `They blinked at ${(+m.at).toFixed(1)}s.`, 'Rematch', '🏆');
  }
  if(m.t === 'peer-left'){ backToMenu(); setStatus('Your opponent left the duel.'); }
}
