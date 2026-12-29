/* ---------- v252: training readiness (the Fuel Gauge, rebuilt) ----------
   Bailey: "when am I most likely to feel comfortable and properly fuelled?" The old gauge counted carbs
   in a 4 h window; food eaten 10 min or 3 h before scored the same. Now each meal is followed through
   the body in 5-minute steps, and two things are read off at any moment, past or to come:

     Fuel     0-100  stores (muscle and liver glycogen, an estimate) + carbs from recent meals that are in
                     the blood, or will be during the session
     Comfort  0-100  what's still in the stomach, + dairy if you've said it bothers you
     Readiness = Fuel^w x Comfort^(1-w)   (a weighted geometric mean: one weak side can't hide)

   Where the numbers come from (all are averages; people differ by about 30%):
   - Stomach emptying: Elashoff power exponential, remaining = 2^-((t/T)^b). b = 1.8 solids, 1 liquids.
     T (time to half empty) grows with calories. Tuned to: ~255 kcal low-fat meal, 69-75% left at 1 h, 24-31% at
     2 h, 1-2% at 4 h (Tougas 2000; Parkman 2025); 300 g / 900 g / 1.7 kg meals 77 / 146 / 277 min (Moore 1981);
     drinks 17-24 min (Vist & Maughan 1995; Brophy 1986). Calories slow it whichever macro they come from
     (Hunt & Stubbs 1975); fat and fibre add a little more.
   - Absorption: sugars, then refined starch, then wholegrain; never more than ~1.2 g carbs a minute.
   - Stores: 3-7 g carbs/kg/day keeps lifters topped up (Escobar 2016); a session uses about a quarter to 40%
     of the worked muscles' glycogen, roughly a tenth of the whole body's. Refilling slows as they fill.
   - Carbs before lifting help most after a fast or in long sessions (King 2022; Henselmans 2022), so a
     fasted start with full stores is a dent in Fuel, not a disaster.
   - Comfort: fat, fibre and protein close to exercise raise stomach symptoms (Brouns & Beckers 1993).
   - Dairy: most people who react to lactose are fine with ~12 g at once, some react at 6 g (EFSA 2010);
     it takes 30 min+ to show and is worst at 1.5-2 h (IQWiG).

   Learning (rdLearn): each finished workout has an energy rating, a stomach answer (new: `gut`) and how the lifts
   went. Those nudge four settings away from the averages above: how much Fuel vs Comfort counts, how much Stores
   vs recent carbs counts, how much food in the stomach you handle, and how much dairy you handle. Each has a
   prior, so a few sessions move it a little and many move it a lot. Nothing learned is stored: it's worked out
   again from the workouts, so both devices and a restore always agree. A session is only ever scored with what
   was known BEFORE it, so past scores never move because of later ones.

   Saved: `coachfuel2start` (first day of this model; workouts before it keep their old gauge), `coachgut`
   ({dairy: 0 | 1 | 2}), and `gut` on a workout (['ok'] or any of bloat, sick, reflux, heavy). */
const RD_START_KEY = 'coachfuel2start', RD_GUT_KEY = 'coachgut';
const RD_MIN = 60000, RD_STEP = 5, RD_BACK = 72;            // minutes per step, hours looked back
const RD_GUTS = [['ok', 'Fine'], ['heavy', 'Heavy'], ['bloat', 'Bloated'], ['reflux', 'Reflux'], ['sick', 'Sick']];
const RD_BASE = {w: 0.55, ws: 0.6, tol: 1, lac: 1, n: 0, nGut: 0};
function rdStart(){ let s = CS.getItem(RD_START_KEY); if(!s){ s = todayYMD(); lsSet(RD_START_KEY, s); } return s; }
function rdOn(ds){ return String(ds) >= rdStart(); }
function rdDairy(){ try{ const o = JSON.parse(CS.getItem(RD_GUT_KEY) || 'null'); return o && o.dairy != null ? Number(o.dairy) : null; }catch(e){ return null; } }
const rdCl = (x, a, b) => Math.max(a, Math.min(b, x));

/* ---- what a food is made of, for digestion ---- */
// Typical lactose, g per 100 g (published tables), never more than the sugar on the label.
const RD_LAC = [
  [/lactose.?free|lacto.?free|dairy.?free|vegan|plant|\b(oat|soya?|almond|coconut|rice|cashew|hemp) (milk|drink|yog)|alpro|oatly|sorbet/i, 0],
  [/condensed milk/i, 12], [/ice cream|magnum|mcflurry|gelato|milkshake/i, 6],
  [/milk choc|white choc|bueno|kit ?kat|kinder|mars\b|twix|snickers|dairy milk|galaxy|maltesers/i, 6.5],
  [/latte|cappuccino|flat white|mocha|hot chocolate|frapp/i, 4], [/mac(aroni)? (and|n|&) cheese|macaroni cheese|cauliflower cheese|custard|rice pudding/i, 4],
  [/skyr|greek yog|kefir|quark|protein yog|protein pudding/i, 2.9], [/yog(h)?urt/i, 4],
  [/cottage cheese|cream cheese|mascarpone|philadelphia/i, 3], [/mozzarella|ricotta|feta|brie|camembert/i, 1],
  [/cheddar|parmesan|gouda|edam|emmental|leicester|halloumi|cheese/i, 0.1], [/butter|lurpak/i, 0.6], [/\bcream\b/i, 3],
  [/whey (?!isolate)/i, 5], [/\bmilk\b(?!y)(?! ?choc)/i, 4.9]
];
const RD_SLOW = /whole ?(meal|wheat|grain)|granola|\boats?\b|porridge|muesli|bran\b|rye|brown rice|lentil|bean|chickpea|quinoa|wholegrain|weetabix|shreddies/i;
const RD_TAG = new Map();
function rdTag(e){
  const key = (e.name || '') + '|' + (e.basis || '') + '|' + (e.unit || ''); let t = RD_TAG.get(key);
  if(!t){ const n = String(e.name || ''); let liq = false; try{ liq = e.basis === 'ml' ? !/ice cream|magnum|yog/i.test(n) : fuelKind(e) === 'drink' && !/powder|chocolate bar/i.test(n); }catch(x){}
    const l = RD_LAC.find(r => r[0].test(n)); t = {liq, lac: l ? l[1] : 0, slow: RD_SLOW.test(n)}; if(RD_TAG.size > 3000) RD_TAG.clear(); RD_TAG.set(key, t); }
  return t;
}
function rdFood(e, at, more){
  const N = v => Math.max(0, Number(v) || 0), t = rdTag(e), c = N(e.carbs), p = N(e.protein), f = N(e.fat), m = e.micros || {};
  const fib = N(m.fiber), sug = e.sugar == null ? null : Math.min(c, N(e.sugar)), g = N(e.grams);
  const slow = t.slow || (c > 5 && fib / c > 0.12 && (sug == null || sug < c * 0.6)), sg = sug == null ? c * 0.35 : sug;
  return Object.assign({name: String(e.name || 'Food'), at, k: N(e.kcal) || c * 4 + p * 4 + f * 9, c, p, f, fib, fibKnown: m.fiber != null || c < 5, sug: sg, st: slow ? 0 : c - sg, sl: slow ? c - sg : 0,
    g: g || N(e.kcal) / 1.5, liq: t.liq, lac: Math.min(g * t.lac / 100, sug == null ? 1e9 : sug)}, more || {});
}
/* Every food from 3 days before T up to `upto`. Days with nothing logged are listed in `gaps`. */
function rdFoods(T, upto, wid){
  const d0 = parseYMD(ymd(new Date(T))), out = [], gaps = [], days = [];
  for(let i = 3; i >= 0; i--){
    const d = addDays(d0, -i), ds = ymd(d); let es = []; try{ es = loadEntriesRO(d).filter(e => !e.supp); }catch(e){}
    days.push({ds, k: es.reduce((a, e) => a + (Number(e.kcal) || 0), 0), c: es.reduce((a, e) => a + (Number(e.carbs) || 0), 0), n: es.length});
    if(!es.length && i) gaps.push(ds);
    es.forEach(e => { const at = fuelEatAt(e, ds); if(at <= upto) out.push(rdFood(e, at, {ds, id: e.id, e, src: 'day', timed: !!(Number(e.eat) || (Number(e.at) && ymd(new Date(Number(e.at))) === ds))})); });
  }
  // A pre-workout log typed by hand (old workouts) that isn't in the day's food.
  if(wid){ try{ fuelFoods(T, wid).filter(x => x.src === 'fuel').forEach(x => out.push(rdFood({name: x.name, carbs: x.c, fat: x.f, kcal: x.kcal, protein: 0}, x.at, {src: 'fuel', timed: true}))); }catch(e){} }
  return {foods: out.sort((a, b) => a.at - b.at), gaps, days};
}

/* ---- sittings: things eaten within 25 min of each other empty together ---- */
function rdMeals(foods, slow){
  const M = [];
  foods.forEach(x => { if(x.k < 4 && x.g < 50) return; const l = M[M.length - 1];
    if(l && x.at - l.last <= 25 * RD_MIN){ l.foods.push(x); l.last = x.at; } else M.push({at: x.at, last: x.at, foods: [x]}); });
  M.forEach((m, i) => {
    const s = k => m.foods.reduce((a, x) => a + x[k], 0), S = m.foods.filter(x => !x.liq), L = m.foods.filter(x => x.liq);
    m.k = s('k'); m.c = s('c'); m.f = s('f'); m.fib = s('fib'); m.p = s('p'); m.lac = s('lac');
    // What's left of the meals before it is in the same stomach, and slows this one.
    let left = 0; for(let j = Math.max(0, i - 3); j < i; j++) left += rdLeftK(M[j], m.at);
    const K = m.k + left, sf = S.reduce((a, x) => a + x.f, 0), sb = S.reduce((a, x) => a + x.fib, 0);
    m.Ts = (25 + 0.085 * K + 35 * (1 - Math.exp(-K / 120)) + 0.35 * sf + 1.2 * sb) * (slow || 1);
    m.Tl = (14 + 0.06 * K) * (slow || 1);
    m.wl = L.reduce((a, x) => a + x.g, 0);
    // Load: how much a gram of this feels like in the stomach, in plain-calorie terms.
    const ld = x => x.c * 4 + x.p * 4.6 + x.f * 11 + x.fib * 9 + (x.liq ? x.g * 0.2 : 0);
    m.ls = S.reduce((a, x) => a + ld(x), 0); m.ll = L.reduce((a, x) => a + ld(x), 0);
  });
  return M;
}
function rdRem(m, liq, t){ const a = (t - m.at) / RD_MIN; return a <= 0 ? 1 : liq ? Math.pow(2, -a / m.Tl) : Math.pow(2, -Math.pow(a / m.Ts, 1.8)); }
function rdLeftK(m, t){ const s = rdRem(m, false, t), l = rdRem(m, true, t); return m.foods.reduce((a, x) => a + x.k * (x.liq ? l : s), 0); }
// Lactose shows from about half an hour, peaks at 1.5-2 h, gone by about 5.
function rdLacK(a){ return a <= 25 || a >= 330 ? 0 : a < 90 ? (a - 25) / 65 : a <= 135 ? 1 : 1 - (a - 135) / 195; }

/* ---- the simulation ----
   Steps from 3 days back to `to`, and gives every 5-minute reading from `from` on. */
function rdSim(P, from, to, o){
  o = o || {};
  const M = rdMeals(P.foods, o.slow), kg = P.kg, h = RD_STEP, t0 = P.t0, n = Math.ceil((to - t0) / RD_MIN / h) + 1 + 9;   // 45 min past the end: carbs that arrive during the session count
  const C = 6.2 * kg, basal = 3.3 * kg / 1440 * h, cap = 1.2 * h, dec = Math.pow(2, -h / 150);
  const kS = 1 - Math.pow(2, -h / 9), kT = 1 - Math.pow(2, -h / 16), kW = 1 - Math.pow(2, -h / 32);
  let G = C * (o.g0 != null ? o.g0 : P.g0), g1 = 0, g2 = 0, g3 = 0, R = 0; const rows = [], ab = new Float64Array(n);
  const tmp = [], first = Math.max(0, Math.floor((from - t0) / RD_MIN / h));
  let lo = 0;
  for(let i = 0; i < n; i++){
    const t = t0 + i * h * RD_MIN; let gut = 0;
    while(lo < M.length && t - M[lo].at > 14 * 3600000) lo++;
    for(let j = lo; j < M.length && M[j].at < t; j++){ const m = M[j];
      const s1 = rdRem(m, false, t - h * RD_MIN), s2 = rdRem(m, false, t), l1 = rdRem(m, true, t - h * RD_MIN), l2 = rdRem(m, true, t);
      for(const x of m.foods){ if(!x.c) continue; const d = x.liq ? l1 - l2 : s1 - s2; g1 += x.sug * d; g2 += x.st * d; g3 += x.sl * d; } }
    let a1 = g1 * kS, a2 = g2 * kT, a3 = g3 * kW; const A = a1 + a2 + a3, q = A > cap ? cap / A : 1;
    g1 -= a1 * q; g2 -= a2 * q; g3 -= a3 * q; const a = A * q; ab[i] = a;
    const r = G / C, day = P.burn ? P.burn(t) : 1;
    G += a * (1 - Math.pow(rdCl(r, 0, 1), 6)) - basal * day * (0.25 + 0.75 * r) + (P.unk ? P.unk(t) * h : 0);
    for(const w of P.work) if(t >= w.s && t < w.e) G -= C * w.use * h * RD_MIN / Math.max(1, w.e - w.s);
    G = rdCl(G, 0.05 * C, C); R = R * dec + a;
    if(i >= first) tmp.push({i, t, G: G / C, R, gut: g1 + g2 + g3});
  }
  for(const x of tmp){ if(x.t > to + 1) break;
    let next = 0; for(let j = x.i + 1; j <= x.i + 8 && j < n; j++) next += ab[j];
    let load = 0, lac = 0; for(let j = 0; j < M.length; j++){ const m = M[j], age = (x.t - m.at) / RD_MIN; if(age < 0 || age > 840) continue;
      load += m.ls * rdRem(m, false, x.t) + m.ll * rdRem(m, true, x.t); if(m.lac) lac += m.lac * rdLacK(age); }
    rows.push({t: x.t, st: x.G, q: (x.R + 0.8 * next) / (0.7 * kg), load, lac, gut: x.gut, R: x.R});
  }
  return {rows, M};
}
/* Everything the simulation needs around the food: body weight, training, burn, gaps. */
function rdSetup(T, upto, wid, extra){
  const F = rdFoods(T, upto, wid), kg = (typeof trWeightKg === 'function' && trWeightKg()) || 75, t0 = parseYMD(ymd(new Date(T))).getTime() - RD_BACK * 3600000;
  const work = []; try{ trIdx().forEach(x => { if(!x.s || x.s < t0 - 864e5 || x.s >= T - RD_MIN) return; trVisits(x).forEach(v => { if(v.s < T - RD_MIN && v.s > t0) work.push({s: v.s, e: v.s + Math.max(10, v.m || 45) * RD_MIN, use: Math.min(0.16, 0.1 * Math.max(10, v.m || 45) / 45)}); }); }); }catch(e){}
  // Short of calories, more of the carbs get burned and less gets stored (a small effect, on finished days only).
  const by = {}; let cT = 0; F.days.forEach(d => { let t = null; try{ t = snapFor(asDate(d.ds)); }catch(e){} cT = (t && t.carbs) || cT; d.t = t; by[d.ds] = d.n && t && t.kcal && d.ds !== ymd(new Date(T)) ? 1 + 0.3 * rdCl(1 - d.k / t.kcal, -0.2, 0.5) : 1; });
  // A day with no food logged is unknown, not a fast: treat it as a middling day and say so.
  const gap = new Set(F.gaps), unk = gap.size ? t => { const d = new Date(t), hr = d.getHours(); return gap.has(ymd(d)) && hr >= 8 && hr < 21 ? 3 * kg / 780 * 0.7 : 0; } : null;
  return Object.assign({T, t0, kg, g0: 0.72, work, burn: t => by[ymd(new Date(t))] || 1, unk}, F, extra || {});
}

/* ---- from readings to scores ---- */
function rdScore(x, L, dairy){
  const st = rdCl((x.st - 0.25) / 0.5, 0, 1), q = Math.pow(rdCl(x.q, 0, 1), 0.7);
  const fuel = 100 * (L.ws * st + (1 - L.ws) * q);
  const ease = 1 / (1 + Math.pow(x.load / (420 * L.tol), 1.8));
  const thr = (dairy === 2 ? 6 : 12) * L.lac, pen = dairy ? (dairy === 2 ? 0.6 : 0.4) / (1 + Math.pow(thr / Math.max(0.01, x.lac), 3)) : 0;
  const com = rdCl(100 * ease * (1 - pen), 5, 100);
  return {fuel, com, st, q, ease, pen, all: 100 * Math.pow(rdCl(fuel, 5, 100) / 100, L.w) * Math.pow(com / 100, 1 - L.w)};
}

/* ---- learning ---- */
// How the lifts went: each lift's best set against its own best in the 60 days before; the middle one, as a %.
const RD_STR = {raw: null, m: null};
function rdStrength(){
  let raw = ''; try{ raw = CS.getItem(TR_IDX) || ''; }catch(e){} if(RD_STR.raw === raw) return RD_STR.m;
  const m = new Map(), hist = {};
  trIdx().filter(x => x.s).sort((a, b) => a.s - b.s).slice(-200).forEach(x => { const w = trLoadW(x.id); if(!w) return; const r = [];
    (w.ex || []).forEach(e => { if(e.wu) return; let v = 0; try{ const X = trEx(e.n); (e.sets || []).forEach(s => { v = Math.max(v, csValOf(X, s)); }); }catch(z){} if(!(v > 0)) return;
      const h = hist[e.n] = hist[e.n] || [], best = h.filter(p => p.t >= x.s - 60 * 864e5).reduce((a, p) => Math.max(a, p.v), 0); if(best) r.push(v / best); h.push({t: x.s, v}); });
    r.sort((a, b) => a - b); if(r.length >= 2) m.set(x.id, r[Math.floor(r.length / 2)] * 100); });
  RD_STR.raw = raw; RD_STR.m = m; return m;
}
// One row per rated start: the raw readings (before any personal setting) and what you said after.
const RD_FEAT = new Map();
function rdSig(T){ let s = ''; try{ const d = parseYMD(ymd(new Date(T))); for(let i = 0; i < 4; i++) s += rdHash(CS.getItem(dkey(addDays(d, -i))) || '') + '|'; }catch(e){} return s; }
const RD_H = new Map();
function rdHash(s){ if(!s) return 0; const c = RD_H.get(s); if(c != null) return c; const h = rdHash0(s); if(RD_H.size > 900) RD_H.clear(); RD_H.set(s, h); return h; }
function rdHash0(s){ let h = 5381; for(let i = 0; i < s.length; i += 1) h = (h * 33 ^ s.charCodeAt(i)) | 0; return h; }
function rdRaw(T, wid){
  const k = T + '|' + (wid || ''), sig = rdSig(T), hit = RD_FEAT.get(k); if(hit && hit.sig === sig) return hit.v;
  const P = rdSetup(T, T, wid); let v = null;
  if(P.foods.length) { const S = rdSim(P, T, T); v = Object.assign({}, S.rows[S.rows.length - 1], {gaps: P.gaps.length, P}); }
  if(RD_FEAT.size > 400) RD_FEAT.clear(); RD_FEAT.set(k, {sig, v}); return v;
}
function rdRated(before){
  const out = [], str = rdStrength(); let chk = {}; try{ chk = (JSON.parse(CS.getItem('coachcheckin') || '{}') || {}); chk = chk.days || chk; }catch(e){}
  trIdx().filter(x => x.s && x.s < before).slice(-150).forEach(x => { const w = trLoadW(x.id); if(!w) return;
    const V = trVisits(x);
    V.forEach((v, i) => { if(v.s >= before) return; const p = w.parts ? w.parts[i] : null, gut = p ? p.gut : w.gut, s = V.length === 1 && str.has(x.id) ? str.get(x.id) : null;
      if(!v.en && !(gut && gut.length)) return; const r = rdRaw(v.s, x.id); if(!r) return;
      const c = chk[v.d]; out.push({id: x.id, d: v.d, s: v.s, r, en: v.en || null, gut: gut && gut.length ? gut : null, str: s, am: c && c.energy ? Number(c.energy) : null}); }); });
  return out;
}
const RD_LEARN = new Map();
function rdLearn(before){
  before = before || Date.now() + 1;
  let sig = ''; try{ sig = rdHash(CS.getItem(TR_IDX) || '') + '|' + (rdDairy() || 0) + '|' + (typeof dataEpoch !== 'undefined' ? dataEpoch : 0); }catch(e){}
  // Only sessions before this moment count, so key on how many there are.
  let nb = 0; try{ nb = trIdx().filter(x => x.s && x.s < before).length; }catch(e){}
  const key = nb + '|' + sig; if(RD_LEARN.has(key)) return RD_LEARN.get(key);
  const S = rdRated(before), dairy = rdDairy() || 0, L = Object.assign({}, RD_BASE);
  const E = S.filter(x => x.en), Gu = S.filter(x => x.gut);
  L.n = E.length; L.nGut = Gu.length; L.S = S;
  // 1. How much in the stomach you handle, and 2. how much dairy: a posterior mean over a grid (log scale, prior sd 0.35).
  const post = (rows, prob, yes) => { let a = 0, b = 0; for(let g = -1; g <= 1.001; g += 0.1){ let lp = -g * g / (2 * 0.1225); rows.forEach(x => { const p = rdCl(prob(x, Math.exp(g)), 0.03, 0.97); lp += Math.log(yes(x) ? p : 1 - p); }); x0.push([g, lp]); }
    const mx = Math.max(...x0.map(z => z[1])); x0.forEach(z => { const w = Math.exp(z[1] - mx); a += w * z[0]; b += w; }); x0.length = 0; return Math.exp(a / b); }, x0 = [];
  const bad = (x, k) => k.some(q => x.gut.indexOf(q) >= 0);
  if(Gu.length){ L.tol = post(Gu, (x, m) => 0.03 + 0.8 * (1 - 1 / (1 + Math.pow(x.r.load / (420 * m), 1.8))), x => bad(x, dairy && x.r.lac > 2 ? ['heavy', 'reflux', 'sick'] : ['heavy', 'reflux', 'sick', 'bloat']));
    const D = dairy ? Gu.filter(x => x.r.lac > 2) : []; if(D.length) L.lac = post(D, (x, m) => 0.04 + 0.8 / (1 + Math.pow((dairy === 2 ? 6 : 12) * m / x.r.lac, 3)), x => bad(x, ['bloat', 'sick'])); }
  // 3. Fuel vs comfort, and stores vs recent carbs: which mix lines up best with how sessions went.
  //    Outcome = energy rating (and lifts, when there's something to compare). Allows for how you woke up.
  if(E.length >= 3){
    const Y = E.map(x => { const e = (x.en - 3) / 1.2; return x.str == null ? e : 0.7 * e + 0.3 * rdCl((x.str - 97) / 5, -2, 2); }), Z = E.map(x => x.am ? (x.am - 3.3) / 1 : 0);
    let sw = 0, a = 0, b = 0; const g = [];
    for(let w = 0.3; w <= 0.801; w += 0.05) for(let ws = 0.3; ws <= 0.801; ws += 0.1){
      const X = E.map((x, i) => [1, (rdScore(x.r, {w, ws, tol: L.tol, lac: L.lac}, dairy).all - 70) / 15, Z[i]]);
      g.push([w, ws, rdEvid(X, Y, [0, 0.4, 0.2], [0.5, 0.35, 0.3]) - Math.pow((w - 0.55) / 0.1, 2) / 2 - Math.pow((ws - 0.6) / 0.12, 2) / 2]); }
    const mx = Math.max(...g.map(x => x[2])); g.forEach(x => { const v = Math.exp(x[2] - mx); sw += v; a += v * x[0]; b += v * x[1]; }); L.w = a / sw; L.ws = b / sw;
    // Does it work for you? Average energy in the better-scored half against the rest (each scored as COACH would have on the day's settings now).
    const R = E.map(x => ({en: x.en, all: rdScore(x.r, L, dairy).all})).sort((p, q) => q.all - p.all), h = Math.floor(R.length / 2), av = l => l.reduce((n, x) => n + x.en, 0) / l.length;
    if(h >= 3) L.fit = {hi: av(R.slice(0, h)), lo: av(R.slice(-h)), n: h};
  }
  if(RD_LEARN.size > 60) RD_LEARN.clear(); RD_LEARN.set(key, L); return L;
}
// Log evidence of a small Bayesian line (3 terms, noise sd 1).
function rdEvid(X, Y, m0, sd){
  const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0]; let c = 0;
  for(let j = 0; j < 3; j++){ A[j][j] += 1 / (sd[j] * sd[j]); v[j] += m0[j] / (sd[j] * sd[j]); c += m0[j] * m0[j] / (sd[j] * sd[j]); }
  X.forEach((x, i) => { for(let j = 0; j < 3; j++){ v[j] += x[j] * Y[i]; for(let k = 0; k < 3; k++) A[j][k] += x[j] * x[k]; } c += Y[i] * Y[i]; });
  const L = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let ld = 0; // Cholesky
  for(let i = 0; i < 3; i++) for(let j = 0; j <= i; j++){ let s = A[i][j]; for(let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; if(i === j){ L[i][i] = Math.sqrt(Math.max(1e-9, s)); ld += Math.log(L[i][i]); } else L[i][j] = s / L[j][j]; }
  const z = [0, 0, 0]; let q = 0; for(let i = 0; i < 3; i++){ let s = v[i]; for(let k = 0; k < i; k++) s -= L[i][k] * z[k]; z[i] = s / L[i][i]; q += z[i] * z[i]; }
  return -ld - (c - q) / 2;
}

/* ---- the whole reading for a moment ----
   opts: now (evaluate here), to (how far ahead), add (foods to try), wid */
function rdRead(now, opts){
  opts = opts || {};
  const to = Math.max(now, opts.to || now), P = rdSetup(now, now, opts.wid), L = opts.L || rdLearn(opts.past ? now : null), dairy = rdDairy() || 0;
  if(opts.add) P.foods = P.foods.concat(opts.add).sort((a, b) => a.at - b.at);
  const S = rdSim(P, now, to), rows = S.rows.map(x => Object.assign({t: x.t, raw: x}, rdScore(x, L, dairy)));
  const o = {now, P, L, dairy, rows, M: S.M, x: rows[0]};
  // The likely range: the same food in a faster and a slower stomach, and with lower and higher stores to begin with.
  if(opts.range !== false){
    // And how much food in the stomach bothers you: wide open until you've answered the stomach question a few times.
    const sd = 0.32 / Math.sqrt(1 + L.nGut / 6), q = k => Object.assign({}, L, {tol: L.tol * Math.exp(k * sd)});
    const V = [[0.76, null, q(0.6)], [1.28, null, q(-0.6)], [1, 0.5, L], [1, 0.92, L], [1, null, q(1)], [1, null, q(-1)]].map(v => rdSim(P, now, to, {slow: v[0], g0: v[1]}).rows.map(x => rdScore(x, v[2], dairy)));
    rows.forEach((r, i) => { const l = V.map(v => v[i] ? v[i].all : r.all).concat([r.all]); r.lo = Math.min(...l); r.hi = Math.max(...l); });
    const why = []; let c = 2;
    const y = P.days[2], lowDay = y && y.n && y.t && y.t.kcal && y.k < y.t.kcal * 0.4;
    if(P.gaps.length){ why.push(P.gaps.length === 1 ? 'one of the last 3 days has no food logged' : P.gaps.length + ' of the last 3 days have no food logged'); c -= P.gaps.length > 1 ? 2 : 1; }
    else if(lowDay){ why.push('yesterday looks part-logged'); c--; }
    const near = P.foods.filter(x => x.at > now - 6 * 3600000), noT = near.filter(x => !x.timed).length, noF = near.filter(x => !x.fibKnown && x.k > 80).length;
    if(noT){ why.push('some food has no time'); c--; } if(noF){ why.push(noF === 1 ? 'one food has no fibre figure' : noF + ' foods have no fibre figure'); }
    if(rows[0].hi - rows[0].lo > 22) c--;
    if(L.nGut < 5) why.push('it hasn\u2019t learned your stomach yet');
    c = rdCl(L.nGut < 5 ? Math.min(c, 1) : c, 0, 2); o.conf = {k: c, word: ['Low', 'Medium', 'High'][c], why};
  }
  return o;
}
// The best stretch to start in: from when you're within 3 points of the highest reading ahead, or properly ready (85), whichever is sooner.
function rdWindow(rows){
  let bi = 0; rows.forEach((r, i) => { if(r.all > rows[bi].all + 0.05) bi = i; }); const top = rows[bi].all, ok = Math.min(top - 3, 85);
  let a = bi, b = bi; while(a > 0 && rows[a - 1].all >= ok) a--; while(b < rows.length - 1 && rows[b + 1].all >= ok) b++;
  return {from: rows[a].t, to: rows[b].t, best: rows[bi].t, top, now: a === 0, open: b === rows.length - 1, wait: Math.round((rows[a].t - rows[0].t) / RD_MIN)};
}
const rdRound = t => Math.round(t / (5 * RD_MIN)) * 5 * RD_MIN;
/* What a small, easy carb snack now would do at time `tt`: the smallest one that gets close to the best, or null. */
function rdSnack(now, tt, L){
  const mk = g => ({add: g ? [rdFood({name: 'snack', kcal: g * 4.2, carbs: g, protein: g * 0.03, fat: 0, sugar: g * 0.6, grams: g * 1.6, micros: {fiber: g * 0.04}}, now)] : null, to: tt, range: false, L});
  const at = g => { const r = rdRead(now, mk(g)).rows; return r[r.length - 1].all; }, base = at(0); let best = null;
  [15, 25, 35, 45, 60].map(g => ({g, up: at(g) - base})).forEach(x => { if(x.up >= 3 && (!best || x.up > best.up + 1.5)) best = x; });
  return best;
}
// What's holding it back: the part that would add most if it were perfect.
function rdLimit(o, r){
  const L = o.L, d = o.dairy, x = r.raw, all = r.all, gain = y => rdScore(Object.assign({}, x, y), L, d).all - all;
  const c = [['load', gain({load: 0})], ['recent', gain({q: 1})], ['stores', gain({st: 1})]]; if(d && r.pen > 0.02) c.push(['dairy', gain({lac: 0})]);
  c.sort((p, q) => q[1] - p[1]); return c[0][1] < 4 ? {k: 'none', gain: c[0][1]} : {k: c[0][0], gain: c[0][1]};
}
function rdBurden(load){ return load < 60 ? 'Empty' : load < 170 ? 'Light' : load < 350 ? 'Moderate' : load < 600 ? 'Full' : 'Heavy'; }
function rdWord(n){ return n >= 80 ? 'Ready' : n >= 65 ? 'Good' : n >= 45 ? 'Fair' : 'Low'; }

/* ---- the Fuel Gauge's model, on the new engine ----
   fuelModel keeps its shape (T, src, late, foods, cWin, need...), so everything that reads it carries on.
   Score, word and each food's effect now come from here; `rd` holds the rest. */
function rdUpgrade(m, opts){
  if(!m || opts.v1) return m;
  const past = !!opts.T || m.src === 'done' || m.src === 'live';
  if(!opts.v2 && past && !rdOn(ymd(new Date(m.T)))) return m;
  const at = m.upcoming ? (opts.now || Date.now()) : m.T;
  const horizon = m.upcoming && !opts.lite ? Math.max(at + 240 * RD_MIN, Math.min(m.src === 'plan' && m.timed && !m.late ? m.T + 45 * RD_MIN : 0, at + 10 * 3600000)) : at;
  const o = rdRead(at, {to: horizon, wid: opts.wid, past, L: opts.L, range: opts.range !== false && !opts.lite}), r = o.x; if(!r) return m;
  o.lim = rdLimit(o, r); if(horizon > at) o.win = rdWindow(o.rows);
  if(m.upcoming && m.timed && !m.late && horizon > at) o.plan = o.rows.reduce((b, x) => Math.abs(x.t - m.T) < Math.abs(b.t - m.T) ? x : b, o.rows[0]);
  rdFx(o, r, at);
  const fx = new Map(o.P.foods.filter(x => x.id).map(x => [x.ds + x.id, x]));
  m.foods.forEach(x => { const y = x.id ? fx.get(x.ds + x.id) : o.P.foods.find(z => z.src === 'fuel' && z.name === x.name); x.fx = y ? y.fx : 0; x.up = y ? y.up : 0; x.dn = y ? y.dn : 0; x.left = y ? y.left : 0; });
  return Object.assign(m, {v: 2, at, score: Math.round(r.all), word: rdWord(r.all), fuel: Math.round(r.fuel), com: Math.round(r.com), rd: o});
}
// Each food's share: points of Fuel it's giving now, points of Comfort it's costing now.
function rdFx(o, r, t){
  const L = o.L; let qs = 0, ls = 0, ss = 0, lc = 0;
  o.M.forEach(m => m.foods.forEach(x => { const left = rdRem(m, x.liq, t), age = (t - m.at) / RD_MIN;
    x.left = x.k > 4 ? left : 0; x._l = (x.c * 4 + x.p * 4.6 + x.f * 11 + x.fib * 9 + (x.liq ? x.g * 0.2 : 0)) * left; x._q = x.c * (1 - rdRem(m, x.liq, t + 30 * RD_MIN)) * Math.pow(2, -Math.max(0, age - 60) / 150);
    x._s = x.c * Math.pow(2, -age / 1440); x._c = x.lac * rdLacK(age); qs += x._q; ls += x._l; ss += x._s; lc += x._c; }));
  const F = 100 * (1 - L.ws) * r.q, S = 100 * L.ws * r.st, B = 100 * (1 - r.ease), D = 100 * r.ease * r.pen;
  o.P.foods.forEach(x => { x.up = (qs ? F * (x._q || 0) / qs : 0) + (ss ? S * (x._s || 0) / ss : 0); x.dn = (ls ? B * (x._l || 0) / ls : 0) + (lc ? D * (x._c || 0) / lc : 0); x.left = x.left || 0; x.fx = L.w * x.up - (1 - L.w) * x.dn; });
}
try{ rdStart(); }catch(e){}
