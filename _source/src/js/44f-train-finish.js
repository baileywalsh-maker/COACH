/* ---------- v173: pre-workout sheet, finish review (energy + missed), PB check after ---------- */
const TR_ENERGY = ['Drained', 'Low', 'OK', 'Good', 'Great'];
const TR_WHY = ['Out of time', 'Tired', 'Pain', 'Kit busy', 'On purpose'];

// Right after Start: what did you eat before this? Food added here is tagged to the workout.
function trPreAsk(id){
  const a = trActive(); if(!a || a.id !== id) return;
  const box = document.getElementById('tr-rev-body'); if(!box) return;
  box.innerHTML = '<div class="sheet-title">Before you lift</div>' + trPreCard(a) +
    '<button class="save-btn" id="tr-pre-go">Start lifting</button>';
  box.querySelector('#tr-addpre').onclick = () => { trPreFor = a.id; closeSheet('tr-rev-backdrop'); setTimeout(() => openSheet('add-backdrop'), HANDOFF); };
  box.querySelector('#tr-pre-go').onclick = () => closeSheet('tr-rev-backdrop');
  openSheet('tr-rev-backdrop');
}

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
function trMissPenalty(w){
  const m = w.missed || [], sets = m.reduce((n, x) => n + (x.sets || 0), 0), ex = m.filter(x => x.all).length;
  if(!sets || !w.plan) return {pen: 0, sets: 0, ex: 0};
  return {pen: Math.min(5, Math.round(sets / w.plan * 6 * 10) / 10), sets, ex};
}

function trReviewOpen(a){
  const box = document.getElementById('tr-rev-body'); if(!box) return;
  const miss = trMissedOf(a), rv = {energy: 0, why: {}};
  // v175: the first-time PB question is part of this one sheet (it used to be a
  // second sheet; closing that one left the workout running).
  const names = [...new Set(a.ex.filter(e => e.sets.some(s => s.done)).map(e => e.n))];
  let pbRows = [];
  try{ pbRows = names.filter(trGymNeeds).map(n => { const rec = trBestSetEver(n); return {n, rec, mach: trMachineLike(n), how: rec ? 'same' : 'today'}; }); }catch(e){ pbRows = []; }
  const ask = pbRows.filter(r => r.rec);
  const st = trWorkoutStats({ex: a.ex.map(e => ({n: e.n, sets: e.sets.filter(s => s.done)}))});
  const mins = Math.max(1, Math.round((Date.now() - (a.start || Date.now())) / 60000));
  let h = '<div class="tr-rv-top"><div class="tr-rv-k">Workout done</div><div class="tr-rv-t">' + esc(a.name || 'Workout') + '</div>' +
    '<div class="tr-rv-stats"><span><b>' + st.sets + '</b>sets</span><span><b>' + fmtK(st.vol) + '</b>kg</span><span><b>' + mins + '</b>min</span></div></div>';
  h += '<div class="section-title">HOW WAS YOUR ENERGY?</div><div class="tr-en">' + TR_ENERGY.map((t, i) => '<button class="tr-en-b e' + (i + 1) + '" data-en="' + (i + 1) + '"><b>' + (i + 1) + '</b><small>' + t + '</small></button>').join('') + '</div>';
  if(miss.list.length){
    h += '<div class="section-title">MISSED · WHY?</div>';
    h += miss.list.map((m, i) => '<div class="tr-card tr-miss" data-mi="' + i + '"><div class="tr-row"><span>' + esc(m.n) + '</span><span class="tr-mini">' +
      (m.all ? 'skipped' : m.sets + ' set' + (m.sets === 1 ? '' : 's') + ' missed') + '</span></div><div class="tr-why">' +
      TR_WHY.map(w => '<button class="tr-why-b">' + w + '</button>').join('') + '</div></div>').join('');
  }
  if(ask.length){
    const dd = d => d ? asDate(d).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'}) : '';
    h += '<div class="section-title">FIRST TIME IN COACH · YOUR PB?</div>';
    h += ask.map((r, i) => '<div class="tr-card tr-pbq" data-pq="' + i + '"><div class="tr-row"><span>' + esc(r.n) + '</span><span class="tr-mini">' + fmtKg(r.rec.kg || 0) + ' kg × ' + r.rec.reps +
      ' · ' + dd(r.rec.d) + (r.mach ? ' · maybe another gym' : '') + '</span></div><div class="rx-seg rx-yn"><button data-pqh="same" class="yes on">Yes, that\'s my PB</button><button data-pqh="today" class="no">No, today sets it</button></div></div>').join('');
  }
  h += '<button class="save-btn tr-rv-save" id="tr-rev-save">Save workout</button><button class="tr-ghost" id="tr-rev-back">Keep going</button>';
  box.innerHTML = h;
  box.querySelectorAll('.tr-en-b').forEach(b => b.onclick = () => {
    rv.energy = Number(b.dataset.en); box.querySelectorAll('.tr-en-b').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){}
  });
  box.querySelectorAll('.tr-miss').forEach(c => { const m = miss.list[Number(c.dataset.mi)];
    c.querySelectorAll('.tr-why-b').forEach(b => b.onclick = () => {
      const on = !b.classList.contains('on'); c.querySelectorAll('.tr-why-b').forEach(x => x.classList.remove('on'));
      if(on){ b.classList.add('on'); rv.why[m.n] = b.textContent; } else delete rv.why[m.n];
      try{ tick(); }catch(e){}
    }); });
  box.querySelectorAll('.tr-pbq').forEach(c => { const r = ask[Number(c.dataset.pq)];
    c.querySelectorAll('[data-pqh]').forEach(b => b.onclick = () => { r.how = b.dataset.pqh; c.querySelectorAll('[data-pqh]').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){} }); });
  box.querySelector('#tr-rev-back').onclick = () => closeSheet('tr-rev-backdrop');
  box.querySelector('#tr-rev-save').onclick = () => {
    const btn = box.querySelector('#tr-rev-save'); if(btn.disabled) return; btn.disabled = true;
    try{ if(pbRows.length) trGymCommit(pbRows); }catch(e){}
    rv.delay = HANDOFF;
    let ok = false;
    try{ ok = trFinishSave(rv) !== false; }catch(e){ ok = false; }
    // Whatever happened above, the workout must not stay running: save it plainly.
    if(trActive()){ try{ trFinishSave({energy: rv.energy, why: rv.why, delay: HANDOFF, plain: true}); }catch(e){} }
    closeSheet('tr-rev-backdrop');
  };
  openSheet('tr-rev-backdrop');
}

// Finish screen + history: energy, missed (with reasons), pre-workout food.
function trReviewHTML(w){
  let h = '';
  if(w.energy) h += '<div class="section-title">ENERGY</div><div class="tr-card"><div class="tr-row"><span>How it felt</span><span><b>' + TR_ENERGY[w.energy - 1] + '</b> <span class="tr-mini">' + w.energy + '/5</span></span></div></div>';
  if(w.missed && w.missed.length) h += '<div class="section-title">MISSED</div><div class="tr-card">' + w.missed.map(m => '<div class="tr-row"><span>' + esc(m.n) +
    '</span><span>' + (m.all ? 'skipped' : m.sets + ' set' + (m.sets === 1 ? '' : 's')) + (m.why ? ' <span class="tr-mini">· ' + esc(m.why) + '</span>' : '') + '</span></div>').join('') + '</div>';
  if(w.pre && w.pre.length){
    const k = w.pre.reduce((n, f) => n + (f.kcal || 0), 0), c = w.pre.reduce((n, f) => n + (f.carbs || 0), 0), p = w.pre.reduce((n, f) => n + (f.protein || 0), 0);
    h += '<div class="section-title">PRE-WORKOUT</div><div class="tr-card">' + w.pre.map(f => '<div class="tr-pre-f"><span>' + esc(f.name) + '</span><span>' +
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
