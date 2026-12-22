/* ===================== Focus mode (v246) =====================
   One exercise at a time over the live workout. It is only another way to press the same buttons: every
   change goes through trSaveActive / trToggleSet / trRest*, so the workout is saved exactly as the list saves it.
   FOCUS.on lives in 44-train.js. Whether you last used Focus is kept in coachtrain:prefs (focus: true). */
// The next open set from here. Inside a superset it goes round by round.
function focusNext(a, from){
  const E = a.ex, n = E.length;
  for(let q = 0; q < n; q++){
    const i = (from + q) % n, e = E[i];
    if(e.ss){ let s = i, best = null; while(s > 0 && E[s - 1].ss === e.ss) s--;
      for(let j = s; j < n && E[j].ss === e.ss; j++){ const k = E[j].sets.findIndex(x => !x.done); if(k >= 0 && (!best || k < best[1])) best = [j, k]; }
      if(best) return best; }
    else { const k = e.sets.findIndex(x => !x.done); if(k >= 0) return [i, k]; }
  }
  return null;
}
let focusTick = null, focusLock = null;
async function focusAwake(on){ try{ if(on && navigator.wakeLock && !focusLock){ focusLock = await navigator.wakeLock.request('screen'); focusLock.addEventListener('release', () => { focusLock = null; }); } else if(!on && focusLock){ focusLock.release(); focusLock = null; } }catch(e){ focusLock = null; } }
document.addEventListener('visibilitychange', () => { if(FOCUS.on && !document.hidden) focusAwake(true); });
function focusPref(on){ const p = trPrefs(); if(!!p.focus !== on){ p.focus = on; trSave(TR_PREFS, p); } }
function focusOpen(){ FOCUS = {on: true, ei: null, si: null}; focusPref(true); focusAwake(true); focusDraw(); }
function focusClose(keepPref){ FOCUS.on = false; clearInterval(focusTick); focusAwake(false); if(!keepPref) focusPref(false);
  const f = document.getElementById('focus'); if(f) f.remove(); document.documentElement.classList.remove('focus-on'); trRefresh(); }
// What the boxes start on: what you typed, else the aim, else last time.
function focusVals(e, x, s, prev, tg){
  const p = k => prev && prev[k] != null && prev[k] !== '' ? prev[k] : null, has = k => s[k] != null && s[k] !== '';
  if(x.t === 'c') return {km: has('km') ? s.km : p('km'), sec: has('sec') ? s.sec : p('sec')};
  if(x.t === 't') return {sec: has('sec') ? s.sec : p('sec')};
  return {kg: has('kg') ? s.kg : (tg && tg.kg) || p('kg'), reps: has('reps') ? s.reps : p('reps'), rir: has('rir') ? s.rir : null};
}
function focusDraw(){
  const a = trActive(); if(!a || !a.ex.length){ if(FOCUS.on) focusClose(true); return; }
  let f = document.getElementById('focus');
  if(!f){ f = document.createElement('div'); f.id = 'focus'; f.setAttribute('role', 'dialog'); f.setAttribute('aria-label', 'Focus mode'); document.body.appendChild(f); document.documentElement.classList.add('focus-on'); focusWire(f); }
  const nx = focusNext(a, FOCUS.ei || 0);
  if(FOCUS.ei == null || !a.ex[FOCUS.ei]) FOCUS.ei = nx ? nx[0] : 0;
  const ei = FOCUS.ei, e = a.ex[ei], x = trEx(e.n), firstOpen = e.sets.findIndex(s => !s.done);
  const si = FOCUS.si != null && e.sets[FOCUS.si] ? FOCUS.si : firstOpen, s = si >= 0 ? e.sets[si] : null, prev = si >= 0 ? trPreviousGym(e.n, a.id)[si] : null;
  const tick = trTickOnly(e) || trIsCheck(e), lift = !tick && /^[wba]$/.test(x.t), tg = lift && !e.wu ? trTarget(e.n, e.sets.length, e) : null;
  const rest = trJSON('coachtrain:rest', null), resting = !!rest && rest.end > Date.now() && FOCUS.si == null;
  let tot = 0, dn = 0; a.ex.forEach(z => z.sets.forEach(q => { tot++; if(q.done) dn++; }));
  let h = '<div class="fo-top"><button type="button" data-fo="list">List</button><div class="fo-seg">' + a.ex.map((z, i) => '<button type="button" data-foe="' + i + '"' + (i === ei ? ' class="on"' : '') + ' aria-label="' + esc(z.n) + '"><i style="width:' + Math.round(z.sets.filter(q => q.done).length / Math.max(1, z.sets.length) * 100) + '%"></i></button>').join('') + '</div><span>' + dn + '/' + tot + '</span></div>';
  const main = a.ex.filter(z => !z.wu);
  h += '<button type="button" class="fo-pic" data-fo="info" aria-label="How to do it">' + muFig([e.n]) + '</button><div class="fo-n"><small>' + (e.wu ? 'Warm-up' : 'Exercise ' + (main.indexOf(e) + 1) + ' of ' + main.length) + (e.ss ? ' · superset ' + esc(e.ss) : '') + '</small><h1>' + esc(e.n) + '</h1><p>' + esc(trProgLine(e)) + '</p></div>';
  if(resting){
    const ne = nx && a.ex[nx[0]];
    h += '<div class="fo-rest"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88"/><circle cx="100" cy="100" r="88" class="fg" id="fo-ring"/></svg><div><b id="fo-t"></b><em>rest</em></div></div>' + (ne ? '<div class="fo-next">Next: <b>' + esc(ne.n) + '</b>, set ' + (nx[1] + 1) + '</div>' : '') +
      '<div class="fo-two"><button type="button" data-for="-15">−15 s</button><button type="button" data-for="15">+15 s</button><button type="button" class="go" data-for="skip">Skip rest</button></div>';
  } else {
    h += '<div class="fo-sets">' + e.sets.map((q, i) => '<button type="button" data-fos="' + i + '" class="' + (q.done ? 'done' : '') + (i === si ? ' on' : '') + '" aria-label="Set ' + (i + 1) + (q.done ? ', done' : '') + '">' + (q.done ? (lift && q.reps ? (q.kg ? fmtKg(q.kg) + '×' : '') + q.reps : TR_I.check) : i + 1) + '</button>').join('') + '<button type="button" class="more" data-fo="menu" aria-label="More">⋯</button></div>';
    if(s && !tick){
      const v = focusVals(e, x, s, prev, tg), set = k => s[k] != null && s[k] !== '';
      const step = (k, l, val, d, on) => '<div class="fo-st"><label for="fo-' + k + '">' + l + '</label><button type="button" data-fod="' + k + ':-' + d + '" aria-label="Less">−</button><input id="fo-' + k + '" data-foi="' + k + '" inputmode="decimal" autocomplete="off" class="' + (on ? '' : 'ghost') + '" value="' + (val == null || val === '' ? '' : fmtKg(val)) + '" placeholder="–"><button type="button" data-fod="' + k + ':' + d + '" aria-label="More">+</button></div>';
      const mn = v.sec == null ? null : Math.round(v.sec / 6) / 10;
      if(tg && tg.aim) h += '<div class="fo-aim">Aim <b>' + esc(tg.aim) + '</b>' + (prev ? '<span>last time ' + esc(trFmtSet(prev, x)) + '</span>' : '') + '</div>';
      h += '<div class="fo-steps">' + (x.t === 'c' ? step('km', 'km', v.km, .5, set('km')) + step('min', 'min', mn, 1, set('sec')) : x.t === 't' ? step('min', 'min', mn, .5, set('sec')) :
        step('kg', x.t === 'b' ? '+kg' : x.t === 'a' ? '−kg' : 'kg', v.kg, trStep(e.n) || 2.5, set('kg')) + step('reps', 'reps', v.reps, 1, set('reps')) + (trHasRir(e, x) && s.t !== 'w' ? step('rir', 'RIR', v.rir, 1, set('rir')) : '')) + '</div>';
    }
    h += s && s.done ? '<div class="fo-two two"><button type="button" data-fo="undo">Undo set ' + (si + 1) + '</button><button type="button" class="go" data-fo="back">Done editing</button></div>'
      : '<button type="button" class="fo-go" data-fo="' + (s ? 'log' : nx ? 'next' : 'finish') + '">' + (s ? (tick ? (trIsCheck(e) ? 'Done' : 'Set ' + (si + 1) + ' done') : 'Log set ' + (si + 1)) : nx ? 'Next: ' + esc(a.ex[nx[0]].n) : 'Finish workout') + '</button>';
  }
  f.innerHTML = h;
  clearInterval(focusTick);
  if(resting){ focusRest(); focusTick = setInterval(focusRest, 250); }
}
function focusRest(){
  const r = trJSON('coachtrain:rest', null), t = document.getElementById('fo-t'), c = document.getElementById('fo-ring'), l = r ? r.end - Date.now() : 0;
  if(l <= 0 || !t){ clearInterval(focusTick); if(t && FOCUS.on){ focusGo(); } return; }
  t.textContent = fmtDur(Math.ceil(l / 1000)); c.style.strokeDashoffset = (553 * (1 - l / 1000 / r.len)).toFixed(1);
}
function focusGo(){ const z = focusNext(trActive(), FOCUS.ei || 0); if(z) FOCUS.ei = z[0]; FOCUS.si = null; focusDraw(); }
function focusSet(k, val){ const a = trActive(), e = a.ex[FOCUS.ei], i = FOCUS.si != null ? FOCUS.si : e.sets.findIndex(s => !s.done); if(i < 0) return;
  const s = e.sets[i]; if(k === 'min') s.sec = val === '' ? '' : Math.max(0, Math.round(val * 60)); else s[k] = val === '' ? '' : k === 'rir' ? Math.max(0, Math.min(10, Math.round(val))) : Math.max(0, Math.round(val * 100) / 100);
  if(s.done) trPBMark(e, a.id); trSaveActive(a); }
function focusWire(f){
  f.addEventListener('input', ev => { const k = ev.target.dataset.foi; if(!k) return; const t = ev.target.value.replace(',', '.').trim(), v = parseFloat(t); ev.target.classList.remove('ghost'); if(t === '' || isFinite(v)) focusSet(k, t === '' ? '' : v); });
  f.addEventListener('focusin', ev => { if(ev.target.dataset.foi) try{ ev.target.select(); }catch(e){} });
  f.addEventListener('click', ev => {
    const b = ev.target.closest('button'); if(!b) return; const d = b.dataset, a = trActive(); if(!a) return focusClose(true);
    if(d.foe != null){ FOCUS.ei = +d.foe; FOCUS.si = null; if(trJSON('coachtrain:rest', null)) trRestStop(); return focusDraw(); }
    if(d.fos != null){ FOCUS.si = +d.fos; return focusDraw(); }
    if(d.fod){ const [k, by] = d.fod.split(':'), inp = document.getElementById('fo-' + k), e = a.ex[FOCUS.ei]; let v = parseFloat(String(inp.value).replace(',', '.'));
      if(!isFinite(v)) v = k === 'rir' && e.rir != null && isFinite(+e.rir) ? +e.rir - (+by) : 0;
      v = Math.max(0, Math.round((v + +by) * 100) / 100); if(k === 'rir') v = Math.min(10, v); inp.value = fmtKg(v); inp.classList.remove('ghost'); focusSet(k, v); try{ buzz(); }catch(_){} return; }
    if(d.for){ if(d.for === 'skip'){ trRestStop(); return focusGo(); } const r = trJSON('coachtrain:rest', null); if(!r) return focusGo(); r.end += +d.for * 1000; r.len = Math.max(r.len, Math.round((r.end - Date.now()) / 1000)); trSave('coachtrain:rest', r); trRestRender(); return focusRest(); }
    const ei = FOCUS.ei, e = a.ex[ei], si = FOCUS.si != null ? FOCUS.si : e.sets.findIndex(s => !s.done);
    if(d.fo === 'list') return focusClose();
    if(d.fo === 'info') return trOpenExercise(e.n);
    if(d.fo === 'menu') return trMenu([['Note', () => { const n = prompt('Note for ' + e.n, e.note || ''); if(n != null){ const q = trActive(); q.ex[ei].note = n; trSaveActive(q); } }],
      ['Add a set', () => { const q = trActive(), z = q.ex[ei], l = z.sets[z.sets.length - 1]; z.sets.push({t: 'n', kg: l ? l.kg : '', reps: l ? l.reps : '', km: '', sec: l ? l.sec : '', done: false}); trSaveActive(q); trRefresh(); }], ['Rest time', () => trRestMenu(ei)], ['More options', () => trExMenu(ei)]]);
    if(d.fo === 'back') return focusGo();
    if(d.fo === 'undo'){ trToggleSet(ei + ':' + si); FOCUS.si = null; return focusDraw(); }
    if(d.fo === 'next') return focusGo();
    if(d.fo === 'finish'){ focusClose(true); return trFinish(); }
    if(d.fo === 'log' && si >= 0){
      // The boxes show what will be saved, so save what they show.
      const miss = f.querySelector(trEx(e.n).t === 't' || trEx(e.n).t === 'c' ? '#fo-min' : '#fo-reps');
      if(miss && !(parseFloat(miss.value) > 0)){ miss.closest('.fo-st').classList.add('nudge'); miss.focus(); try{ buzz(); }catch(_){} return; }
      f.querySelectorAll('[data-foi]').forEach(i => { const v = parseFloat(i.value.replace(',', '.')); if(isFinite(v)) focusSet(i.dataset.foi, v); });
      const was = FOCUS.si; FOCUS.si = null; trToggleSet(ei + ':' + si); const r = trJSON('coachtrain:rest', null);
      if(!(r && r.end > Date.now())) focusGo(); else if(was != null) focusDraw(); }
  });
  let x0 = null, y0 = 0; f.addEventListener('touchstart', ev => { x0 = ev.touches.length === 1 && !ev.target.closest('.fo-steps') ? ev.touches[0].clientX : null; y0 = ev.touches[0].clientY; }, {passive: true});
  f.addEventListener('touchend', ev => { if(x0 == null) return; const dx = ev.changedTouches[0].clientX - x0, dy = ev.changedTouches[0].clientY - y0; x0 = null; if(Math.abs(dx) < 70 || Math.abs(dy) > 50) return;
    const n = trActive().ex.length, to = FOCUS.ei + (dx < 0 ? 1 : -1); if(to < 0 || to >= n) return; FOCUS.ei = to; FOCUS.si = null; focusDraw(); }, {passive: true});
}
// A workout you start (or come back to) opens in Focus if that's how you last trained.
(function(){
  const st = trStart; trStart = function(){ const r = st.apply(this, arguments); try{ if(trPrefs().focus && trActive() && !FOCUS.on) focusOpen(); }catch(e){} return r; };
  const sm = setMode; setMode = function(m){ if(m !== 'train' && FOCUS.on) focusClose(true); const r = sm.apply(this, arguments); try{ if(m === 'train' && trView === 'workout' && trPrefs().focus && trActive() && !FOCUS.on) focusOpen(); }catch(e){} return r; };
  const sa = trSaveActive; trSaveActive = function(a){ const r = sa.apply(this, arguments); if(!a && FOCUS.on) focusClose(true); return r; };
})();
