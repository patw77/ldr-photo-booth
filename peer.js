const PEER_CONFIG = {
  host: 'ldr-photo-booth-production.up.railway.app',
  port: 443,
  path: '/together',
  secure: true,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ]
  }
};

function readNames(){
  state.nameL = document.getElementById('setupNameL').value || 'You';
  state.nameR = document.getElementById('setupNameR').value || 'Them';
}

function proceedToBooth(){
  if(document.getElementById('screenBooth').classList.contains('active')) return;
  document.getElementById('lblL').textContent = state.nameL;
  document.getElementById('lblR').textContent = state.nameR;
  document.getElementById('styleNameL').value = state.nameL;
  document.getElementById('styleNameR').value = state.nameR;
  if(state.conn && state.conn.open){
    state.conn.send({ type:'NAMES', nameL: state.nameL, nameR: state.nameR });
  }
  setLocalPhase('shoot');
  showScreen('screenBooth');
  activateBoothCamera();
}

const ROOM_TIMEOUT_MS = 30000;
let roomTimeoutId = null;

function genRoomCode(){
  const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code='';
  for(let i=0;i<6;i++) code+=chars[Math.floor(Math.random()*chars.length)];
  return code;
}

function showRoomStatus(text){
  const bar=document.getElementById('roomStatus');
  bar.style.display='flex';
  bar.className='status-bar';
  document.getElementById('roomDot').classList.add('spin');
  document.getElementById('roomStatusText').textContent=text;
}

function showRoomReady(text){
  const bar=document.getElementById('roomStatus');
  bar.style.display='flex';
  bar.className='status-bar ready';
  document.getElementById('roomDot').classList.remove('spin');
  document.getElementById('roomStatusText').textContent=text;
}

function resetRoomUI(){
  document.getElementById('roomChoice').style.display='flex';
  document.getElementById('joinRoomForm').style.display='none';
  document.getElementById('roomStatus').style.display='none';
  document.getElementById('roomCodeDisplay').style.display='none';
}

function clearRoomTimeout(){
  if(roomTimeoutId){ clearTimeout(roomTimeoutId); roomTimeoutId=null; }
}

function wirePeerCommonEvents(){
  state.peer.on('error', err=>{
    console.error('Peer error:', err);
    if(!state.remoteConnected) showRoomStatus('Connection error ('+err.type+') — check the code and try again.');
  });
}

function wireCall(call){
  state.call = call;
  state.remotePeerId = call.peer;
  call.on('stream', stream=>{
    clearRoomTimeout();
    clearTimeout(state.reconnectTimer);
    state.peerConnectedBeforeTimeout = true;
    state.remoteStream = stream;
    remoteVid.srcObject = stream;
    remoteVid.play();
    state.remoteConnected = true;
    state.demoMode = false;
    updateRemotePlaceholder();

    const pill = document.getElementById('peerStatusPill');
    pill.style.display = 'block';
    pill.style.background = '#edf5ef';
    pill.style.color = '#5a8f6a';
    pill.textContent = `Connected with ${state.nameR || 'them'} ✓`;

    if(!state.isHost){
      const btn = document.getElementById('shootBtn');
      btn.disabled = true;
      btn.textContent = 'Waiting for them to start…';
    }

    stream.getVideoTracks()[0].addEventListener('ended', onRemoteDisconnected);

    if(state.retake.status==='arming' || state.retake.status==='running'){
      if(state.retake.goPending){
        state.retake.goPending = false;
        beginRetakeRun();
      } else {
        tryStartRetake();
      }
    } else if(!document.getElementById('screenBooth').classList.contains('active')){
      showRoomReady('Connected! Entering the booth…');
      setTimeout(proceedToBooth, 500);
    }
  });
  call.on('close', onRemoteDisconnected);
}

function wireDataConnection(conn){
  state.conn = conn;
  conn.on('data', msg=>{
    if(!msg || !msg.type) return;
    if(msg.type==='START_SHOOT'){
      if(state.localPhase!=='shoot' || state.isShooting){
        conn.send({ type:'SHOOT_REFUSED' });
        return;
      }
      state.interval = msg.interval || 3;
      state.shots=[]; state.shotCount=0;
      updateDots();
      document.getElementById('shootBtn').disabled=true;
      runShootSequence();
    }
    if(msg.type==='SHOOT_REFUSED'){
      document.getElementById('shootBtn').disabled = false;
      showToast("Your partner isn't in the booth — ask them to come back first.");
    }
    if(msg.type==='PHASE')          handlePhaseMessage(msg.phase);
    if(msg.type==='RETAKE_REQUEST') handleRetakeRequest(msg);
    if(msg.type==='RETAKE_ACCEPT')  handleRetakeAccept(msg);
    if(msg.type==='RETAKE_DECLINE') handleRetakeDecline(msg);
    if(msg.type==='RETAKE_CANCEL')  handleRetakeCancel(msg);
    if(msg.type==='RETAKE_READY')   handleRetakeReady(msg);
    if(msg.type==='RETAKE_GO')      handleRetakeGo(msg);
    if(msg.type==='NAMES'){
      state.nameL = msg.nameR;
      state.nameR = msg.nameL;
      document.getElementById('lblL').textContent = state.nameL;
      document.getElementById('lblR').textContent = state.nameR;
      document.getElementById('styleNameL').value = state.nameL;
      document.getElementById('styleNameR').value = state.nameR;
      document.getElementById('setupNameL').value = state.nameL;
      document.getElementById('setupNameR').value = state.nameR;
    }
  });
  conn.on('close', ()=>{
    state.conn=null;
    if(state.retake.status!=='idle') cancelRetakeFlow('disconnect');
  });
}

function onRemoteDisconnected(){
  state.remoteConnected = false;
  state.remoteStream = null;
  state.call = null;
  remoteVid.srcObject = null;
  compR.width = 0; compR.height = 0;
  updateRemotePlaceholder();
  renderBooth();

  const pill = document.getElementById('peerStatusPill');
  if(state.remotePhase==='styling'){
    pill.style.display = 'block';
    pill.style.background = '#f0f4ff';
    pill.style.color = '#6a7ba8';
    pill.textContent = `${state.nameR||'They'} is styling their strip ✨`;
    return;
  }
  if(state.localPhase==='styling') return; // we closed the call ourselves

  pill.style.display = 'block';
  pill.style.background = '#fdf2ee';
  pill.style.color = '#c9816a';
  pill.textContent = 'Connection lost — waiting to reconnect…';

  clearTimeout(state.reconnectTimer);
  state.reconnectTimer = setTimeout(()=>{
    if(!state.remoteConnected){
      pill.textContent = 'They disconnected.';
    }
  }, 10000);
}

document.getElementById('createRoomBtn').addEventListener('click', async ()=>{
  readNames();
  document.getElementById('roomChoice').style.display='none';
  try { await getLocalStream(); } catch(e){ alert('Camera access denied — please allow and reload.'); resetRoomUI(); return; }

  state.isHost = true;
  state.roomCode = genRoomCode();
  document.getElementById('roomCodeDisplay').textContent = state.roomCode;
  document.getElementById('roomCodeDisplay').style.display='block';
  showRoomStatus('Share this code — waiting for them to join…');

  state.peer = new Peer(`together-${state.roomCode}`, PEER_CONFIG);
  wirePeerCommonEvents();

  state.peer.on('connection', conn=>{
    wireDataConnection(conn);
    conn.on('open', clearRoomTimeout);
  });

  state.peer.on('call', call=>{
    clearRoomTimeout();
    call.answer(state.localStream);
    wireCall(call);
  });

  roomTimeoutId = setTimeout(()=>{
    if(state.remoteConnected || state.peerConnectedBeforeTimeout) return;
    state.demoMode = true;
    showRoomReady('No one joined — starting in demo mode');
    setTimeout(()=>{
      if(state.remoteConnected || state.peerConnectedBeforeTimeout) return;
      proceedToBooth();
    }, 800);
  }, ROOM_TIMEOUT_MS);
});

document.getElementById('joinRoomBtn').addEventListener('click', ()=>{
  document.getElementById('roomChoice').style.display='none';
  document.getElementById('joinRoomForm').style.display='flex';
});

document.getElementById('joinCancelBtn').addEventListener('click', resetRoomUI);

document.getElementById('joinConnectBtn').addEventListener('click', async ()=>{
  const code = document.getElementById('joinCodeInput').value.trim().toUpperCase();
  if(!code) return;
  readNames();
  document.getElementById('joinRoomForm').style.display='none';
  try { await getLocalStream(); } catch(e){ alert('Camera access denied — please allow and reload.'); resetRoomUI(); return; }

  state.isHost = false;
  showRoomStatus('Connecting to room '+code+'…');

  state.peer = new Peer(PEER_CONFIG);
  wirePeerCommonEvents();

  state.peer.on('open', ()=>{
    const conn = state.peer.connect(`together-${code}`);
    wireDataConnection(conn);
    conn.on('open', ()=>{
      const call = state.peer.call(`together-${code}`, state.localStream);
      wireCall(call);
    });
    conn.on('error', ()=>{ showRoomStatus('Could not reach that room code.'); });
  });
});
