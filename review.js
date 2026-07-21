const LAYOUTS=[3,4,6];
function buildReviewScreen(){
  state.selected=[];
  state.retakeIndices = [];
  buildLayoutOpts();
  enterReview();
}

// single entry point for the review screen — always rebuilds thumbs from
// state.shots so no caller can land on stale thumbnails
function enterReview(){
  buildThumbs();
  updateThumbUI();
  updateRetakeUI();
  updateReviewNext();
  showScreen('screenReview');
}

function buildLayoutOpts(){
  const wrap=document.getElementById('layoutOpts');
  wrap.innerHTML='';

  const STRIP_H = 160;
  const PAD = 5;
  const GAP = 3;
  const FOOTER_H = 16;

  LAYOUTS.forEach(n=>{
    const opt=document.createElement('div'); opt.className='layout-opt';
    const strip=document.createElement('div');
    strip.className='layout-strip'+(n===state.layout?' active':'');
    strip.id='layout'+n;

    const STRIP_W = n===6 ? 100 : 72;
    const COLS = n===6 ? 2 : 1;
    const ROWS = n===6 ? 3 : n;
    const slotW = COLS===2 ? Math.floor((STRIP_W - PAD*2 - GAP)/2) : STRIP_W - PAD*2;
    const totalGap = (ROWS-1)*GAP;
    const slotH = Math.floor((STRIP_H - PAD*2 - FOOTER_H - totalGap) / ROWS);

    strip.style.cssText=`
      width:${STRIP_W}px;
      height:${STRIP_H}px;
      padding:${PAD}px;
      display:flex;
      flex-direction:column;
      gap:${GAP}px;
      background:#fff;
      border:1.5px solid var(--warm);
      border-radius:4px;
      cursor:pointer;
      box-sizing:border-box;
    `;
    if(n===state.layout) strip.style.outline='2px solid var(--rose)';

    if(n===6){
      const grid=document.createElement('div');
      grid.style.cssText=`display:grid;grid-template-columns:1fr 1fr;gap:${GAP}px;flex:1;`;
      for(let i=0;i<6;i++){
        const s=document.createElement('div');
        s.style.cssText=`background:#e4e0da;border-radius:2px;height:${slotH}px;`;
        grid.appendChild(s);
      }
      strip.appendChild(grid);
    } else {
      for(let i=0;i<n;i++){
        const s=document.createElement('div');
        s.style.cssText=`background:#e4e0da;border-radius:2px;height:${slotH}px;`;
        strip.appendChild(s);
      }
    }

    const footer=document.createElement('div');
    footer.style.cssText='display:flex;justify-content:space-between;margin-top:auto;padding-top:3px;';
    footer.innerHTML=`<span style="font-size:6px;color:#bbb;">${state.nameL} × ${state.nameR}</span><span style="font-size:6px;color:#bbb;">2025</span>`;
    strip.appendChild(footer);

    strip.addEventListener('click',()=>{
      state.layout=n; state.selected=[];
      buildLayoutOpts(); buildThumbs(); updateReviewNext();
    });

    const lbl=document.createElement('span'); lbl.textContent=n+' photos';
    opt.appendChild(strip); opt.appendChild(lbl);
    wrap.appendChild(opt);
  });
}

function buildThumbs(){
  rtrace('buildThumbs rebuilding from state.shots', state.shots.map(s=>s.length));
  const wrap=document.getElementById('thumbsGrid'); wrap.innerHTML='';
  state.shots.forEach((url,i)=>{
    const t=document.createElement('div'); t.className='thumb'; t.dataset.i=i;
    const img=document.createElement('img'); img.src=url;
    const badge=document.createElement('div'); badge.className='badge'; badge.style.display='none';
    const rm=document.createElement('button'); rm.className='remove'; rm.innerHTML='✕';
    rm.addEventListener('click',e=>{ e.stopPropagation(); deselect(i); });
    t.addEventListener('click',()=>toggleSelect(i));

    const retakeMark = document.createElement('button');
    retakeMark.className = 'retake-mark';
    retakeMark.innerHTML = '↺';
    retakeMark.title = 'Mark for retake';
    retakeMark.addEventListener('click', e=>{
      e.stopPropagation();
      const idx = state.retakeIndices.indexOf(i);
      if(idx>-1) state.retakeIndices.splice(idx,1);
      else state.retakeIndices.push(i);
      updateRetakeUI();
    });
    t.appendChild(retakeMark);

    t.appendChild(img); t.appendChild(badge); t.appendChild(rm);
    wrap.appendChild(t);
  });
}

function updateRetakeUI(){
  document.querySelectorAll('.thumb').forEach(t=>{
    const i = parseInt(t.dataset.i);
    t.classList.toggle('marked-retake', state.retakeIndices.includes(i));
  });
  const btn = document.getElementById('retakeSelectedBtn');
  if(state.retakeIndices.length>0){
    btn.style.display='inline-flex';
    btn.textContent=`↺ retake selected (${state.retakeIndices.length})`;
  } else {
    btn.style.display='none';
  }
}

function toggleSelect(i){
  const idx=state.selected.indexOf(i);
  if(idx>-1){ deselect(i); return; }
  if(state.selected.length>=state.layout) return;
  state.selected.push(i);
  updateThumbUI();
  updateReviewNext();
}

function deselect(i){
  state.selected=state.selected.filter(x=>x!==i);
  updateThumbUI();
  updateReviewNext();
}

function updateThumbUI(){
  document.querySelectorAll('.thumb').forEach(t=>{
    const i=parseInt(t.dataset.i);
    const pos=state.selected.indexOf(i);
    const badge=t.querySelector('.badge');
    if(pos>-1){
      t.classList.add('selected');
      badge.textContent=pos+1; badge.style.display='flex';
    } else {
      t.classList.remove('selected');
      badge.style.display='none';
    }
  });
}

function updateReviewNext(){
  document.getElementById('reviewNextBtn').disabled = state.selected.length<state.layout;
}

document.getElementById('reviewBackBtn').addEventListener('click',()=>{
  if(state.shots.length===0){ showScreen('screenBooth'); return; }
  const askPartner = state.conn && state.conn.open && state.remotePhase==='styling';
  showConfirm(
    'Retake all photos?',
    'All 6 photos will be discarded. You\'ll reshoot from scratch.'
      + (askPartner ? ' Your partner will be asked to agree first.' : ''),
    ()=>{ startRetakeFlow('all'); }
  );
});

document.getElementById('retakeSelectedBtn').addEventListener('click', ()=>{
  if(state.retakeIndices.length===0) return;
  startRetakeFlow('selected', state.retakeIndices.slice());
});

document.getElementById('reviewNextBtn').addEventListener('click',()=>{
  buildStyleScreen();
  setLocalPhase('styling');
  stopLocalCamera();
  showScreen('screenStyle');
});
