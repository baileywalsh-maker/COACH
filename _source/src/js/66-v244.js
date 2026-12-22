/* =====================================================================
   v244: exercise renames (one time) + more equipment variants.
   Bailey's preacher curl history was logged on "Preacher Curl (Barbell)" but it is an EZ bar.
   A rename here moves every saved mention of the old name onto the new one, ONCE
   (the marker key coachtrainrenamed says it's done), so later choices stay as chosen.
   It only changes the name text: sets, weights, dates, notes are untouched.
   ===================================================================== */
const TR_RENAMES = {'Preacher Curl (Barbell)': 'Preacher Curl (EZ Bar)'};
// v245: the per-gym "my best here" numbers (coachtrain:gyms) use the name too. Missed in v244, so it has its own marker.
function trRenameGyms(done){
  if(done.gyms) return;
  const g = trJSON(TR_GYM, null); let ch = false;
  if(g) Object.keys(TR_RENAMES).forEach(o => { const n = TR_RENAMES[o];
    [g.asked].concat(Object.keys(g.best || {}).map(k => g.best[k])).forEach(m => { if(m && m[o] != null){ if(m[n] == null) m[n] = m[o]; delete m[o]; ch = true; } }); });
  if(ch) trGymSave(g);
  done.gyms = 1; lsSet('coachtrainrenamed', JSON.stringify(done));
}
function trRenameRun(){
  let done = {}; try{ done = JSON.parse(CS.getItem('coachtrainrenamed')) || {}; }catch(e){}
  const todo = Object.keys(TR_RENAMES).filter(k => done[k] !== TR_RENAMES[k]);
  try{ trRenameGyms(done); }catch(e){}
  if(!todo.length) return 0;
  const fix = n => (todo.indexOf(n) >= 0 ? TR_RENAMES[n] : n);
  let changed = 0;
  const putIf = (k, obj, before) => { const after = JSON.stringify(obj); if(after !== before){ lsSet(k, after); changed++; } };
  // finished workouts + the index lines
  const idxRaw = CS.getItem(TR_IDX); let idx = null; try{ idx = JSON.parse(idxRaw) || []; }catch(e){ idx = null; }
  if(idx && idxRaw){
    idx.forEach(l => {
      if(Array.isArray(l.x)) l.x = l.x.map(fix);
      const k = TR_W + l.id, raw = CS.getItem(k); if(!raw) return;
      let w; try{ w = JSON.parse(raw); }catch(e){ return; }
      (w.ex || []).forEach(e => { e.n = fix(e.n); });
      putIf(k, w, raw);
    });
    putIf(TR_IDX, idx, idxRaw);
  }
  // routines, the old routines, the workout in progress, how-to-log choices
  [TR_RT, 'coachtrain:routines-archive'].forEach(k => {
    const raw = CS.getItem(k); if(!raw) return; let r; try{ r = JSON.parse(raw); }catch(e){ return; }
    (Array.isArray(r) ? r : []).forEach(x => (x.ex || []).forEach(e => { e.n = fix(e.n); }));
    putIf(k, r, raw);
  });
  { const raw = CS.getItem(TR_ACTIVE); if(raw){ try{ const a = JSON.parse(raw); (a.ex || []).forEach(e => { e.n = fix(e.n); }); putIf(TR_ACTIVE, a, raw); }catch(e){} } }
  { const raw = CS.getItem(TR_LOGAS); if(raw){ try{ const m = JSON.parse(raw); todo.forEach(o => { if(m[o] != null && m[TR_RENAMES[o]] == null){ m[TR_RENAMES[o]] = m[o]; delete m[o]; } }); putIf(TR_LOGAS, m, raw); }catch(e){} } }
  todo.forEach(k => { done[k] = TR_RENAMES[k]; }); lsSet('coachtrainrenamed', JSON.stringify(done));   // once, even if there was nothing to move
  try{ TR_LIB = null; if(typeof trLib === 'function') trLib(); }catch(e){}
  return changed;
}
setTimeout(() => { try{ if(trRenameRun()) trRefresh(); }catch(e){} }, 0);
