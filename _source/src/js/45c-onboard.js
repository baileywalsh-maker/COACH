/* ---------- v183: first open for someone new ----------
   Anyone opening COACH from the link with nothing saved gets a short set-up on the
   launch canvas: Welcome, name, goal, body, activity, then "Your plan is ready".
   It writes the same profile the Profile sheet writes (calorieprofile, merged), logs
   the weight, sets the target from the formula, and marks coachonboard:done.
   A phone that already has a profile or any food never sees it (Bailey's never will). */
const OB_KEY = 'coachonboard:done';
let obS = null;
function obNeeded(){
  if(CS.getItem(OB_KEY)) return false;
  const p = loadProfile(); if(p && p.age && p.weight) return false;
  try{ if(CS.keys().some(k => /^calorielog:/.test(k))) return false; }catch(e){}
  return true;
}
const OB_GOALS = [['lose', '🔥', 'Lose fat', 'About 0.5 kg a week, keep your muscle'], ['maintain', '⚖️', 'Stay where I am', 'Hold your weight and eat well'], ['build', '💪', 'Build muscle', 'A lean bulk, about 0.25 kg a week']];
const OB_ACT = [['1.2', 'Mostly sitting', 'Desk job, little exercise'], ['1.375', 'Light', 'Exercise 1–3 times a week'], ['1.55', 'Moderate', 'Exercise 3–5 times a week'], ['1.725', 'Active', 'Exercise 6–7 times a week'], ['1.9', 'Very active', 'Physical job and training']];
function obOpen(step){
  obS = obS || {step: 0, name: '', goal: 'build', sex: 'male', age: '', height: '', weight: '', activity: '1.55'};
  if(step != null) obS.step = step;
  const el = lnEl(); el.classList.remove('out', 'night'); el.style.display = '';
  document.documentElement.classList.add('ln-lock'); window.COACH_LAUNCH_ON = true;
  const box = document.getElementById('ln-in'); box.className = 'ln-in ob';
  const dots = n => '<div class="ob-dots">' + [0, 1, 2, 3, 4, 5].map(i => '<i class="' + (i === n ? 'on' : '') + '"></i>').join('') + '</div>';
  const back = '<button class="ob-back" data-ob="back" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="m15 6-6 6 6 6"/></svg></button>';
  const s = obS, n = s.step;
  let h = '';
  if(n === 0) h = '<div class="ob-w"><div class="ob-orb"><b>C</b></div><h1 class="ob-h ln-rise" style="--d:1">Welcome to COACH</h1>' +
    '<p class="ob-p ln-rise" style="--d:2">Food, water and training in one place. Set-up takes about a minute, and everything stays on this device unless you link another.</p>' +
    '<div class="ob-foot ln-rise" style="--d:3">' + dots(0) + '<button class="ob-cta" data-ob="next">Create my profile</button>' +
    '<button class="ob-ghost ob-link" data-ob="link">I already use COACH: link this ' + linkKind() + '</button><button class="ob-ghost" data-ob="trainer">I\'m a personal trainer</button></div></div>';
  else if(n === 1) h = '<div class="ob-w">' + back + '<div class="ob-q ln-rise" style="--d:0">What should we call you?</div><p class="ob-qs ln-rise" style="--d:1">Just your first name.</p>' +
    '<input class="ob-in ln-rise" style="--d:2" id="ob-name" autocomplete="given-name" placeholder="Your name" value="' + esc(s.name) + '">' +
    '<div class="ob-foot">' + dots(1) + '<button class="ob-cta" data-ob="next">Continue</button></div></div>';
  else if(n === 2) h = '<div class="ob-w">' + back + '<div class="ob-q ln-rise" style="--d:0">What are you working toward?</div><p class="ob-qs ln-rise" style="--d:1">COACH sets your calories and protein from this. You can change it any time.</p>' +
    OB_GOALS.map((g, i) => '<button class="ob-opt ln-rise' + (s.goal === g[0] ? ' on' : '') + '" style="--d:' + (i + 2) + '" data-goal="' + g[0] + '"><span class="ob-oi">' + g[1] + '</span><span><b>' + g[2] + '</b><small>' + g[3] + '</small></span></button>').join('') +
    '<div class="ob-foot">' + dots(2) + '<button class="ob-cta" data-ob="next">Continue</button></div></div>';
  else if(n === 3) h = '<div class="ob-w">' + back + '<div class="ob-q ln-rise" style="--d:0">About you</div><p class="ob-qs ln-rise" style="--d:1">Used to work out what your body burns. Kept on your phone.</p>' +
    '<div class="ob-seg ln-rise" style="--d:2">' + [['male', 'Male'], ['female', 'Female']].map(x => '<button data-sex="' + x[0] + '" class="' + (s.sex === x[0] ? 'on' : '') + '">' + x[1] + '</button>').join('') + '</div>' +
    '<div class="ob-nums ln-rise" style="--d:3">' + [['age', 'Age', 'years', 13, 100], ['height', 'Height', 'cm', 120, 230], ['weight', 'Weight', 'kg', 30, 300]].map(f =>
      '<label class="ob-num"><span>' + f[1] + '</span><input id="ob-' + f[0] + '" type="number" inputmode="decimal" min="' + f[3] + '" max="' + f[4] + '" step="' + (f[0] === 'weight' ? '0.1' : '1') + '" value="' + esc(String(s[f[0]])) + '" placeholder="–"><em>' + f[2] + '</em></label>').join('') + '</div>' +
    '<div class="ob-err" id="ob-err"></div><div class="ob-foot">' + dots(3) + '<button class="ob-cta" data-ob="next">Continue</button></div></div>';
  else if(n === 4) h = '<div class="ob-w">' + back + '<div class="ob-q ln-rise" style="--d:0">How active are you?</div><p class="ob-qs ln-rise" style="--d:1">Count your job and your training together.</p>' +
    OB_ACT.map((a, i) => '<button class="ob-opt sm ln-rise' + (s.activity === a[0] ? ' on' : '') + '" style="--d:' + (i + 2) + '" data-act="' + a[0] + '"><span><b>' + a[1] + '</b><small>' + a[2] + '</small></span></button>').join('') +
    '<div class="ob-foot">' + dots(4) + '<button class="ob-cta" data-ob="next">See my plan</button></div></div>';
  else {
    const plan = obPlan();
    const C = 2 * Math.PI * 86;
    h = '<div class="ob-w">' + back + '<div class="ob-q ln-rise" style="--d:0">' + (s.name ? esc(s.name) + ', your' : 'Your') + ' plan is ready</div><p class="ob-qs ln-rise" style="--d:1">Built from your age, height, weight and how active you are. It learns from your weigh-ins as you go.</p>' +
      '<div class="ob-plan ln-rise" style="--d:2"><div class="ob-pr"><svg viewBox="0 0 196 196"><defs><linearGradient id="obg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#bff3d9"/><stop offset=".6" stop-color="#7fe0b0"/><stop offset="1" stop-color="#8fb4ff"/></linearGradient></defs>' +
      '<circle cx="98" cy="98" r="86" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="12"/><circle class="ob-arc" cx="98" cy="98" r="86" fill="none" stroke="url(#obg)" stroke-width="12" stroke-linecap="round" style="stroke-dasharray:' + C.toFixed(1) + ';--off:' + (C * .18).toFixed(1) + ';stroke-dashoffset:' + C.toFixed(1) + '"/></svg>' +
      '<div class="ob-pc"><b id="ob-kcal">0</b><span>kcal a day</span></div></div>' +
      '<div class="ob-trio"><div><b>' + plan.protein + ' g</b><span>protein</span></div><div><b>' + plan.water + ' L</b><span>water</span></div><div><b>' + plan.pace + '</b><span>' + plan.paceL + '</span></div></div></div>' +
      '<div class="ob-foot">' + dots(5) + '<button class="ob-cta" data-ob="done">Start using COACH</button></div></div>';
  }
  box.innerHTML = h; box.scrollTop = 0;
  if(n === 5){ const k = document.getElementById('ob-kcal'), to = obPlan().kcal, t0 = performance.now() + 350;
    const f = now => { const q = Math.max(0, Math.min(1, (now - t0) / 1200)); k.textContent = fmtK(Math.round(to * (1 - Math.pow(1 - q, 4)))); if(q < 1) requestAnimationFrame(f); }; requestAnimationFrame(f);
    requestAnimationFrame(() => requestAnimationFrame(() => { const a = box.querySelector('.ob-arc'); if(a) a.style.strokeDashoffset = a.style.getPropertyValue('--off'); })); }
  const take = () => { const g = id => { const e = document.getElementById(id); return e ? e.value : undefined; };
    if(n === 1) s.name = String(g('ob-name') || '').trim().slice(0, 30);
    if(n === 3){ s.age = g('ob-age'); s.height = g('ob-height'); s.weight = g('ob-weight'); } };
  box.querySelectorAll('[data-goal]').forEach(b => b.onclick = () => { s.goal = b.dataset.goal; box.querySelectorAll('[data-goal]').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){} });
  box.querySelectorAll('[data-act]').forEach(b => b.onclick = () => { s.activity = b.dataset.act; box.querySelectorAll('[data-act]').forEach(x => x.classList.toggle('on', x === b)); try{ tick(); }catch(e){} });
  box.querySelectorAll('[data-sex]').forEach(b => b.onclick = () => { take(); s.sex = b.dataset.sex; box.querySelectorAll('[data-sex]').forEach(x => x.classList.toggle('on', x === b)); });
  box.querySelectorAll('[data-ob]').forEach(b => b.onclick = () => {
    const a = b.dataset.ob; take(); try{ tick(); }catch(e){}
    if(a === 'back') return obOpen(Math.max(0, n - 1));
    if(a === 'link') return linkCard();
    if(a === 'trainer'){ try{ return ptTrainerStart(); }catch(e){ return; } }
    if(a === 'next'){
      if(n === 3){ const age = Number(s.age), ht = Number(s.height), wt = Number(s.weight), er = document.getElementById('ob-err');
        if(!(age >= 13 && age <= 100) || !(ht >= 120 && ht <= 230) || !(wt >= 30 && wt <= 300)){ if(er) er.textContent = 'Add your age, height (cm) and weight (kg).'; return; } }
      return obOpen(n + 1);
    }
    if(a === 'done') obFinish();
  });
  const ni = document.getElementById('ob-name'); if(ni) ni.onkeydown = e => { if(e.key === 'Enter') box.querySelector('[data-ob=next]').click(); };
}
function obProfile(){
  const s = obS;
  return {name: s.name || undefined, sex: s.sex, age: Number(s.age), height: Number(s.height), weight: Number(s.weight), activity: Number(s.activity),
    goal: s.goal, pace: 'moderate', healthFloor: typeof HEALTH_FLOOR_DEFAULT !== 'undefined' ? HEALTH_FLOOR_DEFAULT : 75,
    proteinFloorPct: typeof PROTEIN_FLOOR_PCT_DEFAULT !== 'undefined' ? PROTEIN_FLOOR_PCT_DEFAULT : 90};
}
// The same sums the Profile sheet uses (bmrFor, activityFactor), shown before anything is saved.
function obPlan(){
  const p = obProfile();
  const adj = {lose: -0.20, maintain: 0, build: 0.15}[p.goal] || 0;
  let kcal = bmrFor(p) * activityFactor(p.activity) * (1 + adj);
  kcal = Math.max(p.sex === 'female' ? 1200 : 1500, Math.round(kcal / 10) * 10);
  const m = macrosFor(kcal);
  const water = (Math.round(p.weight * 35 / 100) / 10).toFixed(1);
  return {kcal, protein: Math.round(m.protein), water, pace: p.goal === 'lose' ? '−0.5' : p.goal === 'build' ? '+0.25' : '±0', paceL: 'kg a week'};
}
function obFinish(){
  const p = obProfile(), prev = loadProfile(), plan = obPlan();
  saveProfile(Object.assign({}, prev, p));
  try{ pushWeight(p.weight); }catch(e){}
  try{ setTargets(macrosFor(plan.kcal), 'manual', 'Set from your profile when you joined COACH.'); }catch(e){}
  lsSet(OB_KEY, todayYMD());
  try{ CS.setItem(LAUNCH_DAY, todayYMD()); }catch(e){}   // today's morning page would ask the same things again
  try{ buzz('big'); sfx('dayDone'); }catch(e){}
  obS = null;
  lnClose('eat');
  try{ renderDay(); }catch(e){}
}
