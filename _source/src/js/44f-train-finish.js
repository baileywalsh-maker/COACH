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
  let h = '<div class="sheet-title">How was it?</div>';
  h += '<div class="section-title">ENERGY</div><div class="tr-en">' + TR_ENERGY.map((t, i) => '<button class="tr-en-b" data-en="' + (i + 1) + '"><b>' + (i + 1) + '</b><small>' + t + '</small></button>').join('') + '</div>';
  if(miss.list.length){
    h += '<div class="section-title">MISSED · WHY?</div>';
    h += miss.list.map((m, i) => '<div class="tr-card tr-miss" data-mi="' + i + '"><div class="tr-row"><span>' + esc(m.n) + '</span><span class="tr-mini">' +
      (m.all ? 'skipped' : m.sets + ' set' + (m.sets === 1 ? '' : 's')) + '</span></div><div class="tr-why">' +
      TR_WHY.map(w => '<button class="tr-why-b">' + w + '</button>').join('') + '</div></div>').join('');
    h += '<div class="tr-mini">Missed sets lower the session score.</div>';
  }
  h += '<button class="save-btn" id="tr-rev-save">Save workout</button><button class="tr-ghost" id="tr-rev-back">Keep going</button>';
  box.innerHTML = h;
  box.querySelectorAll('.tr-en-b').forEach(b => b.onclick = () => {
    rv.energy = Number(b.dataset.en); box.querySelectorAll('.tr-en-b').forEach(x => x.classList.toggle('on', x === b));
  });
  box.querySelectorAll('.tr-miss').forEach(c => { const m = miss.list[Number(c.dataset.mi)];
    c.querySelectorAll('.tr-why-b').forEach(b => b.onclick = () => {
      const on = !b.classList.contains('on'); c.querySelectorAll('.tr-why-b').forEach(x => x.classList.remove('on'));
      if(on){ b.classList.add('on'); rv.why[m.n] = b.textContent; } else delete rv.why[m.n];
    }); });
  box.querySelector('#tr-rev-back').onclick = () => closeSheet('tr-rev-backdrop');
  box.querySelector('#tr-rev-save').onclick = () => {
    closeSheet('tr-rev-backdrop');
    const names = [...new Set(a.ex.filter(e => e.sets.some(s => s.done)).map(e => e.n))];
    // PB check for first-timers comes now, before saving (so "first time here" is still true).
    setTimeout(() => trGymAsk(names, () => setTimeout(() => trFinishSave(rv), HANDOFF)), HANDOFF);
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
