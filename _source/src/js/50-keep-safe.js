// ===== v194: food you add stays added =====
// The add ledger (01-core) is checked whenever something other than this screen could
// have changed a day: another open copy of COACH, a sync, coming back to the app, and
// every 15 s while open. Anything added here that went missing without being deleted
// is put back at once.
(function(){
  let t = null;
  const soon = why => { clearTimeout(t); t = setTimeout(() => { try{ ledgerCheck(why); }catch(e){} }, 250); };
  window.addEventListener('coach-store-change', ev => {
    const k = ev && ev.detail && ev.detail.k || '';
    if(/^calorielog:|^coachtomb$/.test(k)){
      soon('other-copy');
      // the other copy's change shows here too
      try{ if(k === dkey(currentDate)){ histCache = null; dataEpoch++; scoreEpoch++; logEpoch++; renderDay(); } }catch(e){}
    }
  });
  document.addEventListener('visibilitychange', () => { if(document.visibilityState === 'visible') soon('back'); });
  setInterval(() => { if(document.visibilityState === 'visible') soon('timer'); }, 15000);
  setTimeout(() => soon('open'), 1500);
})();
