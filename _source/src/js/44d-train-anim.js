/* =====================================================================
   v166: exercise demos as a moving silhouette. No real person, no two-photo
   flick: one figure with a proper body shape (tapered limbs, chest, far-side
   limbs in shadow), posed by joint angles and eased smoothly through the rep.
   Each exercise is sorted into a movement type by its name, equipment and
   muscle (txPattern). Anything that doesn't fit keeps its photos.
   Angles: 0 = straight up, 90 = forward (right), 180 = down. Side view, facing right.
   ===================================================================== */
const TX_L = {shin: 46, thigh: 48, torso: 58, ua: 32, fa: 29, neck: 7, head: 10.5, foot: 15};
const TX_R = {ank: 4.2, knee: 6.4, hip: 9.5, sh: 7.2, el: 5.2, wr: 3.6, chest: 14, waist: 10.5};
const TX_STAND = [96, 186];
// key: {root, at, kit, a, b} plus optional far-leg angles (shin2, thigh2) for split stances, front:true for front view.
const TX_P = {
  squat:     {root: 'ankle', at: TX_STAND, kit: 'backbar', a: {shin: 0, thigh: 0, torso: 4, ua: -150, fa: -25}, b: {shin: 30, thigh: -86, torso: 44, ua: -118, fa: 8}},
  goblet:    {root: 'ankle', at: TX_STAND, kit: 'chestdb', a: {shin: 0, thigh: 0, torso: 2, ua: 160, fa: 20}, b: {shin: 30, thigh: -88, torso: 30, ua: 140, fa: 40}},
  legpress:  {root: 'hip', at: [70, 150], kit: 'sled', a: {thigh: 20, shin: 150, torso: -62, ua: 150, fa: 120}, b: {thigh: 62, shin: 70, torso: -62, ua: 150, fa: 120}},
  lunge:     {root: 'hip', at: [92, 104], kit: 'dbs', a: {thigh: 162, shin: 180, thigh2: 192, shin2: 205, torso: 0, ua: 180, fa: 180},
              b: {thigh: 100, shin: 172, thigh2: 200, shin2: 260, torso: 2, ua: 180, fa: 180}, drop: [0, 34]},
  hinge:     {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 14, thigh: -58, torso: 76, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}},
  rdl:       {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 8, thigh: -18, torso: 78, ua: 180, fa: 180}},
  thrust:    {root: 'hip', at: [104, 150], kit: 'hipbar', a: {thigh: 60, shin: 175, torso: -80, ua: 200, fa: 200}, b: {thigh: 90, shin: 185, torso: -96, ua: 200, fa: 200}, drop: [24, 0]},
  bench:     {root: 'hip', at: [118, 128], kit: 'bench', a: {thigh: 112, shin: 172, torso: -90, ua: 0, fa: 0}, b: {thigh: 112, shin: 172, torso: -90, ua: 146, fa: 10}},
  incline:   {root: 'hip', at: [112, 140], kit: 'incline', a: {thigh: 95, shin: 175, torso: -48, ua: 20, fa: 20}, b: {thigh: 95, shin: 175, torso: -48, ua: 160, fa: 30}},
  fly:       {root: 'hip', at: [118, 128], kit: 'bench', a: {thigh: 112, shin: 172, torso: -90, ua: 0, fa: 0}, b: {thigh: 112, shin: 172, torso: -90, ua: 98, fa: 82}},
  ohp:       {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 0, thigh: 0, torso: -3, ua: 158, fa: 4}, b: {shin: 0, thigh: 0, torso: -6, ua: 4, fa: 2}},
  ohpseat:   {root: 'hip', at: [86, 150], kit: 'seatdb', a: {thigh: 90, shin: 180, torso: -3, ua: 158, fa: 4}, b: {thigh: 90, shin: 180, torso: -5, ua: 4, fa: 2}},
  lateral:   {front: true, kit: 'dbs', a: {arm: 8}, b: {arm: 86}},
  frontraise:{root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 176, fa: 176}, b: {shin: 0, thigh: 0, torso: -4, ua: 88, fa: 86}},
  reardelt:  {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 10, thigh: -30, torso: 76, ua: 172, fa: 172}, b: {shin: 10, thigh: -30, torso: 76, ua: 92, fa: 96}},
  rowbent:   {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 12, thigh: -36, torso: 72, ua: 176, fa: 176}, b: {shin: 12, thigh: -36, torso: 72, ua: 236, fa: 150}},
  rowseat:   {root: 'hip', at: [70, 150], kit: 'cablerow', a: {thigh: 84, shin: 150, torso: 22, ua: 96, fa: 92}, b: {thigh: 84, shin: 150, torso: -6, ua: 196, fa: 96}},
  pulldown:  {root: 'hip', at: [92, 150], kit: 'cable', a: {thigh: 90, shin: 180, torso: -6, ua: 8, fa: 4}, b: {thigh: 90, shin: 180, torso: -16, ua: 150, fa: 20}},
  pullup:    {root: 'hip', at: [94, 122], kit: 'pullbar', hand: [100, 5], a: {thigh: 172, shin: 242, torso: 2}, b: {thigh: 172, shin: 242, torso: 4}, drop: [0, -44]},
  curl:      {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 176, fa: 176}, b: {shin: 0, thigh: 0, torso: -3, ua: 168, fa: 24}},
  preacher:  {root: 'hip', at: [70, 150], kit: 'preacher', a: {thigh: 90, shin: 180, torso: 16, ua: 140, fa: 128}, b: {thigh: 90, shin: 180, torso: 16, ua: 140, fa: 30}},
  pushdown:  {root: 'ankle', at: [86, 186], kit: 'cabletop', a: {shin: 0, thigh: 0, torso: 10, ua: 174, fa: 38}, b: {shin: 0, thigh: 0, torso: 10, ua: 174, fa: 174}},
  ohext:     {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: -10, fa: -160}, b: {shin: 0, thigh: 0, torso: 0, ua: -6, fa: -6}},
  skull:     {root: 'hip', at: [118, 128], kit: 'bench', a: {thigh: 112, shin: 172, torso: -90, ua: -12, fa: -12}, b: {thigh: 112, shin: 172, torso: -90, ua: -24, fa: -150}},
  dip:       {root: 'hip', at: [92, 118], kit: 'dipbars', hand: [100, 119], a: {thigh: 186, shin: 250, torso: 4}, b: {thigh: 186, shin: 250, torso: 18}, drop: [0, 24]},
  pushup:    {root: 'ankle', at: [6, 184], kit: 'floor', hand: [150, 188], a: {shin: 67, thigh: 67, torso: 67}, b: {shin: 79, thigh: 79, torso: 80}},
  legext:    {root: 'hip', at: [80, 140], kit: 'seat', a: {thigh: 90, shin: 178, torso: -8, ua: 180, fa: 120}, b: {thigh: 90, shin: 92, torso: -8, ua: 180, fa: 120}},
  legcurl:   {root: 'hip', at: [86, 140], kit: 'pad', a: {thigh: 92, shin: 92, torso: -90, ua: 170, fa: 100}, b: {thigh: 92, shin: -10, torso: -90, ua: 170, fa: 100}},
  calf:      {root: 'ankle', at: TX_STAND, kit: 'step', a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, drop: [0, -12]},
  crunch:    {root: 'hip', at: [92, 178], kit: 'mat', a: {thigh: 50, shin: 140, torso: -90, ua: -60, fa: -150}, b: {thigh: 50, shin: 140, torso: -40, ua: -10, fa: -140}},
  legraise:  {root: 'hip', at: [92, 122], kit: 'pullbar', hand: [92, 5], a: {thigh: 180, shin: 180, torso: 0}, b: {thigh: 90, shin: 92, torso: -6}},
  plank:     {root: 'ankle', at: [14, 180], kit: 'floor', hand: [134, 188], a: {shin: 79, thigh: 79, torso: 80}, b: {shin: 80, thigh: 80, torso: 81}},
  shrug:     {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, sh: [0, 7]},
  run:       {root: 'hip', at: [92, 96], kit: 'floor', a: {thigh: 140, shin: 200, thigh2: 210, shin2: 250, torso: 8, ua: 210, fa: 120}, b: {thigh: 210, shin: 250, thigh2: 140, shin2: 200, torso: 8, ua: 150, fa: 80}}
};
// Which movement each exercise is. Order matters: the first match wins.
const TX_RULES = [
  [/stretch|smr|foam|circles|mobility|roll ?out the|warm ?up/, null],
  [/kettlebell (press|jerk)|alternating kettlebell press|anti-gravity press/, 'ohp'], [/jm press|svend|squeeze press/, 'bench'],
  [/back extension|hyperextension|superman|reverse hyper/, 'rdl'], [/farmer|suitcase|walking|^walk|stair|elliptical|step mill/, 'run'],
  [/plank|hollow|dead hang|wall sit/, 'plank'], [/treadmill|running|^run|jog|sprint|jump rope|high knee|mountain climber/, 'run'],
  [/leg press|hack squat|sled/, 'legpress'], [/lunge|split squat|step ?up|bulgarian/, 'lunge'], [/goblet/, 'goblet'],
  [/squat|thruster/, 'squat'], [/romanian|rdl|stiff[- ]?leg|good ?morning/, 'rdl'], [/hip thrust|glute bridge|bridge/, 'thrust'],
  [/deadlift|rack pull|kettlebell swing|clean|snatch/, 'hinge'], [/push ?up|press ?up/, 'pushup'], [/\bdips?\b/, 'dip'],
  [/pull ?up|chin ?up|muscle up/, 'pullup'], [/pulldown|pull down|pullover/, 'pulldown'],
  [/hanging leg|hanging knee|leg raise|knee raise|toes to bar/, 'legraise'], [/crunch|sit ?up|ab wheel|rollout|v ?up|russian twist/, 'crunch'],
  [/leg extension/, 'legext'], [/leg curl|hamstring curl|nordic/, 'legcurl'], [/calf/, 'calf'], [/shrug/, 'shrug'],
  [/skull ?crusher|lying triceps|lying tricep/, 'skull'], [/overhead (triceps|tricep)|triceps extension|tricep extension|french press/, 'ohext'],
  [/pushdown|push ?down|kickback/, 'pushdown'], [/preacher/, 'preacher'], [/curl/, 'curl'],
  [/lateral raise|side raise|upright row/, 'lateral'], [/front raise/, 'frontraise'], [/rear delt|reverse fly|face pull|reverse pec/, 'reardelt'],
  [/\bfly|flye|pec deck|crossover|cross over/, 'fly'], [/incline.*(press|bench)|decline.*(press|bench)/, 'incline'],
  [/bench press|floor press|chest press|close grip press|board press/, 'bench'],
  [/seated (cable )?row|cable row|machine row|chest supported row|t ?bar row|seal row/, 'rowseat'], [/row/, 'rowbent'],
  [/seated.*(shoulder|overhead) press|shoulder press \((dumbbell|machine)\)|arnold/, 'ohpseat'], [/overhead press|shoulder press|military press|push press|landmine press/, 'ohp']
];
// Lifts that match no rule fall back on their main muscle, but only with gym kit (stretches and odd drills keep their photos).
const TX_BY_MUSCLE = {Chest: 'bench', Shoulders: 'ohp', Biceps: 'curl', Triceps: 'pushdown', Lats: 'pulldown', 'Upper Back': 'rowbent', 'Lower Back': 'rdl',
  Quads: 'squat', Hamstrings: 'rdl', Glutes: 'thrust', Calves: 'calf', Abs: 'crunch', Traps: 'shrug', Forearms: 'curl'};
const TX_KIT = /^(Barbell|Dumbbell|Machine|Cable|Kettlebell|Plate|EZ Bar|Smith Machine)$/;
const txCache = new Map();
function txPattern(name, x){
  if(txCache.has(name)) return txCache.get(name);
  const n = String(name || '').toLowerCase().replace(/[-_/]+/g, ' ');
  let out;
  for(const r of TX_RULES) if(r[0].test(n)){ out = r[1]; break; }
  if(out === undefined){
    try{ x = x || trEx(name); }catch(e){}
    out = x && TX_KIT.test(x.e) && TX_BY_MUSCLE[x.p] || null;
  }
  txCache.set(name, out);
  return out;
}
const txRad = a => a * Math.PI / 180;
const txDir = (p, a, l) => [p[0] + Math.sin(txRad(a)) * l, p[1] - Math.cos(txRad(a)) * l];
function txIK(s, h, l1, l2, bend){
  const dx = h[0] - s[0], dy = h[1] - s[1], d = Math.max(1, Math.min(Math.hypot(dx, dy), l1 + l2 - .01));
  const a = Math.atan2(dy, dx), c = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
  return [s[0] + Math.cos(a + bend * c) * l1, s[1] + Math.sin(a + bend * c) * l1];
}
// A limb as a tapered capsule: wide at one joint, narrower at the next.
function txCap(p, q, r1, r2, cls){
  const dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, f = v => v.toFixed(1);
  return '<g class="' + cls + '"><path d="M' + f(p[0] + nx * r1) + ' ' + f(p[1] + ny * r1) + 'L' + f(q[0] + nx * r2) + ' ' + f(q[1] + ny * r2) +
    'L' + f(q[0] - nx * r2) + ' ' + f(q[1] - ny * r2) + 'L' + f(p[0] - nx * r1) + ' ' + f(p[1] - ny * r1) + 'Z"/>' +
    '<circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="' + r1 + '"/><circle cx="' + f(q[0]) + '" cy="' + f(q[1]) + '" r="' + r2 + '"/></g>';
}
function txPose(p, t){
  const k = {}; Object.keys(p.a).forEach(n => k[n] = p.a[n] + (p.b[n] - p.a[n]) * t); return k;
}
function txSide(p, t){
  const k = txPose(p, t), d = p.drop ? [p.drop[0] * t, p.drop[1] * t] : [0, 0];
  let ank, knee, hip;
  if(p.root === 'ankle'){ ank = [p.at[0] + d[0], p.at[1] + d[1]]; knee = txDir(ank, k.shin, TX_L.shin); hip = txDir(knee, k.thigh, TX_L.thigh); }
  else { hip = [p.at[0] + d[0], p.at[1] + d[1]]; knee = txDir(hip, k.thigh, TX_L.thigh); ank = txDir(knee, k.shin, TX_L.shin); }
  let knee2 = knee, ank2 = ank;
  if(k.thigh2 != null){ knee2 = txDir(hip, k.thigh2, TX_L.thigh); ank2 = txDir(knee2, k.shin2, TX_L.shin); }
  const lift = p.sh ? [p.sh[0] * t, p.sh[1] * t] : [0, 0];
  let sh = txDir(hip, k.torso, TX_L.torso); sh = [sh[0] + lift[0], sh[1] - lift[1]];
  const neck = txDir(sh, k.torso, TX_L.neck), head = txDir(sh, k.torso, TX_L.neck + TX_L.head);
  let el, wr;
  if(p.hand){ wr = p.hand; el = txIK(sh, wr, TX_L.ua, TX_L.fa, p.root === 'hip' && p.hand[1] < sh[1] ? -1 : 1); }
  else { el = txDir(sh, k.ua, TX_L.ua); wr = txDir(el, k.fa, TX_L.fa); }
  const toe = (q, base) => p.kit === 'floor' && p.hand ? [q[0] - 4, q[1] + 3] : txDir(q, base + 98, TX_L.foot);
  const sideTilt = k.shin != null ? k.shin : 0;
  const off = 3.5, sh2 = [sh[0] - off, sh[1] + 1], el2 = p.hand ? txIK(sh2, [wr[0] - off, wr[1]], TX_L.ua, TX_L.fa, p.root === 'hip' && p.hand[1] < sh[1] ? -1 : 1) : [el[0] - off, el[1] + 1], wr2 = p.hand ? [wr[0] - off, wr[1]] : [wr[0] - off, wr[1] + 1];
  const far = (k.thigh2 != null ? txCap(hip, knee2, TX_R.hip, TX_R.knee, 'f') + txCap(knee2, ank2, TX_R.knee, TX_R.ank, 'f') + txCap(ank2, toe(ank2, k.shin2), TX_R.ank, 2.6, 'f')
              : txCap([hip[0] - off, hip[1]], [knee[0] - off, knee[1]], TX_R.hip, TX_R.knee, 'f') + txCap([knee[0] - off, knee[1]], [ank[0] - off, ank[1]], TX_R.knee, TX_R.ank, 'f')) +
    txCap(sh2, el2, TX_R.sh, TX_R.el, 'f') + txCap(el2, wr2, TX_R.el, TX_R.wr, 'f');
  const near = txCap(hip, sh, TX_R.waist, TX_R.chest, 'n') + txCap(sh, neck, 4.6, 4.2, 'n') + '<circle class="n" cx="' + head[0].toFixed(1) + '" cy="' + head[1].toFixed(1) + '" r="' + TX_L.head + '"/>' +
    txCap(hip, knee, TX_R.hip, TX_R.knee, 'n') + txCap(knee, ank, TX_R.knee, TX_R.ank, 'n') + txCap(ank, toe(ank, sideTilt), TX_R.ank, 2.6, 'n') +
    txCap(sh, el, TX_R.sh, TX_R.el, 'n') + txCap(el, wr, TX_R.el, TX_R.wr, 'n');
  return txKit(p, {hip, sh, wr, ank}) + '<g class="sx-b">' + far + near + '</g>' + txKitFront(p, {sh, wr, hip});
}
function txFront(p, t){
  const k = txPose(p, t), cx = 96, shy = 76;
  const arm = s => { const sh = [cx + s * 15, shy], el = txDir(sh, 180 - s * k.arm, TX_L.ua), wr = txDir(el, 180 - s * (k.arm - 4), TX_L.fa);
    return {g: txCap(sh, el, TX_R.sh, TX_R.el, 'n') + txCap(el, wr, TX_R.el, TX_R.wr, 'n'), wr}; };
  const r = arm(1), l = arm(-1);
  const db = w => '<rect class="kt" x="' + (w[0] - 4).toFixed(1) + '" y="' + (w[1] - 9).toFixed(1) + '" width="8" height="18" rx="3"/>';
  return '<g class="sx-b">' + txCap([cx - 8, 182], [cx - 8, 140], 4.5, 7.5, 'n') + txCap([cx + 8, 182], [cx + 8, 140], 4.5, 7.5, 'n') +
    txCap([cx - 8, 140], [cx - 9, 92], 7.5, 9, 'n') + txCap([cx + 8, 140], [cx + 9, 92], 7.5, 9, 'n') +
    '<path class="n" d="M' + (cx - 11) + ' 132 Q' + (cx - 20) + ' 96 ' + (cx - 17) + ' 76 L' + (cx + 17) + ' 76 Q' + (cx + 20) + ' 96 ' + (cx + 11) + ' 132 Z"/>' +
    txCap([cx, 76], [cx, 64], 4.6, 4.4, 'n') + '<circle class="n" cx="' + cx + '" cy="' + (shy - 21) + '" r="' + TX_L.head + '"/>' + r.g + l.g + '</g>' + db(r.wr) + db(l.wr);
}
// Kit drawn behind the body, and the bits held in the hands in front of it.
function txKit(p, j){
  const r = (x, y, w, h) => '<rect class="kb" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w + '" height="' + h + '" rx="3"/>';
  switch(p.kit){
    case 'bench': return r(30, j.hip[1] + 9, 100, 8) + r(48, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(104, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'incline': return '<path class="kb" d="M60 76 L66 72 L118 150 L112 154 Z"/>' + r(100, 156, 30, 7) + r(110, 163, 6, 27);
    case 'seat': case 'seatdb': return r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + (p.kit === 'seatdb' ? r(j.hip[0] - 24, j.hip[1] - 60, 7, 64) : '');
    case 'cable': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="' + j.wr[0].toFixed(1) + '" y2="0"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'cabletop': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="' + (j.wr[0] + 10).toFixed(1) + '" y2="0"/>';
    case 'cablerow': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="180" y2="' + j.wr[1].toFixed(1) + '"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 50, 8) + r(150, 120, 8, 70);
    case 'sled': return '<rect class="kb" x="' + (j.ank[0] - 3).toFixed(1) + '" y="' + (j.ank[1] - 26).toFixed(1) + '" width="7" height="44" rx="3" transform="rotate(-30 ' + j.ank[0].toFixed(1) + ' ' + j.ank[1].toFixed(1) + ')"/>';
    case 'pullbar': return r(40, 2, 110, 5) + r(44, 2, 5, 188);
    case 'dipbars': return r(80, j.wr[1] + 2, 60, 5) + r(128, j.wr[1] + 2, 5, 190 - j.wr[1]);
    case 'preacher': return '<path class="kb" d="M70 116 L118 92 L122 100 L76 124 Z"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'pad': return r(30, j.hip[1] + 9, 110, 8) + r(48, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(116, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'hipbar': return r(10, 118, 50, 8) + r(28, 126, 6, 64);
    case 'step': return r(70, 186, 50, 6);
    case 'mat': return r(20, 186, 150, 4);
  }
  return '';
}
function txKitFront(p, j){
  const plate = (c, rr) => '<circle class="kt" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + rr + '"/><circle class="kh" cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="2.6"/>';
  const db = c => '<rect class="kt" x="' + (c[0] - 9).toFixed(1) + '" y="' + (c[1] - 4).toFixed(1) + '" width="18" height="8" rx="3"/>';
  switch(p.kit){
    case 'bar': case 'bench': case 'incline': return plate(j.wr, 13);
    case 'backbar': return plate([j.sh[0] - 3, j.sh[1] + 2], 13);
    case 'hipbar': return plate([j.hip[0] + 2, j.hip[1] - 8], 13);
    case 'db': case 'dbs': case 'seatdb': return db(j.wr);
    case 'chestdb': return '<rect class="kt" x="' + (j.wr[0] - 5).toFixed(1) + '" y="' + (j.wr[1] - 10).toFixed(1) + '" width="10" height="20" rx="3"/>';
    case 'cable': case 'cabletop': case 'cablerow': return '<rect class="kt" x="' + (j.wr[0] - 12).toFixed(1) + '" y="' + (j.wr[1] - 2.5).toFixed(1) + '" width="24" height="5" rx="2"/>';
  }
  return '';
}
const TX_DEF = '<defs><linearGradient id="sx-n" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="150" y2="200"><stop offset="0" stop-color="#d7e4ff"/><stop offset=".55" stop-color="#9fd8ff"/><stop offset="1" stop-color="#7fe0b0"/></linearGradient>' +
  '<linearGradient id="sx-f" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="150" y2="200"><stop offset="0" stop-color="#4b5b7d"/><stop offset="1" stop-color="#2d6450"/></linearGradient></defs>';
// One copy of the gradients for every figure (an id inside a hidden list item can't be borrowed by the others).
function txDefs(){
  if(document.getElementById('sx-defs')) return;
  const d = document.createElement('div'); d.id = 'sx-defs'; d.setAttribute('aria-hidden', 'true');
  d.style.cssText = 'position:absolute; width:0; height:0; overflow:hidden;';
  d.innerHTML = '<svg width="0" height="0">' + TX_DEF + '</svg>'; document.body.appendChild(d);
}
function txFrame(key, t){ const p = TX_P[key]; return p.front ? txFront(p, t) : txSide(p, t); }
function txSVG(key, t, cls){
  txDefs();
  return '<svg class="sx-svg ' + (cls || '') + '" viewBox="0 0 192 200" aria-hidden="true"><line class="sx-floor" x1="8" y1="190" x2="184" y2="190"/><g class="sx-fig">' + txFrame(key, t) + '</g></svg>';
}
// The demo on an exercise's own page: plays on a loop, smoothly, while it's on screen.
function txAnimHTML(name){
  const k = txPattern(name); if(!k) return '';
  return '<div class="sx-anim" data-sx="' + k + '">' + txSVG(k, 0) + '</div>';
}
// Thumbnails: the same figure, held mid-rep.
function txThumbSVG(name){ const k = txPattern(name); return k ? txSVG(k, .6, 'th') : ''; }
let txRaf = 0, txT0 = 0;
function txAnimate(){
  if(txRaf) return;
  txT0 = performance.now();
  const step = now => {
    const els = Array.from(document.querySelectorAll('.sx-anim')).filter(e => e.offsetParent !== null);
    if(!els.length){ txRaf = 0; return; }
    let still = false; try{ still = window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(e){}
    els.forEach(e => {
      const per = 2800, x = ((now - txT0) % per) / per;
      const t = still ? .6 : (1 - Math.cos(x * Math.PI * 2)) / 2;     // there and back, eased at both ends
      const g = e.querySelector('.sx-fig'); if(g) g.innerHTML = txFrame(e.dataset.sx, t);
    });
    txRaf = requestAnimationFrame(step);
  };
  txRaf = requestAnimationFrame(step);
}
