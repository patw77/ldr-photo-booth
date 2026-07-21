const COLORS=[
  {hex:'#ffffff',label:'white'},{hex:'#fdf0f2',label:'blush'},{hex:'#f0f4ff',label:'sky'},
  {hex:'#f0fff4',label:'mint'},{hex:'#fffbf0',label:'cream'},{hex:'#1a1a1a',label:'noir'},
];
const PATTERNS=['none','dots','hearts','stars'];
const FILTERS=['none','warm','cool','b&w','faded'];

function buildStyleScreen(){
  const cs=document.getElementById('colorSwatches'); cs.innerHTML='';
  COLORS.forEach(c=>{
    const sw=document.createElement('div');
    sw.className='swatch'+(c.hex===state.stripColor?' active':'');
    sw.style.background=c.hex;
    if(c.hex==='#ffffff') sw.style.border='2px solid #ddd';
    sw.title=c.label;
    sw.addEventListener('click',()=>{
      state.stripColor=c.hex;
      document.querySelectorAll('.swatch').forEach(s=>s.classList.remove('active'));
      sw.classList.add('active');
      renderStrip();
    });
    cs.appendChild(sw);
  });
  const po=document.getElementById('patternOpts'); po.innerHTML='';
  PATTERNS.forEach(p=>{
    const btn=document.createElement('button');
    btn.className='pattern-btn'+(p===state.pattern?' active':'');
    btn.textContent=p;
    btn.addEventListener('click',()=>{
      state.pattern=p;
      document.querySelectorAll('.pattern-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      renderStrip();
    });
    po.appendChild(btn);
  });
  const fo=document.getElementById('filterOpts'); fo.innerHTML='';
  FILTERS.forEach(f=>{
    const btn=document.createElement('button');
    btn.className='filter-btn'+(f===state.filter?' active':'');
    btn.textContent=f;
    btn.addEventListener('click',()=>{
      state.filter=f;
      document.querySelectorAll('.filter-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      renderStrip();
    });
    fo.appendChild(btn);
  });
  document.getElementById('styleNameL').oninput = renderStrip;
  document.getElementById('styleNameR').oninput = renderStrip;

  renderStrip();
  setupSwapPicker();
}

function setupSwapPicker(){
  if(stripCanvas.dataset.pickerWired) return;
  stripCanvas.dataset.pickerWired = 'true';

  const canvas = stripCanvas;
  const picker = document.getElementById('swapPicker');

  canvas.addEventListener('mousemove', e=>{
    const rect = canvas.getBoundingClientRect();
    const scaleY = canvas.height / rect.height;
    const scaleX = canvas.width / rect.width;
    const n = state.layout;
    const is6 = n===6;
    const SW = is6?280:160, PAD=16, GAP=8;
    const COLS = is6?2:1, ROWS = is6?3:n;
    const PHOTO_W = is6 ? Math.floor((SW-PAD*2-GAP)/2) : SW-PAD*2;
    const PHOTO_H = Math.round(PHOTO_W*9/16);
    const mx = (e.clientX-rect.left)*scaleX;
    const my = (e.clientY-rect.top)*scaleY;

    let hoveredSlot = -1;
    for(let i=0;i<n;i++){
      const col = COLS===2?i%2:0;
      const row = COLS===2?Math.floor(i/2):i;
      const x=PAD+col*(PHOTO_W+GAP);
      const y=PAD+row*(PHOTO_H+GAP);
      if(mx>=x&&mx<=x+PHOTO_W&&my>=y&&my<=y+PHOTO_H){
        hoveredSlot=i; break;
      }
    }

    if(hoveredSlot>-1){
      canvas.style.cursor='pointer';
      canvas.dataset.hovered=hoveredSlot;
    } else {
      canvas.style.cursor='default';
      canvas.dataset.hovered='';
      picker.style.display='none';
    }
  });

  canvas.addEventListener('click', e=>{
    const slot = parseInt(canvas.dataset.hovered);
    if(isNaN(slot)||slot<0) return;

    picker.innerHTML='';
    picker.style.display='flex';

    const rect = canvas.getBoundingClientRect();
    const wrap = document.querySelector('.strip-preview-wrap');
    const wrapRect = wrap.getBoundingClientRect();
    picker.style.top = (e.clientY - wrapRect.top + 8)+'px';
    picker.style.left = (rect.right - wrapRect.left + 8)+'px';

    state.shots.forEach((url, shotIdx)=>{
      const img = document.createElement('img');
      img.src = url;
      img.style.cssText='width:80px;height:45px;object-fit:cover;border-radius:4px;cursor:pointer;border:2px solid transparent;';
      if(state.selected[slot]===shotIdx) img.style.borderColor='var(--rose)';
      img.addEventListener('click',()=>{
        state.selected[slot]=shotIdx;
        picker.style.display='none';
        renderStrip();
      });
      picker.appendChild(img);
    });
  });

  document.addEventListener('click', e=>{
    if(!picker.contains(e.target)&&e.target!==canvas){
      picker.style.display='none';
    }
  });
}

function renderStrip(){
  const n = state.layout;
  const is6 = n===6;
  const SCALE = 2;
  const SW      = (is6 ? 280 : 160) * SCALE;
  const PAD     = 8 * SCALE;
  const GAP     = 4 * SCALE;
  const COLS    = is6 ? 2 : 1;
  const ROWS    = is6 ? 3 : n;
  const PHOTO_W = is6
    ? Math.floor((SW - PAD*2 - GAP) / 2)
    : SW - PAD*2;
  const PHOTO_H = Math.round(PHOTO_W * 9/16);
  const FOOTER_H = 22 * SCALE;
  const SH = PAD + ROWS*(PHOTO_H+GAP) - GAP + PAD + FOOTER_H;

  stripCanvas.width  = SW;
  stripCanvas.height = SH;
  stripCanvas.style.width  = (SW/SCALE)+'px';
  stripCanvas.style.height = (SH/SCALE)+'px';

  stCtx.fillStyle = state.stripColor;
  stCtx.fillRect(0,0,SW,SH);
  drawPattern(stCtx, SW, SH, state.stripColor, SCALE);

  const imgs = state.selected.map(i=>{
    const img=new Image(); img.src=state.shots[i]; return img;
  });

  let loaded=0;
  if(imgs.length===0){ finalizeStrip(SW,SH,PAD,GAP,PHOTO_W,PHOTO_H,FOOTER_H,COLS,ROWS,[],SCALE); return; }
  imgs.forEach(img=>{
    const onLoad=()=>{ loaded++; if(loaded===imgs.length) finalizeStrip(SW,SH,PAD,GAP,PHOTO_W,PHOTO_H,FOOTER_H,COLS,ROWS,imgs,SCALE); };
    if(img.complete && img.naturalWidth) onLoad();
    else img.onload=onLoad;
  });
}

function finalizeStrip(SW,SH,PAD,GAP,PW,PH,FOOTER_H,COLS,ROWS,imgs,SCALE){
  drawStripToCanvas(stCtx, {SW,SH,PAD,GAP,PHOTO_W:PW,PHOTO_H:PH,FOOTER_H,COLS,imgs,scale:SCALE});
}

function drawStripToCanvas(ctx, {SW,SH,PAD,GAP,PHOTO_W,PHOTO_H,FOOTER_H,COLS,imgs,scale=1}){
  ctx.fillStyle=state.stripColor; ctx.fillRect(0,0,SW,SH);
  drawPattern(ctx,SW,SH,state.stripColor,scale);
  imgs.forEach((img,i)=>{
    const col=COLS===2?i%2:0, row=COLS===2?Math.floor(i/2):i;
    const x=PAD+col*(PHOTO_W+GAP), y=PAD+row*(PHOTO_H+GAP);
    const tmp=document.createElement('canvas'); tmp.width=PHOTO_W; tmp.height=PHOTO_H;
    const tCtx=tmp.getContext('2d');
    const iw=img.naturalWidth, ih=img.naturalHeight;
    const s=Math.max(PHOTO_W/iw,PHOTO_H/ih);
    tCtx.drawImage(img,(PHOTO_W-iw*s)/2,(PHOTO_H-ih*s)/2,iw*s,ih*s);
    applyFilter(tCtx,PHOTO_W,PHOTO_H,state.filter);
    ctx.drawImage(tmp,x,y);
  });
  const fy=SH-FOOTER_H;
  const nL=document.getElementById('styleNameL').value||state.nameL;
  const nR=document.getElementById('styleNameR').value||state.nameR;
  const isDark=state.stripColor==='#1a1a1a';
  ctx.font=`500 ${9*scale}px DM Sans,sans-serif`;
  ctx.fillStyle=isDark?'rgba(255,255,255,0.5)':'rgba(44,36,32,0.38)';
  ctx.textBaseline='middle';
  ctx.fillText(nL+' × '+nR,PAD,fy+FOOTER_H/2);
  ctx.textAlign='right';
  ctx.fillText(new Date().toLocaleDateString('en-US',{month:'short',year:'numeric'}),SW-PAD,fy+FOOTER_H/2);
  ctx.textAlign='left';
}

function drawPattern(ctx, W, H, bgColor, scale=1){
  if(state.pattern==='none') return;
  const isDark=bgColor==='#1a1a1a';
  ctx.fillStyle=isDark?'rgba(255,255,255,0.12)':'rgba(44,36,32,0.07)';
  ctx.font=`${11*scale}px serif`;
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  const char=state.pattern==='dots'?'·':state.pattern==='hearts'?'♡':'★';
  const spacing=20*scale;
  for(let y=10*scale;y<H;y+=spacing){
    for(let x=10*scale;x<W;x+=spacing){
      if(state.pattern==='dots'){ctx.beginPath();ctx.arc(x,y,1.5*scale,0,Math.PI*2);ctx.fill();}
      else ctx.fillText(char,x,y);
    }
  }
  ctx.textAlign='left';
}

function applyFilter(ctx, W, H, filter){
  if(filter==='none') return;
  const d=ctx.getImageData(0,0,W,H); const px=d.data;
  for(let i=0;i<px.length;i+=4){
    let r=px[i],g=px[i+1],b=px[i+2];
    if(filter==='warm'){r=Math.min(255,r+20);g=Math.min(255,g+8);b=Math.max(0,b-15);}
    else if(filter==='cool'){r=Math.max(0,r-15);b=Math.min(255,b+20);}
    else if(filter==='b&w'){const v=0.299*r+0.587*g+0.114*b;r=g=b=v;}
    else if(filter==='faded'){r=Math.round(r*0.85+30);g=Math.round(g*0.85+28);b=Math.round(b*0.85+25);}
    px[i]=r;px[i+1]=g;px[i+2]=b;
  }
  ctx.putImageData(d,0,0);
}

document.getElementById('styleBackBtn').addEventListener('click',()=>{
  // camera stays off here — it only comes back through a retake handshake or a new shoot
  setLocalPhase('review');
  enterReview();
});

document.getElementById('downloadBtn').addEventListener('click',()=>{
  const SCALE = 5;
  const n = state.layout;
  const is6 = n===6;
  const SW      = (is6 ? 280 : 160) * SCALE;
  const PAD     = 8 * SCALE;
  const GAP     = 4 * SCALE;
  const COLS    = is6 ? 2 : 1;
  const ROWS    = is6 ? 3 : n;
  const PHOTO_W = is6 ? Math.floor((SW - PAD*2 - GAP)/2) : SW - PAD*2;
  const PHOTO_H = Math.round(PHOTO_W * 9/16);
  const FOOTER_H = 22 * SCALE;
  const SH = PAD + ROWS*(PHOTO_H+GAP) - GAP + PAD + FOOTER_H;

  const hiRes = document.createElement('canvas');
  hiRes.width = SW; hiRes.height = SH;
  const hCtx = hiRes.getContext('2d');

  const imgs = state.selected.map(i=>{
    const img=new Image(); img.src=state.shots[i]; return img;
  });

  let loaded=0;
  imgs.forEach(img=>{
    const onLoad=()=>{
      loaded++;
      if(loaded!==imgs.length) return;

      drawStripToCanvas(hCtx, {SW,SH,PAD,GAP,PHOTO_W,PHOTO_H,FOOTER_H,COLS,imgs,scale:SCALE});

      const a=document.createElement('a');
      a.href=hiRes.toDataURL('image/png');
      a.download=`together-${Date.now()}.png`;
      a.click();

      document.getElementById('startOverBtn').style.display = 'inline-flex';
    };
    if(img.complete && img.naturalWidth) onLoad();
    else img.onload=onLoad;
  });
});

document.getElementById('startOverBtn').addEventListener('click',()=>{
  const askPartner = state.conn && state.conn.open;
  showConfirm(
    'Start a new session?',
    'Your current strip and all photos will be permanently deleted.'
      + (askPartner ? ' Your partner will be asked to agree first.' : ''),
    ()=>{
      document.getElementById('startOverBtn').style.display='none';
      startRetakeFlow('all');
    }
  );
});
