/* ---------- v173: pre-workout sheet, finish review (energy + missed), PB check after ---------- */
const TR_ENERGY = ['Drained', 'Low', 'OK', 'Good', 'Great'];
const TR_WHY = ['Out of time', 'Tired', 'Pain', 'Kit busy', 'On purpose'];

// Work sets planned vs ticked, and which exercises came up short.
function trMissedOf(a){
  let plan = 0; const list = [];
  (a.ex || []).forEach(e => {
    const work = (e.sets || []).filter(s => s.t !== 'w');
    const miss = work.filter(s => !s.done).length;
    plan += work.length;
    if(miss) list.push({n: e.n, sets: miss, all: work.length > 0 && miss === work.length});
  });
  return {plan, list};
}

/* v189: changes made during a session (exercises added, removed or swapped, sets added or
   deleted, order, rest, supersets) can be saved back to the routine at the review. */
function trRoutineOf(a){ if(!a || !a.rt) return null; return trJSON(TR_RT, []).find(r => r.id === a.rt) || null; }
function trRoutineDiff(a, r){
  const out = [];
  const rn = r.ex.map(e => e.n), an = a.ex.map(e => e.n);
  an.forEach(n => { if(rn.indexOf(n) < 0) out.push('Added ' + n); });
  rn.forEach(n => { if(an.indexOf(n) < 0) out.push('Took out ' + n); });
  a.ex.forEach(e => { const o = r.ex.find(q => q.n === e.n); if(!o) return;
    const was = Math.max(1, o.sets || 3), now = e.sets.length;
    if(now !== was) out.push(e.n + ': ' + was + ' → ' + now + ' sets');
    const rr = o.rest != null ? o.rest : null, ar = e.rest != null ? e.rest : null;
    if(rr !== ar && ar !== null) out.push(e.n + ': rest ' + (ar ? fmtDur(ar) : 'off'));
  });
  const same = an.filter(n => rn.indexOf(n) >= 0), sameR = rn.filter(n => an.indexOf(n) >= 0);
  if(same.join('|') !== sameR.join('|')) out.push('New order');
  const ssA = a.ex.map(e => e.ss || '').join('|'), ssR = an.map(n => { const o = r.ex.find(q => q.n === n); return o ? (o.ss || '') : ''; }).join('|');
  if(ssA !== ssR && (a.ex.some(e => e.ss) || r.ex.some(e => e.ss))) out.push('Supersets changed');
  return out;
}
function trRoutineFromSession(a, r){
  return a.ex.map(e => { const o = (r && r.ex.find(q => q.n === e.n)) || {};
    const n = Object.assign({}, o, {n: e.n, sets: Math.max(1, e.sets.length)});
    if(e.rest != null) n.rest = e.rest; else delete n.rest;
    if(e.ss) n.ss = e.ss; else delete n.ss;
    return n; });
}
function trRoutineApply(a, how){
  if(how === 'update'){ const rts = trJSON(TR_RT, []); const r = rts.find(q => q.id === a.rt); if(!r) return false;
    r.ex = trRoutineFromSession(a, r); trSave(TR_RT, rts); return true; }
  if(how === 'new'){ const rts = trJSON(TR_RT, []); const id = trUid();
    rts.push({id, name: String(a.name || 'Routine').slice(0, 40), ex: trRoutineFromSession(a, null)}); trSave(TR_RT, rts); return id; }
  return false;
}
function trReviewOpen(a){
  const box = document.getElementById('tr-rev-body'); if(!box) return;
  const miss = trMissedOf(a), rv = {energy: 0, why: Object.assign({}, a.why)};   // v251: reasons given before stand unless you change them
  // v175: the first-time PB question is part of this one sheet (it used to be a
  // second sheet; closing that one left the workout running).
  const names = [...new Set(a.ex.filter(e => e.sets.some(s => s.done)).map(e => e.n))];
  let pbRows = [];
  try{ pbRows = names.filter(trGymNeeds).map(n => { const rec = trBestSetEver(n); return {n, rec, mach: trMachineLike(n), how: rec ? 'same' : 'today'}; }); }catch(e){ pbRows = []; }
  const ask = pbRows.filter(r => r.rec);
  const st = trWorkoutStats({ex: a.ex.map(e => ({n: e.n, sets: e.sets.filter(s => s.done)}))});
  const endG = trEndGuess(a), before = a.cont ? a.parts.reduce((n, p) => n + p.e - p.s, 0) : 0, mins = Math.max(1, Math.round((before + endG - (a.start || Date.now())) / 60000)), lastAt = trLastSetAt(a);
  let h = '<div class="tr-rv-top"><div class="tr-rv-k">Session done</div><div class="tr-rv-t">' + esc(a.name || 'Workout') + '</div>' +
    '<div class="tr-rv-stats"><span><b>' + st.sets + '</b>sets</span><span><b>' + fmtK(st.vol) + '</b>kg</span><span><b>' + mins + '</b>min</span></div></div>';
  // v191: when it finished (suggested from your last set if it was left running).
  h += '<div class="section-title">Finished at</div><div class="tr-card tr-times"><label><span>Finished</span><input type="time" id="tr-rv-end" value="' + trHM(endG) + '"></label>' +
    '<span class="tr-mini">' + (a.cont ? 'Picked up ' : 'Started ') + trHM(a.start) + (lastAt ? ' · last set ' + trHM(lastAt) : '') + '</span></div>';
  h += '<div class="section-title">' + (a.cont ? 'How did this part feel?' : 'How did it feel?') + '</div><div class="tr-en">' + TR_ENERGY.map((t, i) => '<button class="tr-en-b e' + (i + 1) + '" data-en="' + (i + 1) + '"><b>' + (i + 1) + '</b><small>' + t + '</small></button>').join('') + '</div>';
  // v252: teaches the Fuel Gauge what sits well. Optional, like the energy rating.
  h += '<div class="section-title">How was your stomach?</div>' + rdGutChips(null, 'data-gut');
  if(miss.list.length){
    h += '<div class="section-title">Anything missed? Why?</div>';
    h += miss.list.map((m, i) => '<div class="tr-card tr-miss" data-mi="' + i + '"><div class="tr-row"><span>' + esc(m.n) + '</span><span class="tr-mini">' +
      (m.all ? 'skipped' : m.sets + ' set' + (m.sets === 1 ? '' : 's') + ' missed') + '</span></div><div class="tr-why">' +
      TR_WHY.map(w => '<button class="tr-why-b' + (rv.why[m.n] === w ? ' on' : '') + '">' + w + '</button>').join('') + '</div></div>').join('');
  }
  if(ask.length){
    const dd = d => d ? asDate(d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) : '';
    h += '<div class="section-title">First time here: is this your best?</div>';
    h += ask.map((r, i) => '<div class="tr-card tr-pbq" data-pq="' + i + '"><div class="tr-row"><span>' + esc(r.n) + '</span><span class="tr-mini">' + fmtKg(r.rec.kg || 0) + ' kg × ' + r.rec.reps +
      ' · ' + dd(r.rec.d) + (r.mach ? ' · maybe another gym' : '') + '</span></div><div class="rx-seg rx-yn"><button data-pqh="same" class="yes on">Yes, that\'s my best</button><button data-pqh="today" class="no">No, today counts</button></div></div>').join('');
  }
  // v189: save session changes back to the routine (or keep this session as a new routine).
  const rt = trRoutineOf(a), diff = rt ? trRoutineDiff(a, rt) : [];
  rv.rt = null;
  if(rt && diff.length){
    h += '<div class="section-title">Save changes to ' + esc(rt.name) + '?</div><div class="tr-card tr-rtq"><ul class="tr-rtq-l">' + diff.slice(0, 6).map(d => '<li>' + esc(d) + '</li>').join('') +
      (diff.length > 6 ? '<li>and ' + (diff.length - 6) + ' more</li>' : '') + '</ul><div class="rx-seg rx-yn"><button data-rtq="update" class="yes">Update ' + esc(rt.name) + '</button><button data-rtq="keep" class="no">Just this once</button></div></div>';
  } else if(!rt && a.ex.length >= 2){
    h += '<div class="section-title">Keep this as a routine?</div><div class="tr-card tr-rtq"><div class="tr-rtq-p">' + a.ex.length + ' exercises, so you can start it again in one tap.</div>' +
      '<div class="rx-seg rx-yn"><button data-rtq="new" class="yes">Save as a routine</button><button data-rtq="keep" class="no">No thanks</button></div></div>';
  }
  h += '<button class="save-btn tr-rv-save" id="tr-rev-save">Save workout</button><button class="tr-ghost" id="tr-rev-back">Keep going</button>';
  box.innerHTML = h;
  box.querySelectorAll('.tr-en-b').forEach(b => b.onclick = () => {
    rv.energy = Number(b.dataset.en); box.querySelectorAll('.tr-en-b').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){}
  });
  box.querySelectorAll('[data-gut]').forEach(b => b.onclick = () => { rv.gut = rdGutPick(rv.gut, b.dataset.gut); box.querySelectorAll('[data-gut]').forEach(x => x.classList.toggle('on', rv.gut.indexOf(x.dataset.gut) >= 0)); try{ tick(); }catch(e){} });
  box.querySelectorAll('.tr-miss').forEach(c => { const m = miss.list[Number(c.dataset.mi)];
    c.querySelectorAll('.tr-why-b').forEach(b => b.onclick = () => {
      const on = !b.classList.contains('on'); c.querySelectorAll('.tr-why-b').forEach(x => x.classList.remove('on'));
      if(on){ b.classList.add('on'); rv.why[m.n] = b.textContent; } else delete rv.why[m.n];
      try{ tick(); }catch(e){}
    }); });
  box.querySelectorAll('.tr-pbq').forEach(c => { const r = ask[Number(c.dataset.pq)];
    c.querySelectorAll('[data-pqh]').forEach(b => b.onclick = () => { r.how = b.dataset.pqh; c.querySelectorAll('[data-pqh]').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){} }); });
  box.querySelectorAll('[data-rtq]').forEach(b => b.onclick = () => { rv.rt = b.dataset.rtq; box.querySelectorAll('[data-rtq]').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){} });
  box.querySelector('#tr-rev-back').onclick = () => closeSheet('tr-rev-backdrop');
  box.querySelector('#tr-rev-save').onclick = () => {
    const btn = box.querySelector('#tr-rev-save'); if(btn.disabled) return; btn.disabled = true;
    try{ if(pbRows.length) trGymCommit(pbRows); }catch(e){}
    try{ const cur = trActive(); if(cur && (rv.rt === 'update' || rv.rt === 'new')){ const got = trRoutineApply(cur, rv.rt); if(got) setTimeout(() => { try{ showToast(rv.rt === 'new' ? 'Saved as a routine' : 'Routine updated'); }catch(e){} }, HANDOFF * 3); } }catch(e){}
    try{ const v = box.querySelector('#tr-rv-end').value; let e = trTimeOn(a.start, v); if(e != null){ if(e <= a.start) e += 864e5; if(e - a.start <= 6 * 3600e3) rv.end = e; } }catch(e){}
    rv.delay = HANDOFF;
    try{ trFinishSave(rv); }catch(e){}
    // Whatever happened above, the workout must not stay running: save it plainly.
    if(trActive()){ try{ trFinishSave({energy: rv.energy, gut: rv.gut, why: rv.why, end: rv.end, delay: HANDOFF, plain: true}); }catch(e){} }
    closeSheet('tr-rev-backdrop');
  };
  openSheet('tr-rev-backdrop');
}

// Finish screen + history: energy, missed (with reasons), pre-workout food.
function trReviewHTML(w){
  let h = '';
  if(w.energy) h += '<div class="section-title">How it felt</div><div class="tr-card"><div class="tr-row"><span>How it felt</span><span><b>' + TR_ENERGY[w.energy - 1] + '</b> <span class="tr-mini">' + w.energy + '/5</span></span></div></div>';
  if(w.missed && w.missed.length) h += '<div class="section-title">Missed</div><div class="tr-card">' + w.missed.map(m => '<div class="tr-row"><span>' + esc(m.n) +
    '</span><span>' + (m.all ? 'skipped' : m.sets + ' set' + (m.sets === 1 ? '' : 's')) + (m.why ? ' <span class="tr-mini">· ' + esc(m.why) + '</span>' : '') + '</span></div>').join('') + '</div>';
  if(w.start && w.id) try{ h += rdGutHTML(w); }catch(e){}
  // v216: every finished workout shows its Fuel Gauge, worked out live from the food log.
  if(w.fuel || (w.start && !(w.pre && w.pre.length))){ try{ h += trFuelReviewHTML(w); }catch(e){} }
  else if(w.pre && w.pre.length){
    const k = w.pre.reduce((n, f) => n + (f.kcal || 0), 0), c = w.pre.reduce((n, f) => n + (f.carbs || 0), 0), p = w.pre.reduce((n, f) => n + (f.protein || 0), 0);
    h += '<div class="section-title">Before you lifted</div><div class="tr-card">' + w.pre.map(f => '<div class="tr-pre-f"><span>' + esc(f.name) + '</span><span>' +
      (f.at ? new Date(f.at).toLocaleTimeString('en-GB', {hour: '2-digit', minute: '2-digit'}) : '') + '</span></div>').join('') +
      '<div class="tr-pre-m"><span><b>' + fmt0(c) + ' g</b> carbs</span><span><b>' + fmt0(p) + ' g</b> protein</span><span><b>' + fmtK(k) + '</b> kcal</span></div></div>';
  }
  return h;
}

/* ---------- v175: PB badges ---------- */
const TR_STAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.4l1.95 3.95 4.35.63-3.15 3.07.74 4.33L8 11.33l-3.89 2.05.74-4.33L1.7 5.98l4.35-.63z"/></svg>';
const TR_PB_DOT = '<span class="pb-dot">' + TR_STAR + '</span>';
function trPBBadge(){ return '<span class="pb-b">' + TR_STAR + 'PB</span>'; }
function trPBToast(n, s, x){
  try{
    const old = document.getElementById('pb-toast'); if(old) old.remove();
    const el = document.createElement('div'); el.id = 'pb-toast'; el.className = 'pb-toast';
    el.innerHTML = '<span class="pb-toast-i">' + TR_STAR + '</span><span class="pb-toast-t"><small>New PB</small><b>' + esc(n) + '</b></span><span class="pb-toast-v">' + esc(trFmtSet(s, x)) + '</span>';
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add('on'));
    setTimeout(() => { el.classList.remove('on'); setTimeout(() => el.remove(), 400); }, 2600);
  }catch(e){}
}
