let seg = null;
let segR = null;

async function initModel(){
  seg = new SelfieSegmentation({
    locateFile: f=>`https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1/${f}`
  });
  seg.setOptions({modelSelection:0});
  seg.onResults(onResults);

  segR = new SelfieSegmentation({
    locateFile: f=>`https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation@0.1/${f}`
  });
  segR.setOptions({modelSelection:0});
  segR.onResults(onResultsRemote);

  try {
    await seg.initialize();
    await segR.initialize();
    state.modelReady = true;
    document.getElementById('setupStatus').className='status-bar ready';
    document.getElementById('setupDot').classList.remove('spin');
    document.getElementById('setupStatusText').textContent='Ready — fill in your names and create or join a room!';
    document.getElementById('createRoomBtn').disabled = false;
    document.getElementById('joinRoomBtn').disabled = false;
  } catch(e) {
    document.getElementById('setupStatusText').textContent='Model failed — try refreshing.';
  }
}
initModel();

async function getLocalStream(){
  if(state.localStream) return state.localStream;
  const stream = await navigator.mediaDevices.getUserMedia({
    video:{width:{ideal:640},height:{ideal:480},facingMode:'user'}, audio:false
  });
  state.localStream = stream;
  vid.srcObject = stream;
  vid.play();
  await new Promise(r=>vid.addEventListener('loadeddata',r,{once:true}));
  updateCamIndicator();
  return stream;
}

function stopLocalCamera(){
  if(state.localStream){
    state.localStream.getTracks().forEach(t=>t.stop());
    state.localStream = null;
    vid.srcObject = null;
  }
  state.cameraOn = false;
  if(state.call){ state.call.close(); state.call = null; }
  updateCamIndicator();
}

function updateCamIndicator(){
  document.getElementById('camLive').style.display = state.localStream ? 'flex' : 'none';
}

let loopStarted = false;
function activateBoothCamera(){
  state.cameraOn = true;
  document.getElementById('phL').style.display='none';
  updateRemotePlaceholder();
  if(!loopStarted){ loopStarted = true; startLoop(); }
}

function onResults(r){
  const vw=vid.videoWidth||640, vh=vid.videoHeight||480;
  if(comp.width!==vw||comp.height!==vh){
    comp.width=vw; comp.height=vh;
    maskCanvas.width=vw; maskCanvas.height=vh;
    blurCanvas.width=vw; blurCanvas.height=vh;
    tmp.width=vw; tmp.height=vh;
  }
  mCtx.clearRect(0,0,vw,vh);
  mCtx.drawImage(r.segmentationMask,0,0,vw,vh);
  blCtx.clearRect(0,0,vw,vh);
  blCtx.filter='contrast(8) blur(3px)';
  blCtx.drawImage(maskCanvas,-10,-10,vw+20,vh+20);
  blCtx.filter='none';
  compCtx.fillStyle='#fff'; compCtx.fillRect(0,0,vw,vh);
  tCtx.clearRect(0,0,vw,vh);
  tCtx.globalCompositeOperation='source-over';
  tCtx.drawImage(r.image,0,0,vw,vh);
  tCtx.globalCompositeOperation='destination-in';
  tCtx.drawImage(blurCanvas,0,0);
  compCtx.drawImage(tmp,0,0);

  const cleanData = compCtx.getImageData(0,0,vw,vh);
  const cd = cleanData.data;
  for(let i=0;i<cd.length;i+=4){
    if(cd[i+3] < 200){
      cd[i]=255; cd[i+1]=255; cd[i+2]=255; cd[i+3]=255;
    } else {
      cd[i+3]=255;
    }
  }

  const maskData = mCtx.getImageData(0,0,vw,vh).data;
  for(let i=0;i<cd.length;i+=4){
    const conf = maskData[i]/255;
    if(cd[i]<40 && cd[i+1]<40 && cd[i+2]<40 && conf<0.5){
      cd[i]=255; cd[i+1]=255; cd[i+2]=255; cd[i+3]=255;
    }
  }

  compCtx.putImageData(cleanData,0,0);

  renderBooth();
}

function onResultsRemote(r){
  const vw=remoteVid.videoWidth||640, vh=remoteVid.videoHeight||480;
  if(compR.width!==vw||compR.height!==vh){
    compR.width=vw; compR.height=vh;
    maskCanvasR.width=vw; maskCanvasR.height=vh;
    blurCanvasR.width=vw; blurCanvasR.height=vh;
    tmpR.width=vw; tmpR.height=vh;
  }
  mCtxR.clearRect(0,0,vw,vh);
  mCtxR.drawImage(r.segmentationMask,0,0,vw,vh);
  blCtxR.clearRect(0,0,vw,vh);
  blCtxR.filter='contrast(8) blur(3px)';
  blCtxR.drawImage(maskCanvasR,-10,-10,vw+20,vh+20);
  blCtxR.filter='none';
  compCtxR.fillStyle='#fff'; compCtxR.fillRect(0,0,vw,vh);
  tCtxR.clearRect(0,0,vw,vh);
  tCtxR.globalCompositeOperation='source-over';
  tCtxR.drawImage(r.image,0,0,vw,vh);
  tCtxR.globalCompositeOperation='destination-in';
  tCtxR.drawImage(blurCanvasR,0,0);
  compCtxR.drawImage(tmpR,0,0);

  const cleanDataR = compCtxR.getImageData(0,0,vw,vh);
  const cdR = cleanDataR.data;
  for(let i=0;i<cdR.length;i+=4){
    if(cdR[i+3] < 200){
      cdR[i]=255; cdR[i+1]=255; cdR[i+2]=255; cdR[i+3]=255;
    } else {
      cdR[i+3]=255;
    }
  }

  const maskDataR = mCtxR.getImageData(0,0,vw,vh).data;
  for(let i=0;i<cdR.length;i+=4){
    const conf = maskDataR[i]/255;
    if(cdR[i]<40 && cdR[i+1]<40 && cdR[i+2]<40 && conf<0.5){
      cdR[i]=255; cdR[i+1]=255; cdR[i+2]=255; cdR[i+3]=255;
    }
  }

  compCtxR.putImageData(cleanDataR,0,0);

  renderBooth();
}

function syncBooth(){
  const W=bf.clientWidth,H=bf.clientHeight;
  if(boothCanvas.width!==W||boothCanvas.height!==H){boothCanvas.width=W;boothCanvas.height=H;}
}
new ResizeObserver(syncBooth).observe(bf); syncBooth();

function renderBooth(){
  syncBooth();
  const W=boothCanvas.width, H=boothCanvas.height, half=W/2;
  bCtx.fillStyle='#fff'; bCtx.fillRect(0,0,W,H);
  if(comp.width===0) return;

  const rightSrc=(state.remoteConnected && compR.width>0) ? compR
               : (state.demoMode ? comp : null);

  function drawHalf(src, x, w, mirror){
    const scale=Math.max(w/src.width, H/src.height);
    const sw=src.width*scale, sh=src.height*scale;
    const ox=(w-sw)/2, oy=(H-sh)/2;
    bCtx.save();
    bCtx.beginPath(); bCtx.rect(x,0,w,H); bCtx.clip();
    if(mirror){
      bCtx.translate(x+w,0); bCtx.scale(-1,1);
      bCtx.drawImage(src, -(sw+ox-w), oy, sw, sh);
    } else {
      bCtx.drawImage(src, x+ox, oy, sw, sh);
    }
    bCtx.restore();
  }

  drawHalf(comp, 0, half+4, true);
  if(rightSrc) drawHalf(rightSrc, half-4, half+4, false);
}

let lastSend=0, lastSendR=0;
function startLoop(){
  async function tick(ts){
    requestAnimationFrame(tick);
    if(!state.modelReady||!state.cameraOn) return;
    if(ts-lastSend>70&&vid.readyState>=2){
      lastSend=ts;
      try{await seg.send({image:vid});}catch(e){}
    }
    if(state.remoteConnected && ts-lastSendR>70 && remoteVid.readyState>=2){
      lastSendR=ts;
      try{await segR.send({image:remoteVid});}catch(e){}
    }
  }
  requestAnimationFrame(tick);
}

function updateRemotePlaceholder(){
  const ph = document.getElementById('phR');
  const phText = document.getElementById('phRText');
  if(state.remoteConnected){
    ph.style.display='none';
  } else if(state.demoMode){
    phText.textContent='Their camera';
    ph.style.display='none';
  } else if(state.remotePhase==='styling'){
    phText.textContent='Styling their strip ✨';
    ph.style.display='flex';
  } else {
    phText.textContent='Waiting for them to reconnect…';
    ph.style.display='flex';
  }
}
