// Phase sync + consent-gated retake protocol.
// Invariant: a stream is only rendered to the partner during shoot/review,
// and a retake countdown never starts until both peers have confirmed phase
// via the READY/GO handshake below.

const RETAKE_TIMEOUT_MS = 90000;

function setLocalPhase(phase){
  if(state.localPhase===phase) return;
  state.localPhase = phase;
  if(state.conn && state.conn.open) state.conn.send({ type:'PHASE', phase });
}

function handlePhaseMessage(phase){
  state.remotePhase = phase;
  const pill = document.getElementById('peerStatusPill');
  if(phase==='styling'){
    clearTimeout(state.reconnectTimer);
    pill.style.display = 'block';
    pill.style.background = '#f0f4ff';
    pill.style.color = '#6a7ba8';
    pill.textContent = `${state.nameR||'They'} is styling their strip ✨`;
  } else if(state.remoteConnected){
    pill.style.display = 'block';
    pill.style.background = '#edf5ef';
    pill.style.color = '#5a8f6a';
    pill.textContent = `Connected with ${state.nameR||'them'} ✓`;
  }
  updateRemotePlaceholder();
}

function retakeSend(msg){
  if(state.conn && state.conn.open) state.conn.send(msg);
}

function retakePhotoLabel(indices){
  const nums = indices.map(i=>i+1).sort((a,b)=>a-b);
  if(nums.length===1) return 'photo '+nums[0];
  return 'photos '+nums.slice(0,-1).join(', ')+' and '+nums[nums.length-1];
}

function resetForReshoot(){
  state.shots=[]; state.shotCount=0; state.selected=[]; state.retakeIndices=[];
  buildDots(); updateDots();
}

async function startRetakeFlow(mode, indices=[]){
  if(state.retake.status!=='idle' || state.isShooting) return;

  // no partner channel (demo mode / after disconnect) — run locally
  if(!(state.conn && state.conn.open)){
    try { await getLocalStream(); }
    catch(e){ showToast('Camera unavailable — please allow access and try again.'); return; }
    if(mode==='selected'){
      activateBoothCamera();
      showScreen('screenBooth');
      runRetakeSequence(indices, 'review');
    } else {
      resetForReshoot();
      setLocalPhase('shoot');
      activateBoothCamera();
      showScreen('screenBooth');
      document.getElementById('shootBtn').disabled = false;
    }
    return;
  }

  const id = ++state.retake.id;
  state.retake = { ...state.retake,
    status:'requesting', activeId:id, role:'requester', mode,
    indices:indices.slice(), returnPhase:state.localPhase,
    localReady:false, remoteReady:false, goPending:false, timeoutId:null };
  retakeSend({ type:'RETAKE_REQUEST', id, mode, indices });
  showRetakeWait(mode);
  state.retake.timeoutId = setTimeout(()=>cancelRetakeFlow('timeout'), RETAKE_TIMEOUT_MS);
}

function handleRetakeRequest(msg){
  if(state.retake.status!=='idle' || state.isShooting
     || (state.localPhase!=='review' && state.localPhase!=='styling')){
    retakeSend({ type:'RETAKE_DECLINE', id:msg.id, reason:'busy' });
    return;
  }
  state.retake = { ...state.retake,
    status:'prompted', activeId:msg.id, role:'responder', mode:msg.mode,
    indices:(msg.indices||[]).slice(), returnPhase:state.localPhase,
    localReady:false, remoteReady:false, goPending:false, timeoutId:null };
  if(state.localPhase==='review'){
    acceptRetake(); // both still reviewing — no consent prompt needed
  } else {
    showRetakeAsk(msg.mode, state.retake.indices);
  }
}

async function acceptRetake(){
  const r = state.retake;
  if(r.status!=='prompted') return;
  r.status = 'arming';
  hideRetakeAsk();
  retakeSend({ type:'RETAKE_ACCEPT', id:r.activeId });
  await armLocalSide();
}

async function handleRetakeAccept(msg){
  const r = state.retake;
  if(r.status!=='requesting' || msg.id!==r.activeId) return;
  r.status = 'arming';
  setRetakeWaitText('They said yes — getting cameras ready…');
  await armLocalSide();
}

async function armLocalSide(){
  const r = state.retake;
  const id = r.activeId;
  setLocalPhase(r.mode==='selected' ? 'review' : 'shoot');
  try { await getLocalStream(); }
  catch(e){
    if(state.retake.activeId!==id) return;
    if(r.role==='requester'){
      cancelRetakeFlow('camera');
    } else {
      retakeSend({ type:'RETAKE_DECLINE', id, reason:'camera' });
      restoreAfterRetakeAbort();
    }
    return;
  }
  if(state.retake.activeId!==id || state.retake.status!=='arming') return; // cancelled meanwhile
  activateBoothCamera();
  showScreen('screenBooth');
  r.localReady = true;
  retakeSend({ type:'RETAKE_READY', id });
  tryEstablishRetakeMedia();
  tryStartRetake();
}

function tryEstablishRetakeMedia(){
  const r = state.retake;
  if(r.status!=='arming' || !r.localReady || !r.remoteReady) return;
  if(state.remoteConnected && state.call) return;
  // the guest always re-places the call; the host answers via peer.on('call')
  if(!state.isHost && state.peer && state.remotePeerId && state.localStream){
    wireCall(state.peer.call(state.remotePeerId, state.localStream));
  }
}

function tryStartRetake(){
  const r = state.retake;
  if(r.status!=='arming' || !r.localReady || !r.remoteReady) return;
  if(!state.remoteConnected) return;
  if(r.role!=='requester') return;
  rtrace('GO sent', {id:r.activeId, indices:r.indices.slice()});
  retakeSend({ type:'RETAKE_GO', id:r.activeId });
  beginRetakeRun();
}

function handleRetakeReady(msg){
  const r = state.retake;
  if(msg.id!==r.activeId || r.status!=='arming') return;
  r.remoteReady = true;
  tryEstablishRetakeMedia();
  tryStartRetake();
}

function handleRetakeGo(msg){
  const r = state.retake;
  rtrace('GO received', {msgId:msg.id, activeId:r.activeId, status:r.status,
    storedIndices:r.indices.slice(), remoteConnected:state.remoteConnected});
  if(msg.id!==r.activeId || r.status!=='arming') return;
  if(!state.remoteConnected){ r.goPending = true; rtrace('GO deferred — waiting for stream'); return; } // start once the stream arrives
  beginRetakeRun();
}

function beginRetakeRun(){
  const r = state.retake;
  rtrace('beginRetakeRun', {role:r.role, mode:r.mode,
    indices:r.indices.slice(), returnPhase:r.returnPhase});
  clearTimeout(r.timeoutId); r.timeoutId = null;
  r.status = 'running';
  hideRetakeWait(); hideRetakeAsk();
  if(r.mode==='selected'){
    runRetakeSequence(r.indices.slice(), r.returnPhase).then(()=>{
      r.status='idle'; r.activeId=null; r.localReady=r.remoteReady=false;
    });
  } else {
    // full reshoot: both land in the booth, host starts manually as usual
    resetForReshoot();
    const btn = document.getElementById('shootBtn');
    if(state.isHost){ btn.disabled=false; btn.textContent='Start shooting'; }
    else { btn.disabled=true; btn.textContent='Waiting for them to start…'; }
    r.status='idle'; r.activeId=null; r.localReady=r.remoteReady=false;
  }
}

function restoreAfterRetakeAbort(){
  const r = state.retake;
  const back = r.returnPhase || 'review';
  clearTimeout(r.timeoutId); r.timeoutId = null;
  r.status='idle'; r.activeId=null; r.localReady=r.remoteReady=false; r.goPending=false;
  setLocalPhase(back);
  if(back==='styling'){
    stopLocalCamera();
    showScreen('screenStyle');
  } else if(back==='review'){
    enterReview();
  } else {
    showScreen('screenBooth');
  }
}

function cancelRetakeFlow(reason){
  const r = state.retake;
  if(r.status==='idle' || r.status==='running') return;
  clearTimeout(r.timeoutId); r.timeoutId = null;
  const wasArming = r.status==='arming';
  const id = r.activeId;
  hideRetakeWait(); hideRetakeAsk();
  if(r.role==='requester' && reason!=='disconnect'){
    retakeSend({ type:'RETAKE_CANCEL', id });
  }
  if(wasArming){ restoreAfterRetakeAbort(); }
  else { r.status='idle'; r.activeId=null; r.localReady=r.remoteReady=false; }
  if(reason==='disconnect'){
    stopLocalCamera();
    showToast('Connection lost — retake request cancelled.');
  }
  if(reason==='timeout') showToast('No answer — continuing with the photos you have.');
  if(reason==='camera')  showToast("Your camera couldn't restart — retake cancelled.");
}

function handleRetakeDecline(msg){
  const r = state.retake;
  if(msg.id!==r.activeId) return;
  clearTimeout(r.timeoutId); r.timeoutId = null;
  hideRetakeWait();
  if(r.status==='arming'){ restoreAfterRetakeAbort(); }
  else { r.status='idle'; r.activeId=null; }
  showToast(
    msg.reason==='declined' ? 'Your partner declined — continuing with the photos you have.'
    : msg.reason==='camera' ? "Your partner's camera couldn't restart — continuing with the photos you have."
    : "Your partner can't retake right now."
  );
}

function handleRetakeCancel(msg){
  const r = state.retake;
  if(msg.id!==r.activeId) return;
  hideRetakeAsk();
  if(r.status==='arming'){ restoreAfterRetakeAbort(); }
  else { r.status='idle'; r.activeId=null; }
  showToast('Your partner cancelled the retake request.');
}

function declineRetake(){
  const r = state.retake;
  if(r.status!=='prompted') return;
  hideRetakeAsk();
  retakeSend({ type:'RETAKE_DECLINE', id:r.activeId, reason:'declined' });
  r.status='idle'; r.activeId=null;
}

function showRetakeWait(mode){
  document.getElementById('retakeWaitMsg').textContent =
    mode==='all'
      ? 'Asking your partner if they want to reshoot all the photos…'
      : 'Asking your partner if they want to retake…';
  document.getElementById('retakeWaitModal').style.display='flex';
}
function setRetakeWaitText(t){ document.getElementById('retakeWaitMsg').textContent = t; }
function hideRetakeWait(){ document.getElementById('retakeWaitModal').style.display='none'; }

function showRetakeAsk(mode, indices){
  const name = state.nameR || 'Your partner';
  document.getElementById('retakeAskMsg').textContent =
    mode==='all'
      ? `${name} wants to reshoot all the photos. Your strip will be discarded, your camera will turn back on, and you'll return to the booth.`
      : `${name} wants to retake ${retakePhotoLabel(indices)}. Your camera will turn back on and you'll return to the booth.`;
  document.getElementById('retakeAskModal').style.display='flex';
}
function hideRetakeAsk(){ document.getElementById('retakeAskModal').style.display='none'; }

document.getElementById('retakeWaitCancel').addEventListener('click', ()=>cancelRetakeFlow('cancel'));
document.getElementById('retakeAskAccept').addEventListener('click', acceptRetake);
document.getElementById('retakeAskDecline').addEventListener('click', declineRetake);
