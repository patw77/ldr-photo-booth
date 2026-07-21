document.getElementById('boothBackBtn').addEventListener('click',()=>{
  state.shots=[]; state.shotCount=0; buildDots();
  stopLocalCamera();
  showScreen('screenSetup');
});

function buildDots(){
  const pg=document.getElementById('shotProgress');
  pg.innerHTML='';
  for(let i=0;i<6;i++){const d=document.createElement('div');d.className='shot-dot';d.id='dot'+i;pg.appendChild(d);}
}
buildDots();

function updateDots(){
  for(let i=0;i<6;i++){
    const d=document.getElementById('dot'+i);
    d.className='shot-dot'+(i<state.shotCount?' done':i===state.shotCount?' active':'');
  }
}

document.getElementById('shootBtn').addEventListener('click', ()=>{
  if(state.isShooting) return;
  if(state.conn && state.conn.open){
    state.conn.send({ type:'START_SHOOT', interval:state.interval });
  }
  state.shots=[]; state.shotCount=0;
  updateDots();
  document.getElementById('shootBtn').disabled=true;
  runShootSequence();
});

async function runShootSequence(){
  document.getElementById('boothBackBtn').disabled = true;
  state.isShooting=true;
  for(let i=0;i<6;i++){
    updateDots();
    await countdown3();
    captureShot();
    if(i<5) await sleep(state.interval*1000);
  }
  state.isShooting=false;
  document.getElementById('shootBtn').disabled=false;
  document.getElementById('boothBackBtn').disabled = false;
  await refineShots();
  setLocalPhase('review');
  buildReviewScreen();
}

function sleep(ms){return new Promise(r=>setTimeout(r,ms));}

function countdown3(){
  return new Promise(resolve=>{
    let t=3;
    const cdo=document.getElementById('cdo'), cdn=document.getElementById('cdn');
    cdn.textContent=t; cdo.classList.add('active');
    const tick=setInterval(()=>{
      t--;
      if(t<=0){clearInterval(tick);cdo.classList.remove('active');resolve();}
      else{cdn.style.animation='none';cdn.offsetHeight;cdn.style.animation='pulse 1s ease-in-out';cdn.textContent=t;}
    },1000);
  });
}

function captureShot(){
  const fl=document.getElementById('flash');
  fl.classList.add('go'); setTimeout(()=>fl.classList.remove('go'),400);

  const W=boothCanvas.width, H=boothCanvas.height;
  saveCanvas.width=W; saveCanvas.height=H;
  sCtx.fillStyle='#fff'; sCtx.fillRect(0,0,W,H);
  sCtx.drawImage(boothCanvas,0,0);

  state.shots.push(saveCanvas.toDataURL('image/jpeg',0.92));
  state.shotCount++;
  updateDots();
}

async function refineShots(only){
  const idxs = (only && only.length) ? only : state.shots.map((_,i)=>i);
  const overlay = document.getElementById('renderingOverlay');
  const countEl = document.getElementById('renderingCount');
  overlay.style.display='flex';

  const messages = [
    'developing your photos…',
    'cleaning up the edges…',
    'brightening the scene…',
    'almost ready…'
  ];

  for(let k=0; k<idxs.length; k++){
    document.getElementById('renderingText').textContent = messages[Math.min(k, messages.length-1)];
    countEl.textContent = `${k+1} of ${idxs.length}`;

    state.shots[idxs[k]] = await refineImage(state.shots[idxs[k]]);
    await sleep(300);
  }

  overlay.style.display='none';
}

function refineImage(dataURL){
  return new Promise(resolve=>{
    const img = new Image();
    img.onload = ()=>{
      const W=img.naturalWidth, H=img.naturalHeight;
      const c=document.createElement('canvas'); c.width=W; c.height=H;
      const ctx=c.getContext('2d');

      ctx.drawImage(img,0,0);
      const imageData=ctx.getImageData(0,0,W,H);
      const d=imageData.data;

      for(let i=0;i<d.length;i+=4){
        const r=d[i],g=d[i+1],b=d[i+2];

        if(r>220 && g>220 && b>220){
          d[i]=255; d[i+1]=255; d[i+2]=255;
          continue;
        }

        d[i]   = Math.min(255, Math.max(0, (r-128)*1.1+128));
        d[i+1] = Math.min(255, Math.max(0, (g-128)*1.1+128));
        d[i+2] = Math.min(255, Math.max(0, (b-128)*1.1+128));
      }

      ctx.putImageData(imageData,0,0);
      resolve(c.toDataURL('image/jpeg',0.95));
    };
    img.src=dataURL;
  });
}

async function runRetakeSequence(indices, returnPhase='review'){
  document.getElementById('boothBackBtn').disabled = true;
  state.isShooting = true;
  document.getElementById('shootBtn').disabled = true;
  for(let i=0; i<indices.length; i++){
    updateDots();
    await countdown3();
    const fl=document.getElementById('flash');
    fl.classList.add('go'); setTimeout(()=>fl.classList.remove('go'),400);
    const W=boothCanvas.width, H=boothCanvas.height;
    saveCanvas.width=W; saveCanvas.height=H;
    sCtx.fillStyle='#fff'; sCtx.fillRect(0,0,W,H);
    sCtx.drawImage(boothCanvas,0,0);
    state.shots[indices[i]] = saveCanvas.toDataURL('image/jpeg',0.92);
    rtrace('captured', {slot:indices[i], bytes:state.shots[indices[i]].length});
    if(i<indices.length-1) await sleep(state.interval*1000);
  }
  state.isShooting = false;
  document.getElementById('shootBtn').disabled = false;
  document.getElementById('boothBackBtn').disabled = false;
  state.retakeIndices = [];
  await refineShots(indices);
  rtrace('refined', indices.map(i=>({slot:i, bytes:state.shots[i].length})));
  if(returnPhase==='styling'){
    // partner-consented retake: back to the strip builder with styling work intact
    rtrace('return path: styling — renderStrip()');
    setLocalPhase('styling');
    stopLocalCamera();
    showScreen('screenStyle');
    renderStrip();
  } else {
    rtrace('return path: review — enterReview()');
    setLocalPhase('review');
    enterReview();
  }
}
