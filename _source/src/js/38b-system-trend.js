// ===== v193: body system pages — what's working, what's holding it back =====
// Reads only. Looks back over the last 14 finished days (today counts once it
// is ticked complete) and sorts each of the system's nutrients into "working
// for you" (90%+ of target on average, or a limit kept well under) and
// "holding it back" (under 60%, or a limit gone over). Alcohol, a lot of
// ultra-processed food and training add their own lines where they matter.

const SX_ALCOHOL = {liver:1, brain:1, heart:1, gut:1, cells:1, immune:1};
const SX_UPF = {gut:1, heart:1, energy:1};
const SX_TRAIN = {muscle:1, bones:1, heart:1};
const SX_I = {
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5L20 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>'
};

function sxDays(n){
  n = n || 14;
  const out = [];
  const today = new Date();
  try{ if(isDayComplete(ymd(today))){ const es = loadEntries(today); if(es.length) out.push({d: ymd(today), es: es}); } }catch(e){}
  for(let i = 1; i <= n && out.length < n; i++){
    const d = addDays(today, -i);
    const es = loadEntries(d);
    if(es && es.length) out.push({d: ymd(d), es: es});
  }
  return out;
}

function sxShort(name){
  let s = String(name || '').replace(/\s*\(.*?\)\s*/g, ' ').split(',')[0].replace(/\s+/g, ' ').trim();
  s = s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  if(s.length > 26) s = s.slice(0, 24).replace(/[\s,–-]+\S*$/, '') + '…';
  return s;
}

function sxTop(k, spec, days){
  const by = {};
  days.forEach(x => x.es.forEach(e => {
    const v = k === 'protein' ? Number(e.protein) || 0 : (microValue(spec, e) || 0);
    if(v > 0){ const n = sxShort(e.name); by[n] = (by[n] || 0) + v; }
  }));
  return Object.keys(by).sort((a, b) => by[b] - by[a]).slice(0, 2);
}

function sysTrend(key, n){
  const sys = SYSTEMS.filter(s => s.k === key)[0];
  if(!sys) return null;
  const days = sxDays(n || 14);
  const res = {days: days.length, good: [], bad: []};
  if(days.length < 3) return res;
  const acc = {};
  days.forEach(x => {
    const st = systemState(sys, x.es);
    st.seen.forEach(r => {
      const a = acc[r.k] || (acc[r.k] = {k: r.k, spec: r.spec, sum: 0, n: 0});
      a.sum += r.pct; a.n++;
    });
  });
  Object.keys(acc).forEach(k => {
    const a = acc[k];
    if(a.n < Math.max(3, Math.ceil(days.length / 2))) return;   // too patchy to say
    const avg = Math.round(a.sum / a.n);
    const nm = a.spec.n || k;
    if(a.spec.limit){
      if(avg > 100) res.bad.push({t: nm, v: avg + '%', w: avg - 100, p: 'Over the daily limit on average (' + avg + '% of max). Biggest sources: ' + andList(sxTop(k, a.spec, days)) + '.'});
      else if(avg <= 70) res.good.push({t: nm + ' kept low', v: avg + '%', w: 100 - avg, p: 'Only ' + avg + '% of the daily limit on average.'});
      return;
    }
    const top = sxTop(k, a.spec, days);
    if(avg >= 90) res.good.push({t: nm, v: avg + '%', w: Math.min(avg, 200), p: 'Averaging ' + avg + '% of target' + (top.length ? ', mostly from ' + andList(top) : '') + '.'});
    else if(avg < 60){
      let tryF = [];
      try{ tryF = (foodsRichIn(k, 3) || []).map(f => sxShort(f.name)).filter((x, i, a2) => x && a2.indexOf(x) === i).slice(0, 3); }catch(_){}
      res.bad.push({t: nm, v: avg + '%', w: 100 - avg, p: (avg < 5 ? 'Almost none in what you\'ve eaten.' : 'Only ' + avg + '% of target on average.'), tr: tryF});
    }
  });
  // alcohol
  if(SX_ALCOHOL[key]){
    const dn = days.filter(x => x.es.some(e => { try{ return isAlcohol(e); }catch(_){ return false; } })).length;
    if(dn) res.bad.push({t: 'Alcohol', v: dn + (dn > 1 ? ' days' : ' day'), w: 40 + dn * 10, p: 'Had a drink on ' + dn + ' of ' + days.length + ' days. ' + (key === 'liver' ? 'Your liver clears it before anything else.' : key === 'brain' ? 'It cuts deep sleep, which is when the brain recovers.' : key === 'gut' ? 'It irritates the gut lining.' : key === 'heart' ? 'It nudges blood pressure up.' : key === 'immune' ? 'It dampens your immune response for a day or so.' : 'It adds oxidative stress.')});
  }
  // ultra-processed share
  if(SX_UPF[key]){
    let all = 0, upf = 0;
    days.forEach(x => x.es.forEach(e => { const k = Number(e.kcal) || 0; all += k; try{ if(novaFor(e).g === 4) upf += k; }catch(_){} }));
    const p = all ? Math.round(upf / all * 100) : 0;
    if(p >= 35) res.bad.push({t: 'Ultra-processed food', v: p + '%', w: p, p: p + '% of your calories. Less fibre and more additives than whole food.'});
    else if(all && p <= 15) res.good.push({t: 'Mostly whole food', v: (100 - p) + '%', w: 100 - p, p: p ? 'Only ' + p + '% of your calories came from ultra-processed food.' : 'None of your calories came from ultra-processed food.'});
  }
  // training
  if(SX_TRAIN[key]){
    let s = 0;
    try{ const set = {}; days.forEach(x => set[x.d] = 1); s = trIdx().filter(w => set[w.d]).length; }catch(_){}
    if(!s) s = days.filter(x => { try{ return isTrainingDay(new Date(x.d + 'T12:00')); }catch(_){ return false; } }).length;
    if(s >= 3) res.good.push({t: 'Training', v: s + ' sessions', w: 50 + s * 5, p: key === 'muscle' ? 'Lifting is the signal that tells protein where to go.' : key === 'bones' ? 'Loading your bones is what makes them lay down more.' : 'Regular sessions keep your heart and vessels fit.'});
  }
  res.good.sort((a, b) => b.w - a.w); res.bad.sort((a, b) => b.w - a.w);
  res.good = res.good.slice(0, 4); res.bad = res.bad.slice(0, 4);
  return res;
}

function sysTrendHTML(key){
  const r = sysTrend(key);
  if(!r) return '';
  if(r.days < 3) return '<div class="sx-wait">Log food on a few more days and COACH will show what\'s helping this part of you and what\'s holding it back. <b>' + r.days + ' of 3 days so far.</b></div>';
  const item = (x, kind) => '<div class="sx-i"><span class="sx-ic ' + kind + '">' + SX_I[kind] + '</span><div class="sx-tx"><div class="sx-t"><b>' + esc(x.t) + '</b><em>' + esc(x.v) + '</em></div><p>' + esc(x.p) + '</p>' + (x.tr && x.tr.length ? '<div class="sx-try"><span>Try</span>' + x.tr.map(f => '<i>' + esc(f) + '</i>').join('') + '</div>' : '') + '</div></div>';
  return '<div class="sx-sub">From your last ' + r.days + ' logged days</div>' +
    '<div class="sx-card good"><div class="sx-h">Working for you</div>' +
      (r.good.length ? r.good.map(x => item(x, 'up')).join('') : '<p class="sx-none">Nothing standing out yet. Start with what\'s holding it back below.</p>') + '</div>' +
    '<div class="sx-card bad"><div class="sx-h">Holding it back</div>' +
      (r.bad.length ? r.bad.map(x => item(x, 'down')).join('') : '<p class="sx-none">Nothing is holding it back right now. Keep doing what you\'re doing.</p>') + '</div>';
}
