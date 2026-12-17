/* =====================================================================
   v171: pull down to refresh. At the top of any main screen (Eat or Train),
   drag down and let go:
     - a new COACH version waiting on GitHub? The loading screen shows and
       the app reloads into it (no more closing and reopening);
     - otherwise it syncs with Muse (when sync is on) and redraws the screen,
       so anything changed elsewhere (another device, Muse) shows up straight away.
   Nothing new is saved.
   ===================================================================== */
(function(){
  const PULL = 70, MAX = 110;           // px of finger travel to trigger, and the most it stretches
  let y0 = null, x0 = null, dy = 0, on = false, busy = false;
  const el = document.createElement('div');
  el.id = 'ptr';
  el.innerHTML = '<div class="ptr-b"><svg class="ptr-i" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><path d="M21 3v6h-6"/></svg><span class="ptr-t">Pull to refresh</span></div>';
  document.body.appendChild(el);
  const txt = el.querySelector('.ptr-t'), ic = el.querySelector('.ptr-i');
  // The page follows the finger. Only the parts that scroll move: a fixed bar inside a moved box would jump.
  let moving = [];
  const pick = () => { const w = document.querySelector('.wrap'); moving = w ? [...w.children].filter(c => c.id !== 'ptr' && getComputedStyle(c).position !== 'fixed') : []; };
  const shift = (v, tr) => moving.forEach(c => { c.style.transition = tr || ''; c.style.transform = v ? 'translateY(' + v + 'px)' : ''; });
  const show = (h, label) => {
    if(h && !moving.length) pick();
    if(h) shift(Math.round(h * 0.75));
    el.style.transform = 'translateY(' + (h - 56) + 'px)';
    el.style.opacity = Math.min(1, h / 40);
    if(label) txt.textContent = label;
    ic.style.transform = 'rotate(' + Math.round(h * 3.2) + 'deg)';
  };
  const hide = () => { el.classList.remove('spin'); el.style.transition = 'transform .25s ease, opacity .25s ease'; 
    shift(0, 'transform .25s ease'); show(0); setTimeout(() => { el.style.transition = ''; shift(0); moving = []; }, 260); };
  const blocked = t => !!(document.querySelector('.sheet-backdrop.open, #db-bd.on') || document.getElementById('launch') && document.getElementById('launch').offsetParent ||
    (document.getElementById('boot-splash') && !document.getElementById('boot-splash').dataset.gone) || (t && t.closest && t.closest('.dv-slides, .c2-slide, .recents-row, input, textarea, select')));

  document.addEventListener('touchstart', e => {
    if(busy || e.touches.length !== 1 || window.scrollY > 0 || blocked(e.target)){ y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX; dy = 0; on = false;
  }, {passive: true});
  document.addEventListener('touchmove', e => {
    if(y0 === null || e.touches.length !== 1) return;
    const d = e.touches[0].clientY - y0, dx = Math.abs(e.touches[0].clientX - x0);
    if(!on){
      if(d > 10 && d > dx * 1.5 && window.scrollY <= 0) on = true;
      else if(d < -4 || dx > 12){ y0 = null; return; }
      else return;
    }
    e.preventDefault();
    dy = Math.min(MAX, d * 0.55);
    show(dy, dy >= PULL ? 'Let go to refresh' : 'Pull to refresh');
  }, {passive: false});
  const end = () => {
    if(y0 === null) return;
    y0 = null;
    if(!on) return;
    on = false;
    if(dy >= PULL) window.ptrRefresh(); else hide();
  };
  document.addEventListener('touchend', end, {passive: true});
  document.addEventListener('touchcancel', end, {passive: true});

  // The loading screen, for when a new version is on its way in.
  function updating(){
    let s = document.getElementById('ptr-update');
    if(s) return;
    s = document.createElement('div'); s.id = 'ptr-update';
    s.innerHTML = '<div class="pu-amb"><b></b><b></b></div><div class="pu-mark"><svg viewBox="0 0 120 120"><defs><linearGradient id="pugrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bdf6da"/><stop offset=".5" stop-color="#7fe0b0"/><stop offset="1" stop-color="#8fc4ff"/></linearGradient></defs><circle class="pu-tr" cx="60" cy="60" r="50"/><circle class="pu-rg" cx="60" cy="60" r="50"/></svg><div class="pu-core"></div></div><div class="pu-w">COACH</div><div class="pu-t">Updating to the new version</div>';
    document.body.appendChild(s);
  }
  async function newVersion(){
    if(!('serviceWorker' in navigator)) return false;
    try{
      const reg = await navigator.serviceWorker.getRegistration();
      if(!reg) return false;
      await Promise.race([reg.update(), new Promise(r => setTimeout(r, 6000))]);
      const w = reg.installing || reg.waiting;
      if(!w) return false;
      updating();
      try{ w.postMessage('skipWaiting'); }catch(e){}
      // The app reloads itself on 'controllerchange' (43-food-library-and-startup.js). Belt and braces:
      setTimeout(() => { Promise.race([CS.whenSaved(), new Promise(r => setTimeout(r, 1500))]).then(() => location.reload()); }, 12000);
      return true;
    }catch(e){ return false; }
  }
  function redraw(){
    try{ setMode(trMode, true); }catch(e){ try{ renderDay(); }catch(_){} }
    try{ renderStreakBadge(); }catch(e){}
  }
  window.ptrRefresh = async function(){
    if(busy) return;
    busy = true;
    try{ buzz('tap'); }catch(e){}
    el.classList.add('spin'); show(PULL, 'Checking for updates…');
    let msg = 'Up to date';
    try{
      if(await newVersion()){ busy = false; return; }
      if(typeof museSyncEnabled === 'function' && museSyncEnabled() && museSyncToken()){
        txt.textContent = 'Syncing…';
        const r = await museSyncNow({auto: true, quiet: true});
        msg = !r || !r.ok ? (r && r.reason === 'offline' ? 'Offline — nothing synced' : 'Sync didn’t go through — see Settings')
          : 'Synced';
      }
      // v190: also check for a trainer's request or note straight away.
      try{ if(typeof ptRefresh === 'function') await ptRefresh(); }catch(e){}
      redraw();
    }catch(e){ msg = 'Refreshed'; }
    txt.textContent = msg; el.classList.remove('spin');
    setTimeout(() => { hide(); busy = false; }, 1100);
  };
})();
