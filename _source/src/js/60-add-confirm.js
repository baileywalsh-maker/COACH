// ===== v228: food you add is only called saved once it really is =====
// Tapping Add used to close the sheet at once, while the write was still on its way to
// the phone's store. Lock the phone in that moment and the food could be lost. Now:
//  - the Add button shows "Saving" and waits for the store to confirm (strict write),
//  - then "Added", then the sheet closes; every other way of adding shows a small pill.
//  - a save that takes long is noted in the app's health log (add-slow) and finishes in
//    the background; the food is already in the journal and the add ledger.
let ADD_BTN_HANDLES = false;
function addSavedPromise(){
  const t0 = performance.now();
  const save = (window.CS && CS.whenSaved) ? CS.whenSaved() : Promise.resolve();
  const done = save.then(() => 'ok');
  const first = Promise.race([done, new Promise(r => setTimeout(() => r('slow'), 4000))]);
  first.then(res => {
    const ms = Math.round(performance.now() - t0);
    if(res === 'slow' || ms > 1500){ try{ coachDiag('add-slow', {ms: ms, res: res}); }catch(e){} }
  });
  return {first: first, done: done};
}
function savePill(sp){
  let el = document.getElementById('save-pill');
  if(!el){
    el = document.createElement('div'); el.id = 'save-pill'; el.setAttribute('role', 'status');
    el.innerHTML = '<i class="sv-ring" aria-hidden="true"></i><span></span>';
    document.body.appendChild(el);
  }
  const say = t => { const s = el.querySelector('span'); if(s) s.textContent = t; };
  clearTimeout(el._t); el.className = 'on sv-saving'; say('Saving');
  const t0 = Date.now();
  const finish = () => setTimeout(() => {
    el.className = 'on sv-saved'; say('Saved');
    el._t = setTimeout(() => { el.className = ''; }, 1100);
  }, Math.max(0, 420 - (Date.now() - t0)));
  sp.first.then(res => {
    if(res === 'ok') finish();
    else { say('Still saving \u00b7 keep COACH open a moment'); sp.done.then(finish); }
  });
}
// A short message in the same pill. (v247: four places called this before it existed, so their messages never showed.)
function showToast(text){
  savePill({first: new Promise(() => {}), done: Promise.resolve()});      // makes the pill if it isn't there yet
  const el = document.getElementById('save-pill'); el.className = 'on sv-saved'; el.querySelector('span').textContent = text;
  clearTimeout(el._t); el._t = setTimeout(() => { el.className = ''; }, 2200);
}
function addSaveWatch(){
  if(ADD_BTN_HANDLES) return;
  savePill(addSavedPromise());
}
// The Add button itself: "Saving" (a small ring) → "Added" (tick) → close.
function addButtonSettle(btn, close){
  ADD_BTN_HANDLES = false;
  const sp = addSavedPromise();
  if(!btn){ close(); savePill(sp); return; }
  btn.disabled = true; btn.classList.remove('sv-done'); btn.classList.add('sv-busy');
  btn.innerHTML = '<i class="sv-ring" aria-hidden="true"></i><span>Saving</span>';
  const t0 = Date.now();
  sp.first.then(res => {
    if(res !== 'ok'){ close(); savePill(sp); return; }
    setTimeout(() => {
      btn.classList.add('sv-done');
      btn.innerHTML = '<svg class="sv-tick" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7"/></svg><span>Added</span>';
      setTimeout(() => { close(); setTimeout(() => { btn.classList.remove('sv-busy', 'sv-done'); btn.disabled = false; }, 450); }, 420);
    }, Math.max(0, 380 - (Date.now() - t0)));
  });
}
