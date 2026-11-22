// Mock-up: exercise demos as a smooth, looping silhouette (no real person, no 2-frame flick).
// One jointed figure, posed by angles, eased between two poses forever. Shown on the designs page only.
(function(){
  const L = {shin: 46, thigh: 48, torso: 60, ua: 32, fa: 30, neck: 6, head: 11};
  const W = {shin: 13, thigh: 17, torso: 26, ua: 11, fa: 9};
  const rad = a => a * Math.PI / 180;
  const dir = (p, a, l) => [p[0] + Math.sin(rad(a)) * l, p[1] - Math.cos(rad(a)) * l];
  const lerp = (a, b, t) => a + (b - a) * t;
  // Two-link reach: elbow for a hand that has to stay put (push-ups, rows).
  function ik(s, h, l1, l2, bend){
    const dx = h[0] - s[0], dy = h[1] - s[1], d = Math.min(Math.hypot(dx, dy), l1 + l2 - .01);
    const a = Math.atan2(dy, dx), c = Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d));
    return [s[0] + Math.cos(a + bend * c) * l1, s[1] + Math.sin(a + bend * c) * l1];
  }
  // Poses: angles from straight up (0 up, 90 forward/right, 180 down). Root is the ankle (standing) or hip (seated / lying).
  const P = {
    'Squat': {root: 'ankle', at: [92, 186], kit: 'backbar',
      a: {shin: 0, thigh: 0, torso: 4, ua: -160, fa: -20}, b: {shin: 28, thigh: -84, torso: 42, ua: -120, fa: 10}},
    'Deadlift': {root: 'ankle', at: [92, 186], kit: 'bar',
      a: {shin: 16, thigh: -62, torso: 74, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}},
    'Bench Press': {root: 'hip', at: [120, 128], kit: 'bench',
      a: {thigh: 115, shin: 172, torso: -90, ua: 0, fa: 0}, b: {thigh: 115, shin: 172, torso: -90, ua: 150, fa: 10}},
    'Overhead Press': {root: 'ankle', at: [92, 186], kit: 'bar',
      a: {shin: 0, thigh: 0, torso: -3, ua: 158, fa: 4}, b: {shin: 0, thigh: 0, torso: -6, ua: 4, fa: 2}},
    'Bicep Curl': {root: 'ankle', at: [92, 186], kit: 'db',
      a: {shin: 0, thigh: 0, torso: 0, ua: 176, fa: 176}, b: {shin: 0, thigh: 0, torso: -3, ua: 170, fa: 25}},
    'Lat Pulldown': {root: 'hip', at: [92, 150], kit: 'cable',
      a: {thigh: 90, shin: 180, torso: -6, ua: 8, fa: 4}, b: {thigh: 90, shin: 180, torso: -14, ua: 150, fa: 20}},
    'Push Up': {root: 'ankle', at: [6, 184], kit: 'floor', hand: [150, 188],
      a: {shin: 67, thigh: 67, torso: 67}, b: {shin: 79, thigh: 79, torso: 80}},
    'Lateral Raise': {front: true, kit: 'db', a: {arm: 8}, b: {arm: 86}}
  };
  function pose(p, t){
    const k = {}; Object.keys(p.a).forEach(n => k[n] = lerp(p.a[n], p.b[n], t)); return k;
  }
  const seg = (a, b, w) => '<line x1="' + a[0].toFixed(1) + '" y1="' + a[1].toFixed(1) + '" x2="' + b[0].toFixed(1) + '" y2="' + b[1].toFixed(1) + '" stroke-width="' + w + '"/>';
  function drawSide(p, t){
    const k = pose(p, t); let ank, knee, hip;
    if(p.root === 'ankle'){ ank = p.at; knee = dir(ank, k.shin, L.shin); hip = dir(knee, k.thigh, L.thigh); }
    else { hip = p.at; knee = dir(hip, k.thigh, L.thigh); ank = dir(knee, k.shin, L.shin); }
    const sh = dir(hip, k.torso, L.torso), head = dir(sh, k.torso, L.neck + L.head);
    let el, wr;
    if(p.hand){ wr = p.hand; el = ik(sh, wr, L.ua, L.fa, 1); }
    else { el = dir(sh, k.ua, L.ua); wr = dir(el, k.fa, L.fa); }
    const toe = p.root === 'hip' && p.kit === 'bench' ? dir(ank, 100, 12) : [ank[0] + 13, ank[1] + 2];
    let kit = '', back = '';
    if(p.kit === 'bar') kit = '<line x1="' + (wr[0] - 1) + '" y1="' + (wr[1] - 30) + '" x2="' + (wr[0] - 1) + '" y2="' + (wr[1] + 30) + '" class="eq" stroke-width="0"/><circle cx="' + wr[0] + '" cy="' + wr[1] + '" r="13" class="plate"/><circle cx="' + wr[0] + '" cy="' + wr[1] + '" r="3" class="hub"/>';
    if(p.kit === 'backbar') kit = '<circle cx="' + (sh[0] - 4) + '" cy="' + (sh[1] + 2) + '" r="13" class="plate"/><circle cx="' + (sh[0] - 4) + '" cy="' + (sh[1] + 2) + '" r="3" class="hub"/>';
    if(p.kit === 'db') kit = '<rect x="' + (wr[0] - 9) + '" y="' + (wr[1] - 4) + '" width="18" height="8" rx="3" class="plate"/>';
    if(p.kit === 'bench') back = '<rect x="34" y="' + (hip[1] + 9) + '" width="96" height="8" rx="4" class="eq2"/><rect x="50" y="' + (hip[1] + 17) + '" width="6" height="' + (190 - hip[1] - 17) + '" class="eq2"/><rect x="106" y="' + (hip[1] + 17) + '" width="6" height="' + (190 - hip[1] - 17) + '" class="eq2"/>' +
      '<circle cx="' + wr[0] + '" cy="' + wr[1] + '" r="12" class="plate"/>';
    if(p.kit === 'cable') back = '<line x1="' + wr[0] + '" y1="' + wr[1] + '" x2="' + wr[0] + '" y2="0" class="cab"/><rect x="' + (wr[0] - 22) + '" y="' + (wr[1] - 3) + '" width="44" height="5" rx="2" class="plate"/>' +
      '<rect x="68" y="' + (hip[1] + 9) + '" width="44" height="8" rx="4" class="eq2"/><rect x="86" y="' + (hip[1] + 17) + '" width="6" height="' + (186 - hip[1] - 17) + '" class="eq2"/>';
    return back + '<g class="sil">' + seg(ank, knee, W.shin) + seg(knee, hip, W.thigh) + seg(ank, toe, 7) + seg(hip, sh, W.torso) + seg(sh, el, W.ua) + seg(el, wr, W.fa) + '</g>' +
      '<circle cx="' + head[0].toFixed(1) + '" cy="' + head[1].toFixed(1) + '" r="' + L.head + '" class="silh"/>' + kit;
  }
  function drawFront(p, t){
    const k = pose(p, t), cx = 92, shy = 74;
    const arm = s => { const sh = [cx + s * 15, shy], el = dir(sh, 180 - s * k.arm, L.ua), wr = dir(el, 180 - s * (k.arm - 4), L.fa);
      return {g: seg(sh, el, W.ua) + seg(el, wr, W.fa), wr}; };
    const r = arm(1), l = arm(-1);
    const db = w => '<rect x="' + (w[0] - 4) + '" y="' + (w[1] - 9) + '" width="8" height="18" rx="3" class="plate"/>';
    return '<g class="sil">' + seg([cx - 8, 186], [cx - 7, 132], 14) + seg([cx + 8, 186], [cx + 7, 132], 14) + seg([cx, 132], [cx, shy + 4], 30) + r.g + l.g + '</g>' +
      '<circle cx="' + cx + '" cy="' + (shy - 18) + '" r="' + L.head + '" class="silh"/>' + db(r.wr) + db(l.wr);
  }
  const ease = x => (1 - Math.cos(x * Math.PI * 2)) / 2;   // smooth there-and-back, no snap
  let raf = 0;
  window.EX_ANIM = function(){
    const old = document.getElementById('ea-over'); if(old) old.remove();
    const el = document.createElement('div'); el.id = 'ea-over';
    const names = Object.keys(P);
    el.innerHTML = '<style>' +
      '#ea-over{position:fixed; inset:0; z-index:99990; overflow-y:auto; background:#07080b; padding:20px 16px 120px; font-family:var(--ui); color:var(--t1);}' +
      '#ea-over h1{font:700 30px var(--display); margin:6px 0 4px; background:linear-gradient(100deg,#fff 30%,#bcd0ff); -webkit-background-clip:text; background-clip:text; color:transparent;}' +
      '#ea-over p{color:var(--t2); font-size:14px; margin:0 0 16px; line-height:1.45;}' +
      '.ea-x{position:sticky; top:0; float:right; width:40px; height:40px; border-radius:50%; border:0.5px solid rgba(255,255,255,.12); background:rgba(20,23,29,.9); color:#fff; font-size:18px;}' +
      '.ea-g{display:grid; grid-template-columns:1fr 1fr; gap:10px;}' +
      '.ea-c{border-radius:22px; padding:10px 10px 12px; background:radial-gradient(90% 70% at 50% 40%, rgba(110,150,255,.18), transparent 70%), rgba(20,23,29,.8); border:0.5px solid rgba(255,255,255,.08); text-align:center;}' +
      '.ea-c svg{width:100%; height:auto; display:block;} .ea-c b{font-size:13px;}' +
      '.ea-c .sil line{stroke:url(#ea-grad); stroke-linecap:round;} .ea-c .silh{fill:url(#ea-grad);}' +
      '.ea-c .plate{fill:#3a4252; stroke:#59647a; stroke-width:1.5;} .ea-c .hub{fill:#8b95ad;} .ea-c .eq2{fill:#2a303b;} .ea-c .cab{stroke:#59647a; stroke-width:1.5;}' +
      '.ea-c .flr{stroke:rgba(255,255,255,.08); stroke-width:2;}' +
      '</style><button class="ea-x" onclick="document.getElementById(\'ea-over\').remove()">✕</button><h1>Exercise demos</h1>' +
      '<p>A clean silhouette instead of a real person, moving smoothly through the whole rep on a loop. One figure, posed for each type of movement. Here are 8; every exercise would get one.</p>' +
      '<svg width="0" height="0" style="position:absolute"><defs><linearGradient id="ea-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="184" y2="200"><stop offset="0" stop-color="#bcd0ff"/><stop offset="1" stop-color="#7fe0b0"/></linearGradient></defs></svg>' +
      '<div class="ea-g">' + names.map((n, i) => '<div class="ea-c"><svg viewBox="0 0 184 200"><line x1="6" y1="190" x2="178" y2="190" class="flr"/><g id="ea-' + i + '"></g></svg><b>' + n + '</b></div>').join('') + '</div>';
    document.body.appendChild(el);
    const t0 = performance.now();
    cancelAnimationFrame(raf);
    const frame = now => {
      if(!document.getElementById('ea-over')) return;
      names.forEach((n, i) => { const p = P[n], per = n === 'Push Up' ? 2200 : 2600;
        const x = ease(((now - t0) / per + i * .13) % 1);
        document.getElementById('ea-' + i).innerHTML = p.front ? drawFront(p, x) : drawSide(p, x); });
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  };
})();
