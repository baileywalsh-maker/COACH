/* ============================== v231 ==============================
   1. Morning check-in (sleep, energy, mood, soreness): key `coachcheckin`, by date.
   2. Charts of anything: any nutrient's daily trend over 4 / 12 / 52 weeks with the target line.
   3. Fill my gaps: in Day wrapped, 2 or 3 foods that would top up what the day is short on.
   4. Quick text logging: "2 eggs, toast and a coffee" -> a confirm list. Nothing is added unconfirmed.
   Everything here only reads existing data, except the check-in (a new key, backward compatible).
=================================================================== */

const V231_I = {
  kb: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="6" width="19" height="12" rx="3"/><path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17 10h.01M7 14h10"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1 1 2-2M3.5 12l1 1 2-2M3.5 18l1 1 2-2"/></svg>',
  bar: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 20V12M12 20V5M19 20V9"/></svg>',
  down: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>'
};
/* ---------------------------- 1. morning check-in ---------------------------- */
// {"2026-12-20": {bed:"23:00", wake:"06:45", sleepH:7.8, energy:4, mood:3, sore:2, u:<ms>}}  (every field optional)
const CI_KEY = 'coachcheckin';
function ciAll(){
  let o = null; try{ o = JSON.parse(CS.getItem(CI_KEY) || 'null'); }catch(e){}
  return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
}
function ciGet(ds){ const v = ciAll()[ds]; return v && typeof v === 'object' ? v : null; }
function ciSave(ds, patch){
  const all = ciAll();
  const cur = Object.assign({}, all[ds] || {}, patch);
  if(cur.bed && cur.wake) cur.sleepH = ciHours(cur.bed, cur.wake);
  cur.u = Date.now();
  all[ds] = cur;
  const keys = Object.keys(all).sort();
  if(keys.length > 800) keys.slice(0, keys.length - 800).forEach(k => { delete all[k]; });
  lsSet(CI_KEY, JSON.stringify(all));
  try{ dataEpoch++; }catch(e){}
  return cur;
}
function ciMin(hm){ const p = String(hm || '').split(':').map(Number); return (p[0] || 0) * 60 + (p[1] || 0); }
function ciHM(min){ min = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
// Bed at 23:00, up at 06:45 = 7.75 h. Waking before bedtime means the next morning.
function ciHours(bed, wake){
  let d = ciMin(wake) - ciMin(bed); if(d <= 0) d += 1440;
  return Math.round(d / 60 * 100) / 100;
}
function ciHoursText(h){ const m = Math.round(h * 60); return Math.floor(m / 60) + 'h' + (m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''); }
const CI_FACES = {energy: ['Flat', 'Low', 'OK', 'Good', 'Charged'], mood: ['Low', 'Down', 'OK', 'Good', 'Great'], sore: ['None', 'Light', 'Some', 'Sore', 'Wrecked']};
function ciRow(k, label, v){
  return '<div class="ci-row"><span class="ci-l">' + label + '</span><div class="ci-dots" data-ci="' + k + '">' +
    [1, 2, 3, 4, 5].map(n => '<button type="button" class="ci-d' + (v === n ? ' on' : '') + '" data-v="' + n + '" aria-label="' + label + ' ' + CI_FACES[k][n - 1] + '">' + n + '</button>').join('') + '</div>' +
    '<em class="ci-w">' + (v ? CI_FACES[k][v - 1] : '') + '</em></div>';
}
function ciCardHTML(ds){
  const c = ciGet(ds) || {};
  let last = null; try{ const ks = Object.keys(ciAll()).filter(x => x < ds).sort(); last = ks.length ? ciAll()[ks[ks.length - 1]] : null; }catch(e){}
  const bed = c.bed || (last && last.bed) || '23:00', wake = c.wake || (last && last.wake) || '07:00';
  const sleepNow = c.sleepH != null;
  return '<div class="ln-card ln-rise ci-card" style="--d:2" id="ci-card" data-ds="' + ds + '">' +
    '<div class="ln-lab">Check-in<span>10 seconds, skip any</span></div>' +
    '<div class="ci-sleep"><div class="ci-t"><span>Slept</span><div class="ci-st"><button type="button" data-cib="-15" aria-label="Earlier bedtime">\u2212</button><b id="ci-bed" data-v="' + bed + '">' + bed + '</b><button type="button" data-cib="15" aria-label="Later bedtime">+</button></div></div>' +
    '<div class="ci-t"><span>Woke</span><div class="ci-st"><button type="button" data-ciw="-15" aria-label="Earlier wake">\u2212</button><b id="ci-wake" data-v="' + wake + '">' + wake + '</b><button type="button" data-ciw="15" aria-label="Later wake">+</button></div></div>' +
    '<div class="ci-tot' + (sleepNow ? ' on' : '') + '" id="ci-tot">' + (sleepNow ? ciHoursText(c.sleepH) : 'tap to set') + '</div></div>' +
    ciRow('energy', 'Energy', c.energy) + ciRow('mood', 'Mood', c.mood) + ciRow('sore', 'Soreness', c.sore) + '</div>';
}
function ciWire(root){
  const card = root.querySelector('#ci-card'); if(!card) return;
  const ds = card.dataset.ds;
  const upd = () => {
    const bed = card.querySelector('#ci-bed').dataset.v, wake = card.querySelector('#ci-wake').dataset.v;
    const c = ciSave(ds, {bed: bed, wake: wake});
    const t = card.querySelector('#ci-tot'); t.textContent = ciHoursText(c.sleepH); t.classList.add('on');
  };
  card.querySelectorAll('[data-cib],[data-ciw]').forEach(b => b.onclick = () => {
    const el = card.querySelector(b.hasAttribute('data-cib') ? '#ci-bed' : '#ci-wake');
    const step = Number(b.getAttribute('data-cib') || b.getAttribute('data-ciw'));
    el.dataset.v = ciHM(ciMin(el.dataset.v) + step); el.textContent = el.dataset.v;
    try{ buzz('tap'); }catch(e){}
    upd();
  });
  card.querySelectorAll('.ci-dots').forEach(row => row.querySelectorAll('.ci-d').forEach(b => b.onclick = () => {
    const k = row.dataset.ci, v = Number(b.dataset.v), cur = (ciGet(ds) || {})[k];
    const nv = cur === v ? null : v;              // tap the same one again to clear it
    const patch = {}; patch[k] = nv;
    const all = ciAll(); const rec = Object.assign({}, all[ds] || {}); if(nv == null){ delete rec[k]; all[ds] = rec; lsSet(CI_KEY, JSON.stringify(all)); } else ciSave(ds, patch);
    row.querySelectorAll('.ci-d').forEach(x => x.classList.toggle('on', Number(x.dataset.v) === nv));
    row.parentNode.querySelector('.ci-w').textContent = nv ? CI_FACES[k][nv - 1] : '';
    try{ buzz('tap'); sfx('tap'); }catch(e){}
  }));
}
(function(){
  const base = lnMorning;
  lnMorning = function(){
    const r = base.apply(this, arguments);
    try{
      const w = document.querySelector('#ln-in .ln-weigh'); if(!w || document.getElementById('ci-card')) return r;
      w.insertAdjacentHTML('afterend', ciCardHTML(todayYMD()));
      ciWire(document.getElementById('ln-in'));
    }catch(e){}
    return r;
  };
})();

// Insights: the last fortnight of sleep and how energy followed.
function ciInsightsHTML(){
  const all = ciAll(), days = Object.keys(all).sort().slice(-14);
  const rows = days.map(d => Object.assign({d: d}, all[d]));
  const withSleep = rows.filter(r => r.sleepH > 0), withEn = rows.filter(r => r.energy > 0);
  if(rows.length < 2) return '<div class="dt-card ci-ins"><div class="dt-h"><span class="t">Sleep and energy</span><span class="s">' + (rows.length ? '1 check-in' : 'nothing yet') + '</span></div>' +
    '<div class="dt-empty">A few taps after your weigh-in on the morning page, and this fills in.</div></div>';
  const avg = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : null;
  const aS = avg(withSleep.map(r => r.sleepH)), aE = avg(withEn.map(r => r.energy));
  const W = 320, H = 70, n = rows.length, bw = Math.min(16, (W - 8) / n - 3);
  const maxH = 10;
  const bars = rows.map((r, i) => {
    const x = 4 + i * ((W - 8) / n) + 1.5, h = r.sleepH > 0 ? Math.max(3, Math.min(1, r.sleepH / maxH) * (H - 12)) : 0;
    const col = !(r.sleepH > 0) ? 'transparent' : r.sleepH >= 7 ? 'var(--accent)' : r.sleepH >= 6 ? 'var(--caution)' : 'var(--danger)';
    return '<rect x="' + x.toFixed(1) + '" y="' + (H - 6 - h).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + h.toFixed(1) + '" rx="3" fill="' + col + '" opacity=".9"/>';
  }).join('');
  const y7 = H - 6 - (7 / maxH) * (H - 12);
  let link = '';
  const both = rows.filter(r => r.sleepH > 0 && r.energy > 0), good = both.filter(r => r.sleepH >= 7), short = both.filter(r => r.sleepH < 7);
  if(good.length >= 3 && short.length >= 3){
    const g = avg(good.map(r => r.energy)), s = avg(short.map(r => r.energy));
    link = '<div class="ci-link">Energy <b>' + g.toFixed(1) + '</b> after 7 h or more, <b>' + s.toFixed(1) + '</b> after less (' + good.length + ' and ' + short.length + ' mornings).</div>';
  } else if(both.length) link = '<div class="ci-link dim">The link between sleep and energy shows once there are 3 mornings each side of 7 h.</div>';
  return '<div class="dt-card ci-ins"><div class="dt-h"><span class="t">Sleep and energy</span><span class="s">last ' + n + ' check-ins</span></div>' +
    '<div class="dt-stats">' + (aS != null ? '<div><b>' + ciHoursText(aS) + '</b><span>average sleep</span></div>' : '') +
    (aE != null ? '<div><b>' + aE.toFixed(1) + '<span style="font-size:11px;color:var(--text3)"> / 5</span></b><span>average energy</span></div>' : '') + '</div>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:' + H + 'px;display:block" preserveAspectRatio="none" aria-hidden="true"><line x1="4" x2="' + (W - 4) + '" y1="' + y7.toFixed(1) + '" y2="' + y7.toFixed(1) + '" stroke="var(--border)" stroke-dasharray="3 4"/>' + bars + '</svg>' +
    '<div class="dt-legend"><span><i style="background:var(--accent)"></i>7 h or more</span><span><i style="background:var(--caution)"></i>6 to 7 h</span><span><i style="background:var(--danger)"></i>under 6 h</span></div>' + link + '</div>';
}

/* ---------------------------- 2. charts of anything ---------------------------- */
const CH_CACHE = {};
let chState = {k: 'protein', w: 12};
function chReader(k){
  if(k === 'kcal' || k === 'protein' || k === 'carbs' || k === 'fat') return es => es.reduce((s, e) => s + (Number(e[k]) || 0), 0);
  let m = null; try{ m = microTargetsFor([], new Date()).filter(x => x.k === k)[0] || null; }catch(e){}
  return es => {
    let t = 0, any = false;
    es.forEach(e => { const v = m ? microValue(m, e) : (e.micros ? e.micros[k] : undefined); if(v != null && isFinite(v)){ t += Number(v); any = true; } });
    return any ? t : null;
  };
}
// Days with nothing logged are left out, never drawn as zero. Built in small slices so a tap is never held up.
function chSeries(k, weeks){
  const key = k + '|' + weeks + '|' + (typeof dataEpoch !== 'undefined' ? dataEpoch : 0) + '|' + todayYMD();
  if(CH_CACHE[key]) return Promise.resolve(CH_CACHE[key]);
  return new Promise(res => {
    const read = chReader(k), n = weeks * 7, today = new Date(); today.setHours(0, 0, 0, 0);
    const out = []; let i = n - 1;
    const step = () => {
      const end = performance.now() + 10;
      while(i >= 0){
        const d = addDays(today, -i); i--;
        let es = []; try{ es = loadEntriesRO(d); }catch(e){}
        if(es.length && !isDaySkipped(ymd(d))){ const v = read(es); if(v != null) out.push({d: ymd(d), v: v}); }
        if(performance.now() > end){ setTimeout(step, 0); return; }
      }
      const keys = Object.keys(CH_CACHE); if(keys.length > 30) delete CH_CACHE[keys[0]];
      CH_CACHE[key] = out; res(out);
    };
    step();
  });
}
function chBars(rows, weeks){
  // 52 weeks: one bar per week (average of the days logged in it). Shorter: one bar per day.
  if(weeks <= 12) return rows.map(r => ({label: r.d, v: r.v, n: 1}));
  const by = {};
  rows.forEach(r => { const d = parseYMD(r.d); const mon = ymd(addDays(d, -((d.getDay() + 6) % 7))); (by[mon] = by[mon] || []).push(r.v); });
  return Object.keys(by).sort().map(k => ({label: k, v: by[k].reduce((a, b) => a + b, 0) / by[k].length, n: by[k].length}));
}
function chFmt(v, nut){ const f = libFmt(v, nut.u); return f.n + ' ' + f.u; }
function chHTML(k, weeks, rows){
  const nut = libNut(k); if(!nut) return '';
  const T = libTarget(k), t = T.t, lim = !!T.limit;
  const bars = chBars(rows, weeks);
  if(rows.length < 2) return '<div class="dt-empty">Log a couple of days with ' + esc(nut.n.toLowerCase()) + ' in them and the chart appears.</div>';
  const W = 320, H = 120, padB = 14, n = bars.length;
  const slots = weeks <= 12 ? weeks * 7 : weeks;
  const bw = Math.max(1.5, (W - 8) / slots - (weeks <= 4 ? 3 : weeks <= 12 ? 1 : 1.5));
  const top = Math.max(t || 0, ...bars.map(b => b.v)) * 1.12 || 1;
  const py = v => H - padB - Math.min(1, v / top) * (H - padB - 6);
  // x by position in the window, so gaps (empty days) stay visible
  const first = parseYMD(rows[0].d), today = new Date(); today.setHours(0, 0, 0, 0);
  const startD = addDays(today, -(weeks * 7 - 1));
  const xOf = lab => { const d = parseYMD(lab); const idx = weeks <= 12 ? Math.round((d - startD) / 864e5) : Math.floor(Math.round((d - startD) / 864e5) / 7); return 4 + idx * ((W - 8) / slots) + ((W - 8) / slots - bw) / 2; };
  const hit = v => t ? (lim ? v <= t : v >= t * 0.9) : null;
  const svg = bars.map(b => {
    const h = hit(b.v), col = h == null ? 'var(--accent)' : h ? 'var(--accent)' : lim ? 'var(--danger)' : 'var(--caution)';
    return '<rect x="' + xOf(b.label).toFixed(1) + '" y="' + py(b.v).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + (H - padB - py(b.v)).toFixed(1) + '" rx="' + Math.min(3, bw / 2).toFixed(1) + '" fill="' + col + '" opacity=".92"/>';
  }).join('');
  const tl = t ? '<line x1="4" x2="' + (W - 4) + '" y1="' + py(t).toFixed(1) + '" y2="' + py(t).toFixed(1) + '" stroke="#fff" stroke-opacity=".55" stroke-dasharray="4 4"/>' : '';
  const avg = rows.reduce((s, r) => s + r.v, 0) / rows.length;
  const hits = t ? rows.filter(r => hit(r.v)).length : 0;
  const fmtD = ds => parseYMD(ds).toLocaleDateString('en-GB', {day: 'numeric', month: 'short'});
  return '<svg class="ch-svg" viewBox="0 0 ' + W + ' ' + H + '" style="width:100%;height:' + H + 'px;display:block" preserveAspectRatio="none" role="img" aria-label="' + esc(nut.n) + ' by ' + (weeks > 12 ? 'week' : 'day') + '">' + tl + svg + '</svg>' +
    '<div class="ch-x"><span>' + fmtD(ymd(startD)) + '</span><span>' + (weeks > 12 ? 'weekly average' : 'each day') + '</span><span>today</span></div>' +
    '<div class="ch-stats"><div><b>' + chFmt(avg, nut) + '</b><span>a day, on average</span></div>' +
    (t ? '<div><b>' + hits + ' of ' + rows.length + '</b><span>' + (lim ? 'under the limit' : 'at or near target') + '</span></div><div><b>' + chFmt(t, nut) + '</b><span>' + (lim ? 'your limit' : 'your target') + ' (dashed)</span></div>' : '<div><b>' + rows.length + '</b><span>days logged</span></div>') + '</div>' +
    '<div class="ch-note">Days with nothing logged are left out, not counted as zero.</div>';
}
function chOptions(sel){
  const nuts = libNuts(), fuel = LIB_FUEL.map(k => libNut(k)).filter(x => x), rest = nuts.filter(n => LIB_FUEL.indexOf(n.k) < 0).sort((a, b) => a.n.localeCompare(b.n));
  const o = n => '<option value="' + n.k + '"' + (n.k === sel ? ' selected' : '') + '>' + esc(n.n) + '</option>';
  return '<optgroup label="Fuel">' + fuel.map(o).join('') + '</optgroup><optgroup label="Vitamins, minerals and more">' + rest.map(o).join('') + '</optgroup>';
}
function chMount(host, opts){
  opts = opts || {};
  const st = {k: opts.k || chState.k, w: chState.w};
  host.innerHTML = '<div class="ch-top">' + (opts.fixed ? '<b class="ch-fixed">' + esc((libNut(st.k) || {}).n || '') + '</b>' : '<label class="ch-sel"><select aria-label="Nutrient">' + chOptions(st.k) + '</select>' + V231_I.down + '</label>') +
    '<div class="ch-tabs">' + [[4, '4 wk'], [12, '12 wk'], [52, '52 wk']].map(([w, l]) => '<button type="button" data-w="' + w + '"' + (st.w === w ? ' class="on"' : '') + '>' + l + '</button>').join('') + '</div></div><div class="ch-body"><div class="ch-load">Working it out\u2026</div></div>';
  const body = host.querySelector('.ch-body');
  let seq = 0;
  const draw = () => {
    const my = ++seq; body.classList.add('busy');
    chSeries(st.k, st.w).then(rows => { if(my !== seq) return; body.classList.remove('busy'); body.innerHTML = chHTML(st.k, st.w, rows); });
  };
  const sel = host.querySelector('select');
  if(sel) sel.onchange = () => { st.k = sel.value; if(!opts.k) chState.k = st.k; draw(); };
  host.querySelectorAll('.ch-tabs button').forEach(b => b.onclick = () => {
    st.w = Number(b.dataset.w); chState.w = st.w;
    host.querySelectorAll('.ch-tabs button').forEach(x => x.classList.toggle('on', x === b));
    try{ buzz('tap'); }catch(e){}
    draw();
  });
  draw();
}
function chCardHTML(){
  return '<div class="dt-card ch-card" id="ch-card"><div class="dt-h"><span class="t">Chart anything</span><span class="s">pick a nutrient</span></div><div id="ch-host"></div></div>';
}
function chOpenSheet(k){
  dbSheet('<div class="db-h"><div><div class="db-k">Over time</div><div class="db-sub">Your own days, with your target</div></div><button class="db-x" data-db-close aria-label="Close">\u2715</button></div><div id="ch-sheet-host" class="ch-card" style="margin-top:14px"></div>');
  chMount(document.getElementById('ch-sheet-host'), {k: k, fixed: true});
}

// Insights gets the two new cards; the library's nutrient page gets a way in.
(function(){
  const base = renderData;
  renderData = function(){
    const r = base.apply(this, arguments);
    try{
      const box = document.getElementById('data-body'); if(!box) return r;
      box.querySelectorAll('#ch-card, .ci-ins').forEach(x => x.remove());
      box.insertAdjacentHTML('beforeend', ciInsightsHTML());
      box.insertAdjacentHTML('beforeend', chCardHTML());
      if(!window.coachPredraw) chMount(document.getElementById('ch-host'));
    }catch(e){}
    return r;
  };
})();
(function(){
  const base = libRenderNutrient;
  libRenderNutrient = function(fresh){
    const r = base.apply(this, arguments);
    try{
      const box = document.getElementById('libnut-body'), hero = box && box.querySelector('.lib-nhero');
      if(hero && !hero.querySelector('.ch-open')){
        const k = libState.nut;
        hero.insertAdjacentHTML('beforeend', '<button type="button" class="ch-open" data-chk="' + k + '">' + V231_I.bar + 'Chart my ' + esc((libNut(k) || {}).n.toLowerCase()) + '</button>');
        hero.querySelector('.ch-open').onclick = () => chOpenSheet(k);
      }
    }catch(e){}
    return r;
  };
})();

/* ---------------------------- 3. Fill my gaps ---------------------------- */
// What the day is short on (low or well under, with real figures behind it), and the few foods
// that close the most of it. Figures come only from the food tables; a nutrient with no figure is never "short".
function fgGaps(d){
  const w = nutrientWindow([d]), out = [];
  Object.keys(w.specMap).forEach(k => {
    const m = w.specMap[k]; if(!m || m.limit || m.info || m.unranged || k === 'kcal' || GROUP_AMINO.indexOf(k) >= 0) return;   // amino acids are worked out from protein: protein speaks for them
    if(!libNut(k)) return;
    const have = w.vals[k], st = nutrientState(m, have);
    if(st.s !== 'low' && st.s !== 'bad') return;
    const t = nrevTarget(m); if(!(t > 0)) return;
    // Partly-known days (a food with no figure for it) can't say it's short.
    let unknown = 0, total = 0;
    (w.entries || []).forEach(e => { total++; const v = microValue(m, e); if(k !== 'protein' && (v === undefined || v === null)) unknown++; });
    if(total && unknown / total > 0.5) return;
    out.push({k: k, n: libNut(k).n, u: libNut(k).u, have: have || 0, t: t, gap: t - (have || 0), pct: (have || 0) / t});
  });
  out.sort((a, b) => a.pct - b.pct);
  return out.slice(0, 4);
}
function fgPick(gaps, kcalLeft){
  if(!gaps.length) return [];
  const mine = (() => { try{ return libMine(); }catch(e){ return {}; } })();
  const cand = {};
  const BAD = /\b(salted|pickled|dried|cured|smoked|canned in brine|in brine|powder|syrup|jam|paste|extract|liver pate|pate|flakes|concentrate|mixed seeds)\b/i;
  // Everyday foods first: COACH's own list and anything you've eaten. The wider tables only if those can't do it.
  const everyday = r => r.e.src === 'COACH' || mine[r.e.low];
  const fill = pred => gaps.forEach(g => { libRank(g.k).filter(pred).slice(0, 40).forEach(r => { if(!cand[r.e.low] && !BAD.test(r.e.f.name)) cand[r.e.low] = r.e; }); });
  fill(everyday);
  const run = () => {
  const left = gaps.map(g => ({k: g.k, gap: g.gap, t: g.t}));
  const picks = [];
  for(let round = 0; round < 3; round++){
    let best = null;
    Object.keys(cand).forEach(low => {
      if(picks.some(p => p.e.low === low)) return;
      const e = cand[low], por = libPortionOf(e.f);
      [0.5, 1, 1.5, 2].forEach(mult => {
        const g = Math.max(5, Math.round(por * mult / 5) * 5), kc = (libPer100(e.f, 'kcal') || 0) * g / 100;
        if(kc > 420 || (kcalLeft != null && kcalLeft > 0 && kc > kcalLeft + 150)) return;
        let sc = 0, silly = false; const cover = [];
        left.forEach(L => {
          if(L.gap <= 0) return; const v = libPer100(e.f, L.k); if(!(v > 0)) return;
          const got = v * g / 100, c = Math.min(L.gap, got) / L.gap;
          const ul = (libTarget(L.k) || {}).ul;
          if(got > Math.max(L.gap * 4, L.t * 1.2) || (ul && got > ul)) silly = true;   // more than a whole day's worth in one go isn't "filling a gap"
          sc += c; if(c >= 0.1) cover.push({k: L.k, got: got, c: c});
        });
        if(silly) return;
        if(mine[low]) sc += 0.25;                                           // foods you actually eat win
        sc -= mult * 0.06 + kc / 4000;                                      // smaller and lighter wins when it does the same job
        if(!best || sc > best.sc + 1e-9) best = {e: e, g: g, kc: kc, sc: sc, cover: cover};
      });
    });
    if(!best || best.sc < 0.12 || !best.cover.length) break;
    picks.push(best);
    best.cover.forEach(c => { const L = left.filter(x => x.k === c.k)[0]; if(L) L.gap -= c.got; });
  }
    return picks;
  };
  let out = run();
  if(!out.length){ fill(r => true); out = run(); }
  return out;
}
function fgHTML(d){
  const gaps = fgGaps(d);
  if(!gaps.length) return '';
  let kcalLeft = null; try{ kcalLeft = snapFor(d).kcal - loadEntries(d).reduce((s, e) => s + (Number(e.kcal) || 0), 0); }catch(e){}
  const picks = fgPick(gaps, kcalLeft);
  if(!picks.length) return '';
  const fx = (v, u) => { const f = libFmt(v, u); return f.n + ' ' + f.u; };
  const gname = k => (gaps.filter(x => x.k === k)[0] || libNut(k) || {}).n || k;
  return '<div class="ln-card ln-rise fg-card" style="--d:5" id="de-gaps"><div class="ln-lab">Fill my gaps<span>' + gaps.length + ' short today</span></div>' +
    '<div class="fg-short">' + gaps.map(g => '<span><b>' + esc(g.n) + '</b> ' + Math.round(g.pct * 100) + '%</span>').join('') + '</div>' +
    picks.map(p => '<div class="fg-row"><div class="fg-top"><span class="fg-nm">' + esc(libName(p.e.f)) + '</span><b>' + p.g + ' g</b></div>' +
      '<div class="fg-chips">' + p.cover.map(c => '<span>+' + fx(c.got, (libNut(c.k) || {}).u) + ' ' + esc(gname(c.k)) + '</span>').join('') + '<em>' + Math.round(p.kc) + ' kcal</em></div></div>').join('') +
    '<div class="fg-foot">Real figures from the UK, Australian and US food tables. Amounts are about a normal portion.</div></div>';
}
(function(){
  const base = deWrap;
  deWrap = function(d){
    const r = base.apply(this, arguments);
    try{
      const nut = document.getElementById('de-nut'); if(!nut) return r;
      requestAnimationFrame(() => requestAnimationFrame(() => { try{
        if(document.getElementById('de-gaps')) return;
        const h = fgHTML(d); if(h && document.getElementById('de-nut')) document.getElementById('de-nut').insertAdjacentHTML('beforebegin', h);
      }catch(e){} }));
    }catch(e){}
    return r;
  };
})();

/* ---------------------------- 4. quick text logging ---------------------------- */
const QT_NUMW = {a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, dozen: 12, couple: 2, few: 3, half: 0.5, quarter: 0.25};
// Weights are exact; volumes are the usual kitchen sizes. The UK cup is 250 ml in recipes, a mug about 250 ml.
const QT_UNITS = {
  g: ['g', 1], gram: ['g', 1], grams: ['g', 1], kg: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], oz: ['g', 28.35], ounce: ['g', 28.35], ounces: ['g', 28.35], lb: ['g', 453.6], lbs: ['g', 453.6],
  ml: ['ml', 1], millilitre: ['ml', 1], millilitres: ['ml', 1], cl: ['ml', 10], l: ['ml', 1000], litre: ['ml', 1000], litres: ['ml', 1000], liter: ['ml', 1000], liters: ['ml', 1000],
  cup: ['ml', 250], cups: ['ml', 250], glass: ['ml', 250], glasses: ['ml', 250], mug: ['ml', 250], mugs: ['ml', 250], tbsp: ['ml', 15], tbsps: ['ml', 15], tablespoon: ['ml', 15], tablespoons: ['ml', 15],
  tsp: ['ml', 5], tsps: ['ml', 5], teaspoon: ['ml', 5], teaspoons: ['ml', 5], pint: ['ml', 568], pints: ['ml', 568], can: ['ml', 330], cans: ['ml', 330]
};
const QT_COUNTWORDS = /^(slice|slices|piece|pieces|bowl|bowls|handful|handfuls|scoop|scoops|serving|servings|portion|portions|bar|bars|pot|pots|packet|packets|pack|packs|plate|plates|bag|bags)$/;
const QT_FILL = /^(and|then|plus|also|i|i'd|ive|i've|had|have|ate|eaten|drank|drunk|just|some|about|around|roughly|approx|approximately|like|of|for|with|my)\s+/;
function qtNum(tok){
  if(tok == null) return null;
  tok = String(tok).toLowerCase();
  if(/^\d+(\.\d+)?$/.test(tok)) return Number(tok);
  const fr = tok.match(/^(\d+)\s*\/\s*(\d+)$/); if(fr && Number(fr[2])) return Number(fr[1]) / Number(fr[2]);
  return QT_NUMW[tok] != null ? QT_NUMW[tok] : null;
}
// One piece of the sentence -> {raw, name, q, unit, g, ml, est}
function qtParseItem(raw){
  let s = String(raw || '').toLowerCase().replace(/[.!?]+$/g, '').replace(/\s+/g, ' ').trim();
  if(!s) return null;
  let guard = 0; while(guard++ < 6 && QT_FILL.test(s + ' ')) s = (s + ' ').replace(QT_FILL, '').trim();
  const out = {raw: raw.trim(), name: '', q: null, unit: null, g: null, ml: null};
  // "200g chicken", "350 ml milk", "2x eggs", "x2 eggs"
  let m = s.match(/^(\d+(?:\.\d+)?)\s*(kg|kilos?|g|grams?|oz|ounces?|lbs?|ml|millilitres?|cl|l|litres?|liters?)\b\s*(?:of\s+)?(.*)$/);
  if(m){ const u = QT_UNITS[m[2]]; out[u[0] === 'g' ? 'g' : 'ml'] = Number(m[1]) * u[1]; out.name = m[3]; }
  else if((m = s.match(/^(?:(\d+(?:\.\d+)?)\s*x\s*|x\s*(\d+(?:\.\d+)?)\s+)(.*)$/))){ out.q = Number(m[1] || m[2]); out.name = m[3]; }
  else {
    // "half a avocado", "a couple of eggs", "2 slices of toast", "a cup of tea", "one banana"
    let rest = s, q = null;
    let mm = rest.match(/^(a\s+couple\s+of|couple\s+of|a\s+few|half\s+an?|half\s+a|half|a\s+quarter\s+of|quarter\s+of|a\s+quarter|quarter|\d+\s*\/\s*\d+|\d+(?:\.\d+)?|dozen|a\s+dozen|one|two|three|four|five|six|seven|eight|nine|ten|an?)\b\s*(?:of\s+)?(.*)$/);
    if(mm){
      const t = mm[1].replace(/\s+/g, ' ');
      q = /couple/.test(t) ? 2 : /few/.test(t) ? 3 : /dozen/.test(t) ? 12 : /half/.test(t) ? 0.5 : /quarter/.test(t) ? 0.25 : qtNum(t.replace(/^a\s+/, '').replace(/^an\s+/, '')) ;
      if(q == null) q = qtNum(t) ;
      if(q == null) q = 1;
      if(/few/.test(t)) out.est = true;
      rest = mm[2];
    }
    out.q = q;
    const um = rest.match(/^([a-z]+)\b\s*(?:of\s+)?(.*)$/);
    if(um && (QT_UNITS[um[1]] || QT_COUNTWORDS.test(um[1])) && um[2]){
      if(QT_UNITS[um[1]] && QT_UNITS[um[1]][0] === 'ml'){ out.ml = (q == null ? 1 : q) * QT_UNITS[um[1]][1]; out.unit = um[1]; out.household = true; }
      else if(QT_UNITS[um[1]]){ out.g = (q == null ? 1 : q) * QT_UNITS[um[1]][1]; }
      else out.unit = um[1].replace(/s$/, '');
      rest = um[2];
    }
    out.name = rest;
  }
  // "chicken 200g", "eggs x2" at the end
  let t = out.name.match(/^(.*?)\s+(?:x\s*(\d+)|(\d+)\s*x|(\d+(?:\.\d+)?)\s*(kg|g|grams?|ml|oz))$/);
  if(t && t[1]){
    out.name = t[1];
    if(t[2] || t[3]) out.q = Number(t[2] || t[3]);
    else { const u = QT_UNITS[t[5]]; out[u[0] === 'g' ? 'g' : 'ml'] = Number(t[4]) * u[1]; }
  }
  out.name = out.name.replace(/\b(please|thanks)\b/g, '').replace(/[^a-z0-9&'\u00e0-\u024f\- ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if(!out.name) return null;
  return out;
}
// Split on commas, "and", "&", "+", "plus", "then", semicolons and new lines. "and" inside a known dish name stays whole.
function qtSplit(text){
  let t = String(text || '').replace(/\u2019/g, "'");
  const KEEP = /(mac and cheese|fish and chips|bangers and mash|salt and vinegar|sweet and sour|peanut butter and jelly|bread and butter|rice and peas|beans and toast|cheese and onion|salt and pepper|ham and cheese|egg and cress|tea and biscuits)/gi;
  const holds = []; t = t.replace(KEEP, x => { holds.push(x); return '\u0001' + (holds.length - 1) + '\u0001'; });
  const parts = t.split(/\s*(?:[,;\n+&]|\band\b|\bplus\b|\bthen\b|\balso\b)\s*/i).map(x => x.replace(/\u0001(\d+)\u0001/g, (_, i) => holds[Number(i)]).trim()).filter(x => x);
  return parts;
}
function qtParse(text){ return qtSplit(text).map(qtParseItem).filter(x => x); }
function qtLooksLikeList(q){ q = String(q || ''); return q.length > 5 && qtSplit(q).length >= 2; }

function qtSingular(w){ return w.replace(/ies$/, 'y').replace(/(ch|sh|ss|x|o)es$/, '$1').replace(/([^s])s$/, '$1'); }
// Best few foods for a name: what you eat first, then your own, then the tables. Plain words first ("egg" before "egg mayonnaise").
const QT_ALIAS = {toast: 'toasted bread', coffee: 'coffee brewed', tea: 'tea black', chips: 'chips fried', crisps: 'crisps potato', yoghurt: 'yogurt', yogurt: 'yoghurt'};
const QT_RAWLIKE = /\b(chicken|beef|pork|lamb|turkey|fish|salmon|cod|tuna|rice|pasta|bacon|sausage|mince|steak|prawn|noodle|potato)/i;
// Plain, ordinary versions first: "egg" is Egg, whole; "coffee" is brewed; meat and rice cooked rather than raw.
// Foods you've logged before (your usuals) keep their own order untouched.
function qtRank(c, qwords){
  let cost = c.cost;
  if(c.kind === 'hist' || c.kind === 'mine') return cost - 1.5;
  const nm = String(c.name).toLowerCase(), words = nm.split(/[^a-z0-9']+/).filter(x => x);
  const q = qwords.map(w => qtSingular(w));
  const extra = words.filter(w => q.indexOf(qtSingular(w)) < 0 && !/^(whole|cooked|boiled|brewed|plain|raw|fried|toasted|black|average|made|semi|skimmed|with|water)$/.test(w)).length;
  cost += extra * 0.9;
  if(/\b(cooked|boiled|brewed|plain|whole|toasted|semi-skimmed|average)\b/.test(nm)) cost -= 1;
  if(/\braw\b/.test(nm) && QT_RAWLIKE.test(nm) && qwords.indexOf('raw') < 0) cost += 1.4;
  if(/\b(irish|latte|cuban|turkish|bubble|kombucha|deviled|creamed|benedict|fried rice|dried|powder|mix|instant|diet|cuban)\b/.test(nm) && qwords.join(' ').indexOf(RegExp.$1) < 0) cost += 1.5;
  return cost;
}
// Best few foods for a name: what you eat first, then your own, then the tables.
function qtMatch(name){
  const qwords = name.split(' ').filter(x => x);
  const sg = qwords.map((w, i, a) => i === a.length - 1 ? qtSingular(w) : w).join(' ');
  const tries = [sg];
  if(sg !== name) tries.push(name);
  if(QT_ALIAS[sg]) tries.unshift(QT_ALIAS[sg]);
  const seen = new Set(), pool = [];
  for(const q of tries){
    let list = []; try{ list = searchCandidates(q) || []; }catch(e){ list = []; }
    list.forEach(c => { if(!c.food) return; const k = String(c.name).toLowerCase(); if(seen.has(k)) return; seen.add(k); pool.push(c); });
    if(pool.length >= 6) break;
  }
  pool.forEach(c => { c.qr = qtRank(c, qwords); });
  pool.sort((a, b) => a.qr - b.qr);
  return pool.slice(0, 6);
}
function qtDefaultG(food){
  let p = 0; try{ p = realisticPortion(food); }catch(e){}
  return p > 0 ? p : 100;
}
// grams (or ml) for this food from what was said. `est` = a typical portion, not what was said.
function qtAmount(food, it){
  const basis = (() => { try{ return foodBasis(food); }catch(e){ return 'g'; } })();
  if(it.g > 0) return {g: it.g, est: false};
  if(it.ml > 0) return {g: it.ml, est: false, vol: true};
  const q = it.q > 0 ? it.q : 1;
  let countable = false; try{ countable = isCountable(food); }catch(e){}
  if(countable) return {g: Math.round(Number(food.unitGrams) * q * 10) / 10, qty: q, unit: food.unitName, est: false};
  return {g: Math.round(qtDefaultG(food) * q), est: true, typical: true, basis: basis};
}
function qtEntry(food, am, meal){
  const g = am.g, f = g / 100;
  let own = {}; try{ own = gfOwn(food); }catch(e){ own = {}; }
  const micros = {}; const src = (own && own.micros100) || {};
  Object.keys(src).forEach(k => { if(src[k] != null && isFinite(src[k])) micros[k] = src[k] * f; });
  return Object.assign({
    name: food.name, code: food.code || null
  }, food.brand && typeof food.brand === 'string' ? {brand: food.brand.slice(0, 40)} : {}, {
    grams: Math.round(g),
    basis: (() => { try{ return foodBasis(food); }catch(e){ return 'g'; } })()
  }, food.perItem ? {perItem: true} : {}, {
    qty: am.qty || null, unit: am.qty ? (am.unit || food.unitName) : null,
    kcal: Math.round((food.kcal100 || 0) * f), protein: Math.round((food.p100 || 0) * f), carbs: Math.round((food.c100 || 0) * f), fat: Math.round((food.f100 || 0) * f),
    sugar: own && own.sug100 != null ? Math.round(own.sug100 * f * 10) / 10 : null,
    sat: own && own.sat100 != null ? Math.round(own.sat100 * f * 10) / 10 : null,
    micros: micros, meal: meal
  });
}

let QT = null;
function qtOpen(text){
  QT = {text: text || '', rows: [], meal: (() => { try{ return guessMeal(); }catch(e){ return 'Snack'; } })()};
  if(text && qtLooksLikeList(text)) { qtRead(text); return; }
  qtInputView();
}
function qtInputView(){
  dbSheet('<div class="db-h"><div><div class="db-k">Type it in</div><div class="db-sub">A few foods in one go. You check each one before anything is added.</div></div><button class="db-x" data-db-close aria-label="Close">\u2715</button></div>' +
    '<textarea id="qt-text" class="qt-text" rows="3" placeholder="2 eggs, toast and a coffee" autocapitalize="none" autocorrect="off" spellcheck="false" aria-label="What you ate">' + esc(QT.text || '') + '</textarea>' +
    '<div class="qt-tip">Tip: tap the microphone on your keyboard to say it. Amounts like 200g, 2, a cup, half are understood.</div>' +
    '<button class="pl-btn qt-go" id="qt-read" type="button">Read it</button>');
  const ta = document.getElementById('qt-text'); setTimeout(() => { try{ ta.focus(); }catch(e){} }, 380);
  document.getElementById('qt-read').onclick = () => { const v = ta.value.trim(); if(!v) return; QT.text = v; qtRead(v); };
}
function qtRead(text){
  const items = qtParse(text);
  QT.rows = items.map(it => {
    const cands = qtMatch(it.name);
    const row = {it: it, cands: cands, pick: 0, am: null, on: true};
    if(cands[0]) row.am = qtAmount(cands[0].food, it);
    return row;
  });
  qtListView();
}
function qtRowKcal(r){ const c = r.cands[r.pick]; return c && r.am ? Math.round((c.food.kcal100 || 0) * r.am.g / 100) : 0; }
function qtListView(){
  const rows = QT.rows.filter(r => r.on);
  const found = rows.filter(r => r.cands[r.pick] && r.am);
  const tot = found.reduce((s, r) => s + qtRowKcal(r), 0);
  const meals = ['Breakfast', 'Lunch', 'Snack', 'Dinner'];
  let h = '<div class="db-h"><div><div class="db-k">Check these</div><div class="db-sub">' + QT.rows.length + ' read from \u201c' + esc(QT.text.length > 60 ? QT.text.slice(0, 57) + '\u2026' : QT.text) + '\u201d</div></div><button class="db-x" data-db-close aria-label="Close">\u2715</button></div>' +
    '<div class="qt-meals">' + meals.map(m => '<button type="button" data-qm="' + m + '"' + (QT.meal === m ? ' class="on"' : '') + '>' + m + '</button>').join('') + '</div><div class="qt-list">';
  QT.rows.forEach((r, i) => {
    if(!r.on) return;
    const c = r.cands[r.pick], f = c && c.food;
    if(!f){
      h += '<div class="qt-row miss" data-i="' + i + '"><div class="qt-r1"><span class="qt-nm">\u201c' + esc(r.it.name) + '\u201d</span><button type="button" class="qt-x" data-x="' + i + '" aria-label="Remove">\u2715</button></div>' +
        '<div class="qt-sub">Not found. Search for it, or remove it.</div><div class="qt-chg open"><input class="qt-q" type="text" placeholder="Search a food" data-qs="' + i + '"><div class="qt-alts" data-alts="' + i + '"></div></div></div>';
      return;
    }
    const bl = (() => { try{ return brandLine(f.name, f); }catch(e){ return ''; } })(), unit = (r.am.basis || (() => { try{ return foodBasis(f); }catch(e){ return 'g'; } })()) === 'ml' || r.am.vol ? 'ml' : 'g';
    h += '<div class="qt-row' + (r.am.est ? ' est' : '') + '" data-i="' + i + '"><div class="qt-r1"><span class="qt-nm">' + esc(shownName(f.name, f)) + '</span><b>' + qtRowKcal(r) + ' <small>kcal</small></b><button type="button" class="qt-x" data-x="' + i + '" aria-label="Remove ' + esc(f.name) + '">\u2715</button></div>' +
      (bl ? '<div class="qt-sub">' + esc(bl) + '</div>' : '') +
      '<div class="qt-r2"><label class="qt-amt"><input type="number" inputmode="decimal" min="1" step="1" value="' + Math.round(r.am.g) + '" data-ga="' + i + '"><span>' + unit + '</span></label>' +
      (r.am.qty ? '<span class="qt-q2">' + (Math.round(r.am.qty * 100) / 100) + ' \u00d7 ' + esc(r.am.unit || '') + '</span>' : '') +
      (r.am.est ? '<span class="qt-flag">typical portion, check it</span>' : '') +
      '<button type="button" class="qt-chb" data-chg="' + i + '">' + (r.cands.length > 1 ? 'Change' : 'Search') + '</button></div>' +
      '<div class="qt-chg" data-chgbox="' + i + '"></div></div>';
  });
  h += '</div>' + (found.length ? '<div class="qt-tot"><span>' + found.length + ' food' + (found.length > 1 ? 's' : '') + ' to ' + QT.meal.toLowerCase() + '</span><b>' + fmtK(tot) + ' kcal</b></div>' : '') +
    '<div class="qt-btns"><button type="button" class="qt-back" id="qt-edit">Edit text</button><button type="button" class="pl-btn qt-go" id="qt-add"' + (found.length ? '' : ' disabled') + '>Add ' + (found.length || '') + ' to ' + QT.meal + '</button></div>';
  dbSheet(h);
  qtWire();
}
function qtAlts(i, q){
  const r = QT.rows[i], box = document.querySelector('[data-alts="' + i + '"]') || document.querySelector('[data-chgbox="' + i + '"] .qt-alts');
  let list = r.cands;
  if(q != null){ list = qtMatch(q); }
  if(!box) return;
  box.innerHTML = list.slice(0, 6).map((c, k) => '<button type="button" data-pk="' + i + ':' + k + '"><span>' + esc(shownName(c.name, c.food)) + '</span><small>' + esc((() => { try{ return brandLine(c.name, c.food) || c.sub || ''; }catch(e){ return ''; } })()) + '</small></button>').join('') || '<div class="qt-sub">Nothing found.</div>';
  box.querySelectorAll('[data-pk]').forEach(b => b.onclick = () => {
    const [ri, k] = b.dataset.pk.split(':').map(Number), rr = QT.rows[ri];
    rr.cands = list.slice(0, 6); rr.pick = k; rr.am = qtAmount(rr.cands[k].food, rr.it); qtListView();
  });
}
function qtWire(){
  const root = document.getElementById('db-bd'); if(!root) return;
  root.querySelectorAll('[data-qm]').forEach(b => b.onclick = () => { QT.meal = b.dataset.qm; qtListView(); });
  root.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { QT.rows[Number(b.dataset.x)].on = false; if(!QT.rows.some(r => r.on)){ dbClose(); return; } qtListView(); });
  root.querySelectorAll('[data-ga]').forEach(inp => {
    inp.oninput = () => {
      const i = Number(inp.dataset.ga), v = Number(inp.value), r = QT.rows[i];
      if(!(v > 0)) return;
      r.am = Object.assign({}, r.am, {g: v, est: false, qty: null}); 
      const row = inp.closest('.qt-row'); row.classList.remove('est'); const fl = row.querySelector('.qt-flag'); if(fl) fl.remove();
      const q2 = row.querySelector('.qt-q2'); if(q2) q2.remove();
      row.querySelector('.qt-r1 b').innerHTML = qtRowKcal(r) + ' <small>kcal</small>';
      const found = QT.rows.filter(x => x.on && x.cands[x.pick] && x.am), tot = found.reduce((s, x) => s + qtRowKcal(x), 0);
      const tb = root.querySelector('.qt-tot b'); if(tb) tb.textContent = fmtK(tot) + ' kcal';
    };
  });
  root.querySelectorAll('[data-chg]').forEach(b => b.onclick = () => {
    const i = Number(b.dataset.chg), box = root.querySelector('[data-chgbox="' + i + '"]');
    if(box.classList.contains('open')){ box.classList.remove('open'); box.innerHTML = ''; return; }
    box.classList.add('open'); box.innerHTML = '<input class="qt-q" type="text" placeholder="Or search another food" data-qs="' + i + '"><div class="qt-alts"></div>';
    qtAlts(i); qtWireSearch(box);
  });
  root.querySelectorAll('.qt-row.miss').forEach(row => { qtWireSearch(row); });
  const ed = document.getElementById('qt-edit'); if(ed) ed.onclick = () => qtInputView();
  const add = document.getElementById('qt-add'); if(add) add.onclick = qtCommit;
}
function qtWireSearch(scope){
  scope.querySelectorAll('[data-qs]').forEach(inp => {
    let t = null;
    inp.oninput = () => { clearTimeout(t); t = setTimeout(() => { const v = inp.value.trim(); if(v.length >= 2) qtAlts(Number(inp.dataset.qs), v); }, 220); };
  });
}
function qtCommit(){
  const rows = QT.rows.filter(r => r.on && r.cands[r.pick] && r.am);
  if(!rows.length) return;
  const meal = QT.meal;
  ADD_BTN_HANDLES = true;
  rows.forEach((r, i) => {
    ADD_BATCH = i < rows.length - 1;
    const f = r.cands[r.pick].food, e = qtEntry(f, r.am, meal);
    try{ if(f.src === 'off' || f.src === 'mine') rememberFood(f); }catch(x){}
    addEntry(e);
  });
  ADD_BTN_HANDLES = false;
  try{ addSaveWatch(); }catch(e){}
  dbClose();
  try{ closeSheet('add-backdrop'); }catch(e){}
  QT = null;
}

// Ways in: a link under the search box, and a row when what's typed looks like a list.
(function(){
  const sb = document.getElementById('tab-search'), res = document.getElementById('search-results');
  if(sb && res && !document.getElementById('qt-open')){
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'qt-open'; b.className = 'qt-open';
    b.innerHTML = '' + V231_I.kb + '<span><b>Type a few at once</b><small>\u201c2 eggs, toast and a coffee\u201d</small></span><i class="ti ti-chevron-right" aria-hidden="true"></i>';
    res.parentNode.insertBefore(b, res);
    b.onclick = () => { const q = (document.getElementById('search-input') || {}).value || ''; qtOpen(q && qtLooksLikeList(q) ? q : ''); };
  }
  const base = searchRender;
  searchRender = function(){
    const r = base.apply(this, arguments);
    try{
      const box = document.getElementById('search-results'), q = searchQ;
      const open = document.getElementById('qt-open');
      if(open) open.style.display = q && q.trim() ? 'none' : '';
      if(box && qtLooksLikeList(q)){
        const n = qtSplit(q).length;
        box.insertAdjacentHTML('afterbegin', '<button type="button" class="qt-open qt-inline" id="qt-inline">' + V231_I.list + '<span><b>Log these as ' + n + ' foods</b><small>You check each one first</small></span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>');
        document.getElementById('qt-inline').onclick = () => qtOpen(q);
      }
    }catch(e){}
    return r;
  };
})();

// Trainer and Muse see the check-ins too (read-only, last 30).
(function(){
  try{
    const sn = ptSnapshot;
    ptSnapshot = function(){ const s = sn.apply(this, arguments); try{ const all = ciAll(), ks = Object.keys(all).sort().slice(-30); s.checkins = ks.map(k => Object.assign({d: k}, all[k])); }catch(e){} return s; };
  }catch(e){}
})();
