function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));
  document.getElementById(id).classList.add('active');
}

document.getElementById('consentCheck').addEventListener('change', e=>{
  document.getElementById('consentBtn').disabled = !e.target.checked;
});
document.getElementById('consentBtn').addEventListener('click',()=>{
  showScreen('screenSetup');
});

window.addEventListener('beforeunload', e=>{
  if(state.shots && state.shots.length > 0){
    e.preventDefault();
    e.returnValue = '';
  }
});

let toastTimer = null;
function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{ t.style.display='none'; }, 4500);
}

function showConfirm(title, msg, onConfirm){
  document.getElementById('confirmTitle').textContent = title;
  document.getElementById('confirmMsg').textContent = msg;
  document.getElementById('confirmModal').style.display = 'flex';
  const ok = document.getElementById('confirmOk');
  const cancel = document.getElementById('confirmCancel');
  const cleanup = ()=>{
    document.getElementById('confirmModal').style.display = 'none';
    ok.replaceWith(ok.cloneNode(true));
    cancel.replaceWith(cancel.cloneNode(true));
  };
  document.getElementById('confirmOk').addEventListener('click',()=>{ cleanup(); onConfirm(); });
  document.getElementById('confirmCancel').addEventListener('click', cleanup);
}

document.querySelectorAll('.interval-btn').forEach(b=>{
  b.addEventListener('click',()=>{
    document.querySelectorAll('.interval-btn').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    state.interval = parseInt(b.dataset.val);
  });
});
