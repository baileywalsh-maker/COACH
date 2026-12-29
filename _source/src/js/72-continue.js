/* ============================ Continue a workout (v251) ============================
   Gym too busy, so half a session got done? Continue it from History: what's left comes back,
   the clock carries on from the minutes you'd done (the gap never counts), and it finishes as
   ONE workout with parts.
     Saved: workout.parts = [{s, e, en?, fuel?}, ...], only once it has been continued.
            start = the first part's start, end = the last part's end; workout.fuel stays part 1's.
            Its row in the list gets pt: [[start, minutes, energy], ...].
     Live:  the running workout keeps the same id, with cont: 1 and parts = what's already done.
            The saved copy stays in History until you finish, so dropping the new part loses nothing.
   Fuel: every part has its own Fuel Gauge, from what you'd eaten by ITS start. The day's Fuelled
   score is the parts' average by minutes trained; Your formula counts each part on its own.
================================================================================= */
function trParts(w){ return w && Array.isArray(w.parts) && w.parts.length > 1 ? w.parts : null; }
const trPartMin = p => Math.max(1, Math.round((p.e - p.s) / 60000));
// Time trained in ms: every part, plus the one running now. Never the gap between them.
function trTrainedMs(w){
  const done = w && Array.isArray(w.parts) ? w.parts.reduce((n, p) => n + Math.max(0, p.e - p.s), 0) : 0;
  if(w && w.cont) return done + Math.max(0, Date.now() - w.start);
  return done || Math.max(0, (w.end || Date.now()) - w.start);
}
// One row of the workout list. Everything that writes a row uses this.
function trIdxRow(w, st){
  st = st || trWorkoutStats(w); const P = trParts(w);
  return Object.assign({id: w.id, d: w.d, s: w.start || 0, n: w.name || 'Workout', v: st.vol, k: st.sets, m: st.mins, x: w.ex.map(e => e.n)},
    w.energy ? {en: w.energy} : {}, P ? {pt: P.map(p => [p.s, trPartMin(p), p.en || 0])} : {}, (P ? P.some(p => p.gut) : w.gut) ? {g: rdHash(JSON.stringify(P ? P.map(p => p.gut || 0) : w.gut))} : {});   // g: has a stomach answer (v252)
}
// A row's (or workout's) separate visits: [{s, m, en, i, id, d}].
function trVisits(x){
  const P = x.pt || (trParts(x) || []).map(p => [p.s, trPartMin(p), p.en || 0]);
  if(!P.length) return [{s: x.s || x.start, m: x.m || 0, en: x.en || x.energy || 0, i: 0, n: 1, id: x.id, d: x.d}];
  return P.map((p, i) => ({s: p[0], m: p[1], en: p[2] || 0, i, n: P.length, id: x.id, d: i ? ymd(new Date(p[0])) : x.d}));
}
// Every visit that happened on a day (a part done the next day belongs to that day).
function trVisitsOn(ds){ const out = []; trIdx().forEach(x => { if(x.d === ds || x.pt) trVisits(x).forEach(v => { if(v.d === ds) out.push(v); }); }); return out.sort((a, b) => a.s - b.s); }
function trWhenTxt(w){ const P = trParts(w); return P ? P.map(p => trHM(p.s) + '\u2013' + trHM(p.e)).join(', ') : trHM(w.start) + '\u2013' + trHM(w.end || w.start); }
// While a workout is being continued, its saved half isn't "last time".
let trContMemo = {raw: null, id: null};
function trContId(){
  const raw = CS.getItem(TR_ACTIVE) || ''; if(raw === trContMemo.raw) return trContMemo.id;
  let id = null; if(raw.indexOf('"cont"') >= 0){ try{ const a = JSON.parse(raw); id = a && a.cont ? a.id : null; }catch(e){} }
  trContMemo = {raw, id}; return id;
}

/* ---------- picking it back up ---------- */
// Today's or yesterday's workouts. After that it's a new session.
function trCanContinue(x){ return !!x && (x.d === todayYMD() || x.d === ymd(addDays(new Date(), -1))) && !trActive(); }
function trLeft(w){ return (w && w.missed || []).reduce((n, m) => n + (Number(m.sets) || 0), 0); }
function trContinueEx(w){
  const r = trJSON(TR_RT, []).find(q => q.id === w.rt), plan = (r && r.ex) || [];
  const meta = (o, p) => { if(p) ['rest', 'reps', 'tempo', 'ss', 'mode', 'rir', 'wu'].forEach(k => { if(o[k] == null && p[k] != null) o[k] = p[k]; }); return o; };
  const ex = w.ex.map(e => { const o = meta(Object.assign({}, e, {sets: e.sets.map(s => Object.assign({}, s, {done: true, p: 1}))}), plan.find(p => p.n === e.n)); if(!o.note) delete o.note; return o; });
  (w.missed || []).forEach(m => {
    let e = ex.find(q => q.n === m.n);
    if(!e){ e = meta({n: m.n, sets: []}, plan.find(p => p.n === m.n)); ex.push(e); }
    for(let i = 0; i < (Number(m.sets) || 0); i++) e.sets.push({t: 'n', done: false});
  });
  // The routine's order; something swapped in stays next to what it followed.
  let last = -1; const at = new Map();
  ex.forEach(e => { const i = plan.findIndex(p => p.n === e.n); last = i >= 0 ? i : last + .001; at.set(e, last); });
  ex.sort((a, b) => at.get(a) - at.get(b));
  ex.forEach(e => { if(e.sets.length && e.sets.every(s => s.done)) e.fold = true; });     // done ones are folded, so what's left is in front of you
  return ex;
}
function trContinue(id){
  const w = trLoadW(id); if(!w) return;
  if(trActive()){ try{ showToast('Finish the workout you\u2019re in first'); }catch(e){} return; }
  const now = Date.now(), why = {}; (w.missed || []).forEach(m => { if(m.why) why[m.n] = m.why; });
  const parts = (trParts(w) || [Object.assign({s: w.start, e: w.end || w.start}, w.energy ? {en: w.energy} : {}, w.gut ? {gut: w.gut} : {})]).map(p => Object.assign({}, p));
  trSaveActive({id: w.id, cont: 1, parts, name: w.name, start: now, d: ymd(new Date(now)), d0: w.d, rt: w.rt || undefined, gym: w.gym || trGymCur(), why, ex: trContinueEx(w)});
  FOCUS.ei = null; FOCUS.si = null;
  try{ buzz('big'); }catch(e){}
  try{ closeSheet('tr-fin-backdrop'); }catch(e){}
  if(trMode !== 'train') setMode('train');
  trShow('workout'); window.scrollTo(0, 0);
  setTimeout(() => trPreAsk(id), HANDOFF);
}
// Anything ticked since picking it back up?
function trNewSets(a){ return a.ex.some(e => e.sets.some(s => s.done && !s.p)); }
function trDropCont(){ if(!confirm('Drop this part? What you did before stays saved in History.')) return; trSaveActive(null); trRestStop(); trRefresh(); try{ renderDay(); }catch(e){} }
// Finish: the new part joins the workout it came from.
function trJoinParts(w, a, review){
  const w0 = trLoadW(a.id) || {}, first = a.parts[0];
  const part = Object.assign({s: a.start, e: w.end}, review.energy ? {en: review.energy} : {}, w.gut ? {gut: w.gut} : {}, w.fuel ? {fuel: w.fuel} : {});
  delete w.gut;   // each part keeps its own answer
  w.parts = a.parts.concat([part]); w.start = first.s; w.end = part.e; w.d = a.d0 || w0.d || ymd(new Date(first.s));
  if(w0.fuel) w.fuel = w0.fuel; else delete w.fuel;
  const en = w.parts.map(p => p.en).filter(Boolean); if(en.length) w.energy = Math.round(en.reduce((x, y) => x + y, 0) / en.length);
  ['note', 'src'].forEach(k => { if(w0[k] != null) w[k] = w0[k]; });
  return w;
}
function trContBtn(x, w){
  const n = trLeft(w || trLoadW(x.id));
  return '<button type="button" class="tr-cont" data-cont="' + x.id + '">' + TR_PLAY + '<span><b>Continue</b><small>' + (n ? n + ' set' + (n === 1 ? '' : 's') + ' left' : 'Add more to it') + ' \u00b7 picks up at ' + fmtMins(x.m) + '</small></span></button>';
}
const TR_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.6v12.8a1 1 0 0 0 1.52.85l10.3-6.4a1 1 0 0 0 0-1.7L9.52 4.75A1 1 0 0 0 8 5.6z"/></svg>';
document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('[data-cont]'); if(b) trContinue(b.dataset.cont); });

/* ---------- fuel, part by part ---------- */
// [{p, m}] the gauge at the start of each part (one for an ordinary workout), or [] with no food logged.
function fwPartGauges(w){
  if(!w || !w.start) return [];
  return (trParts(w) || [{s: Number(w.start), e: Number(w.end) || Number(w.start), en: w.energy}]).map(p => ({p, m: fwGaugeAt(p.s, w.id)})).filter(x => x.m);
}
// One figure for the whole workout: the parts' average, by minutes trained.
function fuelAvg(list){ const t = list.reduce((n, x) => n + x.min, 0); return t ? Math.round(list.reduce((n, x) => n + x.score * x.min, 0) / t) : null; }
function fwWorkoutScore(w){ return fuelAvg(fwPartGauges(w).map(x => ({score: x.m.score, min: trPartMin(x.p)}))); }
// The parts as a strip: how long, how fuelled, and the gap. Tap one for its food.
function fwPartsHTML(w, G, card){
  let h = '<div class="fp"><div class="fp-s" role="tablist" aria-label="Parts of this workout">';
  G.forEach((x, i) => {
    if(i){ const gap = Math.max(0, x.p.s - G[i - 1].p.e); h += '<span class="fp-gap">' + (gap >= 72e6 ? 'next day' : fmtMins(gap / 60000)) + '</span>'; }
    h += '<button type="button" role="tab" data-fp="' + i + '" aria-selected="' + (i === G.length - 1) + '" style="--c:' + fuelCol(x.m.score) + ';flex-grow:' + trPartMin(x.p) + '"><b>' + x.m.score + '</b><i></i><small>' + trHM(x.p.s) + '\u2013' + trHM(x.p.e) + '</small></button>';
  });
  return h + '</div>' + G.map((x, i) => '<div class="fp-b" role="tabpanel"' + (i === G.length - 1 ? '' : ' hidden') + '>' + card(x, i) + '</div>').join('') + '</div>';
}
document.addEventListener('click', ev => {
  const b = ev.target.closest && ev.target.closest('[data-fp]'); if(!b) return;
  const box = b.closest('.fp'), n = Number(b.dataset.fp);
  box.querySelectorAll('[data-fp]').forEach((x, i) => x.setAttribute('aria-selected', String(i === n)));
  box.querySelectorAll('.fp-b').forEach((x, i) => { x.hidden = i !== n; }); try{ tick(); }catch(e){}
});

/* ---------- the times of each part ---------- */
function trSetPartTimes(id, list){
  const w = trLoadW(id), P = trParts(w); if(!P) return {ok: false, why: 'Workout not found.'};
  const out = []; let prev = 0;
  for(let i = 0; i < P.length; i++){
    const s = trTimeOn(P[i].s, list[i][0]); let e = trTimeOn(P[i].s, list[i][1]);
    if(s == null || e == null) return {ok: false, why: 'Pick every time.'};
    if(e <= s) e += 864e5;
    if(e - s > 6 * 3600e3) return {ok: false, why: 'Part ' + (i + 1) + ' would be over 6 hours. Check the times.'};
    if(e > Date.now() + 60000) return {ok: false, why: 'A finish time is in the future.'};
    if(s < prev) return {ok: false, why: 'Part ' + (i + 1) + ' starts before part ' + i + ' finished.'};
    out.push(Object.assign({}, P[i], {s, e})); prev = e;
  }
  w.parts = out; w.start = out[0].s; w.end = out[out.length - 1].e; trSave(TR_W + id, w);
  const row = trIdxRow(w); trSave(TR_IDX, trIdx().map(x => x.id === id ? row : x).sort((p, q) => p.s - q.s));
  trUsageCache = null; try{ dataEpoch++; scoreEpoch++; }catch(e){}
  try{ renderDay(); }catch(e){}
  return {ok: true, mins: row.m};
}
function trPartTimesHTML(w){
  return '<div class="tr-card tr-times tr-ptimes" id="tr-times">' + trParts(w).map((p, i) => '<div class="tr-pt"><b>Part ' + (i + 1) + (p.en ? '<small>' + TR_ENERGY[p.en - 1] + '</small>' : '') + '</b><label><span>Started</span><input type="time" data-pts="' + i + '" value="' + trHM(p.s) + '"></label><label><span>Finished</span><input type="time" data-pte="' + i + '" value="' + trHM(p.e) + '"></label></div>').join('') +
    '<button class="tr-pill solid" id="tr-t-save">Save times</button><div class="tr-t-err" id="tr-t-err"></div></div>';
}
