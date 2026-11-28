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
  squat:     {root: 'ankle', at: TX_STAND, kit: 'backbar', grip: 'back', a: {shin: 0, thigh: 0, torso: 4, ua: -150, fa: -25}, b: {shin: 30, thigh: -86, torso: 44, ua: -118, fa: 8}},
  goblet:    {root: 'ankle', at: TX_STAND, kit: 'chestdb', grip: 'chest', a: {shin: 0, thigh: 0, torso: 2, ua: 160, fa: 20}, b: {shin: 30, thigh: -88, torso: 30, ua: 140, fa: 40}},
  legpress:  {root: 'hip', at: [70, 150], kit: 'sled', a: {thigh: 20, shin: 150, torso: -62, ua: 150, fa: 120}, b: {thigh: 62, shin: 70, torso: -62, ua: 150, fa: 120}},
  lunge:     {root: 'hip', at: [92, 104], kit: 'dbs', a: {thigh: 162, shin: 180, thigh2: 192, shin2: 205, torso: 0, ua: 180, fa: 180},
              b: {thigh: 100, shin: 172, thigh2: 200, shin2: 260, torso: 2, ua: 180, fa: 180}, drop: [0, 34]},
  hinge:     {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 20, thigh: -66, torso: 80, ua: 196, fa: 196}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}},
  rdl:       {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 8, thigh: -18, torso: 78, ua: 180, fa: 180}},
  thrust:    {root: 'hip', at: [104, 150], kit: 'hipbar', grip: 'hips', a: {thigh: 60, shin: 175, torso: -80, ua: 200, fa: 200}, b: {thigh: 90, shin: 185, torso: -96, ua: 200, fa: 200}, drop: [24, 0]},
  bench:     {root: 'hip', at: [118, 128], kit: 'bench', a: {thigh: 112, shin: 172, torso: -90, ua: 0, fa: 0}, b: {thigh: 112, shin: 172, torso: -90, ua: 146, fa: 10}},
  incline:   {root: 'hip', at: [112, 140], kit: 'incline', a: {thigh: 95, shin: 175, torso: -48, ua: 20, fa: 20}, b: {thigh: 95, shin: 175, torso: -48, ua: 160, fa: 30}},
  fly:       {root: 'hip', at: [118, 128], kit: 'benchdb', a: {thigh: 112, shin: 172, torso: -90, ua: 0, fa: 0, al: 1}, b: {thigh: 112, shin: 172, torso: -90, ua: 30, fa: 10, al: .3}},
  ohp:       {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 0, thigh: 0, torso: -3, ua: 158, fa: 4}, b: {shin: 0, thigh: 0, torso: -6, ua: 4, fa: 2}},
  // v173: machines and cables done the way they're really done (seated presses, pec deck, standing crossovers).
  chestpress:   {root: 'hip', at: [70, 150], kit: 'mseat', a: {thigh: 90, shin: 180, torso: -6, ua: 205, fa: 88}, b: {thigh: 90, shin: 180, torso: -6, ua: 92, fa: 90}},
  chestpressinc:{root: 'hip', at: [70, 150], kit: 'mseat', a: {thigh: 90, shin: 180, torso: -8, ua: 212, fa: 62}, b: {thigh: 90, shin: 180, torso: -8, ua: 58, fa: 56}},
  chestpressdec:{root: 'hip', at: [70, 150], kit: 'mseat', a: {thigh: 90, shin: 180, torso: -6, ua: 196, fa: 112}, b: {thigh: 90, shin: 180, torso: -6, ua: 122, fa: 122}},
  flyseat:      {root: 'hip', at: [70, 150], kit: 'mseat', a: {thigh: 90, shin: 180, torso: -6, ua: 92, fa: 90, al: .3}, b: {thigh: 90, shin: 180, torso: -6, ua: 92, fa: 90, al: 1}},
  reardeltseat: {root: 'hip', at: [70, 150], kit: 'chestpad', a: {thigh: 90, shin: 180, torso: 4, ua: 92, fa: 90, al: 1}, b: {thigh: 90, shin: 180, torso: 4, ua: 92, fa: 90, al: .25}},
  flystand:     {root: 'ankle', at: TX_STAND, kit: 'cablefly', a: {shin: 0, thigh: 0, torso: 12, ua: 70, fa: 80, al: .3}, b: {shin: 0, thigh: 0, torso: 12, ua: 145, fa: 150, al: 1}},
  legcurlseat:  {root: 'hip', at: [80, 140], kit: 'seat', roller: true, rollBack: true, a: {thigh: 90, shin: 94, torso: -8, ua: 180, fa: 120}, b: {thigh: 90, shin: 200, torso: -8, ua: 180, fa: 120}},
  kickleg:      {root: 'ankle', at: TX_STAND, kit: 'floor', a: {shin: 0, thigh: 0, thigh2: 180, shin2: 186, torso: 34, ua: 150, fa: 120}, b: {shin: 0, thigh: 0, thigh2: 232, shin2: 222, torso: 34, ua: 150, fa: 120}},
  ohpseat:   {root: 'hip', at: [86, 150], kit: 'seatdb', a: {thigh: 90, shin: 180, torso: -3, ua: 158, fa: 4}, b: {thigh: 90, shin: 180, torso: -5, ua: 4, fa: 2}},
  lateral:   {front: true, kit: 'dbs', a: {arm: 8}, b: {arm: 86}},
  frontraise:{root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 176, fa: 176}, b: {shin: 0, thigh: 0, torso: -4, ua: 88, fa: 86}},
  reardelt:  {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 10, thigh: -30, torso: 76, ua: 176, fa: 170, al: 1}, b: {shin: 10, thigh: -30, torso: 76, ua: 180, fa: 176, al: .25}},
  rowbent:   {root: 'ankle', at: TX_STAND, kit: 'bar', a: {shin: 12, thigh: -36, torso: 72, ua: 176, fa: 176}, b: {shin: 12, thigh: -36, torso: 72, ua: 236, fa: 150}},
  rowseat:   {root: 'hip', at: [70, 150], kit: 'cablerow', a: {thigh: 84, shin: 150, torso: 22, ua: 96, fa: 92}, b: {thigh: 84, shin: 150, torso: -6, ua: 196, fa: 96}},
  pulldown:  {root: 'hip', at: [92, 150], kit: 'cable', a: {thigh: 90, shin: 180, torso: -6, ua: 8, fa: 4}, b: {thigh: 90, shin: 180, torso: -16, ua: 150, fa: 20}},
  pullup:    {root: 'hip', at: [94, 106], kit: 'pullbar', hand: [100, -14],  a: {thigh: 172, shin: 242, torso: 2}, b: {thigh: 172, shin: 242, torso: 4}, drop: [0, -44]},
  curl:      {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 176, fa: 176}, b: {shin: 0, thigh: 0, torso: -3, ua: 168, fa: 24}},
  preacher:  {root: 'hip', at: [70, 150], kit: 'preacher', a: {thigh: 90, shin: 180, torso: 16, ua: 140, fa: 128}, b: {thigh: 90, shin: 180, torso: 16, ua: 140, fa: 30}},
  pushdown:  {root: 'ankle', at: [86, 186], kit: 'cabletop', a: {shin: 0, thigh: 0, torso: 10, ua: 174, fa: 38}, b: {shin: 0, thigh: 0, torso: 10, ua: 174, fa: 174}},
  ohext:     {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: -10, fa: -160}, b: {shin: 0, thigh: 0, torso: 0, ua: 6, fa: 8}},
  skull:     {root: 'hip', at: [118, 128], kit: 'bench', a: {thigh: 112, shin: 172, torso: -90, ua: -12, fa: -12}, b: {thigh: 112, shin: 172, torso: -90, ua: -24, fa: -150}},
  dip:       {root: 'hip', at: [92, 100], kit: 'dipbars', hand: [100, 101], bend: -1, a: {thigh: 186, shin: 262, torso: 4}, b: {thigh: 186, shin: 262, torso: 18}, drop: [0, 24]},
  pushup:    {root: 'ankle', at: [6, 184], kit: 'floor', hand: [150, 188], a: {shin: 67, thigh: 67, torso: 67}, b: {shin: 79, thigh: 79, torso: 80}},
  legext:    {root: 'hip', at: [80, 140], kit: 'seat', roller: true, a: {thigh: 90, shin: 178, torso: -8, ua: 180, fa: 120}, b: {thigh: 90, shin: 92, torso: -8, ua: 180, fa: 120}},
  legcurl:   {root: 'hip', at: [86, 140], kit: 'pad', prone: true, roller: true, a: {thigh: 92, shin: 92, torso: -90, ua: 170, fa: 100}, b: {thigh: 92, shin: -10, torso: -90, ua: 170, fa: 100}},
  calf:      {root: 'ankle', at: TX_STAND, kit: 'step', toe: [96, 140], a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, drop: [0, -12]},
  crunch:    {root: 'hip', at: [92, 178], kit: 'mat', a: {thigh: 50, shin: 140, torso: -90, ua: -60, fa: -150}, b: {thigh: 50, shin: 140, torso: -40, ua: -10, fa: -140}},
  legraise:  {root: 'hip', at: [92, 90], kit: 'pullbar', hand: [92, -30],  a: {thigh: 180, shin: 180, torso: 0}, b: {thigh: 90, shin: 92, torso: -6}},
  plank:     {root: 'ankle', at: [14, 180], kit: 'floor', hand: [134, 188], a: {shin: 79, thigh: 79, torso: 80}, b: {shin: 80, thigh: 80, torso: 81}},
  shrug:     {root: 'ankle', at: TX_STAND, kit: 'db', a: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, b: {shin: 0, thigh: 0, torso: 0, ua: 180, fa: 180}, sh: [0, 7]},
  run:       {root: 'hip', at: [92, 96], kit: 'floor', a: {thigh: 140, shin: 200, thigh2: 210, shin2: 250, torso: 8, ua: 210, fa: 120}, b: {thigh: 210, shin: 250, thigh2: 140, shin2: 200, torso: 8, ua: 150, fa: 80}}
};
// Which movement each exercise is. Order matters: the first match wins.
const TX_RULES = [
  [/stretch|smr|foam|circles|mobility|roll ?out the|warm ?up/, null],
  [/incline chest press/, 'chestpressinc'], [/decline chest press/, 'chestpressdec'], [/chest press/, 'chestpress'],
  [/rear delt reverse fly \(machine\)|reverse machine fl/, 'reardeltseat'], [/chest fly \(machine\)|pec deck|machine fl(y|ies)/, 'flyseat'],
  [/crossover|cross over|iron cross|standing.*cable fl/, 'flystand'], [/seated leg curl/, 'legcurlseat'],
  [/glute kickback|donkey kick|legged cable kickback/, 'kickleg'], [/hack squat|pendulum squat/, 'squat'], [/decline (smith|bench)|smith.*decline/, 'bench'],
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
  // v168: hands go where the weight really sits (bar on the back, bar on the hips, dumbbell at the chest).
  const front = k.torso + 90 + (p.prone ? 180 : 0);
  const gripAt = p.grip === 'back' ? txDir(txDir(sh, k.torso - 90, 6), k.torso + 180, 4) : p.grip === 'hips' ? [hip[0] + 4, hip[1] - 12] :
    p.grip === 'chest' ? txDir(txDir(sh, k.torso + 180, 16), front, 15) : null;
  if(p.hand){ wr = p.hand; el = txIK(sh, wr, TX_L.ua, TX_L.fa, p.bend || (p.root === 'hip' && p.hand[1] < sh[1] ? -1 : 1)); }
  else if(gripAt){ wr = txDir(gripAt, front + 180, 4); el = txIK(sh, wr, TX_L.ua, TX_L.fa, p.grip === 'back' ? -1 : -1); }
  else { const al = k.al != null ? k.al : 1; el = txDir(sh, k.ua, TX_L.ua * al); wr = txDir(el, k.fa, TX_L.fa * al); }   // al < 1: the arm swings out toward you
  // v168: feet point the way the body faces. Flat on the floor when standing on it; tucked toes when face down;
  // otherwise square to the shin, on the front side.
  const ang = (from, to) => Math.atan2(to[0] - from[0], -(to[1] - from[1])) * 180 / Math.PI;
  const dif = (x, y) => Math.abs(((x - y) % 360 + 540) % 360 - 180);
  const foot = (a, kn) => {
    if(p.toe) return txDir(a, p.toe[0] + (p.toe[1] - p.toe[0]) * t, TX_L.foot);
    const D = ang(kn, a), fy = -Math.cos(txRad(front));
    if(a[1] >= 176 && fy < .3 && dif(D, 180) < 45) return [a[0] + (Math.sin(txRad(front)) < -.2 ? -1 : 1) * TX_L.foot, a[1] + 1.5];   // standing on it: flat
    // Toes go to the front of the shin. Seen from this side the front of a limb is always a quarter turn
    // anticlockwise from it (clockwise when the figure lies face down).
    return txDir(a, D + (p.prone ? 82 : -82), TX_L.foot);
  };
  const off = 3.5, sh2 = [sh[0] - off, sh[1] + 1], el2 = p.hand ? txIK(sh2, [wr[0] - off, wr[1]], TX_L.ua, TX_L.fa, p.root === 'hip' && p.hand[1] < sh[1] ? -1 : 1) : [el[0] - off, el[1] + 1], wr2 = p.hand ? [wr[0] - off, wr[1]] : [wr[0] - off, wr[1] + 1];
  const ankF = [ank[0] - off, ank[1]], kneeF = [knee[0] - off, knee[1]];
  const far = (k.thigh2 != null ? txCap(hip, knee2, TX_R.hip, TX_R.knee, 'f') + txCap(knee2, ank2, TX_R.knee, TX_R.ank, 'f') + txCap(ank2, foot(ank2, knee2), TX_R.ank, 2.6, 'f')
              : txCap([hip[0] - off, hip[1]], kneeF, TX_R.hip, TX_R.knee, 'f') + txCap(kneeF, ankF, TX_R.knee, TX_R.ank, 'f') + txCap(ankF, foot(ankF, kneeF), TX_R.ank, 2.6, 'f')) +
    txCap(sh2, el2, TX_R.sh, TX_R.el, 'f') + txCap(el2, wr2, TX_R.el, TX_R.wr, 'f');
  const near = txCap(hip, sh, TX_R.waist, TX_R.chest, 'n') + txCap(sh, neck, 4.6, 4.2, 'n') + '<circle class="n" cx="' + head[0].toFixed(1) + '" cy="' + head[1].toFixed(1) + '" r="' + TX_L.head + '"/>' +
    txCap(hip, knee, TX_R.hip, TX_R.knee, 'n') + txCap(knee, ank, TX_R.knee, TX_R.ank, 'n') + txCap(ank, foot(ank, knee), TX_R.ank, 2.6, 'n') +
    txCap(sh, el, TX_R.sh, TX_R.el, 'n') + txCap(el, wr, TX_R.el, TX_R.wr, 'n');
  // The grip sits in the palm, just past the wrist.
  const gp = txDir(wr, Math.atan2(wr[0] - el[0], -(wr[1] - el[1])) * 180 / Math.PI, 4);
  // Leg machines: the roller pad sits on the shin just above the ankle (front of the shin for extensions, behind the heel for curls).
  let roll = '';
  if(p.roller){ const ft = foot(ank, knee), ux = (ft[0] - ank[0]) / TX_L.foot, uy = (ft[1] - ank[1]) / TX_L.foot, up = [(knee[0] - ank[0]) / TX_L.shin, (knee[1] - ank[1]) / TX_L.shin], sg = p.prone || p.rollBack ? -1 : 1;
    roll = '<circle class="kt" cx="' + (ank[0] + up[0] * 6 + ux * 9 * sg).toFixed(1) + '" cy="' + (ank[1] + up[1] * 6 + uy * 9 * sg).toFixed(1) + '" r="6"/>'; }
  txSide.last = {ank, toe: foot(ank, knee), wr, gp, el};
  return txKit(p, {hip, sh, wr, ank}) + '<g class="sx-b">' + far + near + '</g>' + roll + txKitFront(p, {sh, wr: gp, hip, el, bar: gripAt});
}
function txFront(p, t){
  const k = txPose(p, t), cx = 96, shy = 76;
  const arm = s => { const sh = [cx + s * 15, shy], el = txDir(sh, 180 - s * k.arm, TX_L.ua), wr = txDir(el, 180 - s * (k.arm - 4), TX_L.fa);
    return {g: txCap(sh, el, TX_R.sh, TX_R.el, 'n') + txCap(el, wr, TX_R.el, TX_R.wr, 'n'), wr}; };
  const r = arm(1), l = arm(-1);
  // The handle points at you in a lateral raise, so the dumbbell shows its end, held in the fist just past the wrist.
  const db = (w, s) => { const g = txDir(w, 180 - s * (k.arm - 4), 4); return '<rect class="kt" x="' + (g[0] - 6).toFixed(1) + '" y="' + (g[1] - 6).toFixed(1) + '" width="12" height="12" rx="3.5"/><circle class="kh" cx="' + g[0].toFixed(1) + '" cy="' + g[1].toFixed(1) + '" r="2"/>'; };
  return '<g class="sx-b">' + txCap([cx - 8, 182], [cx - 8, 140], 4.5, 7.5, 'n') + txCap([cx + 8, 182], [cx + 8, 140], 4.5, 7.5, 'n') +
    txCap([cx - 8, 140], [cx - 9, 92], 7.5, 9, 'n') + txCap([cx + 8, 140], [cx + 9, 92], 7.5, 9, 'n') +
    '<path class="n" d="M' + (cx - 11) + ' 132 Q' + (cx - 20) + ' 96 ' + (cx - 17) + ' 76 L' + (cx + 17) + ' 76 Q' + (cx + 20) + ' 96 ' + (cx + 11) + ' 132 Z"/>' +
    txCap([cx, 76], [cx, 64], 4.6, 4.4, 'n') + '<circle class="n" cx="' + cx + '" cy="' + (shy - 21) + '" r="' + TX_L.head + '"/>' + r.g + l.g + '</g>' + db(r.wr, 1) + db(l.wr, -1);
}
// Kit drawn behind the body, and the bits held in the hands in front of it.
function txKit(p, j){
  const r = (x, y, w, h) => '<rect class="kb" x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + w + '" height="' + h + '" rx="3"/>';
  switch(p.kit){
    case 'bench': case 'benchdb': return r(30, j.hip[1] + 9, 100, 8) + r(48, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(104, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'incline': return '<path class="kb" d="M60 76 L66 72 L118 150 L112 154 Z"/>' + r(100, 156, 30, 7) + r(110, 163, 6, 27);
    case 'seat': case 'seatdb': return r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + (p.kit === 'seatdb' ? r(j.hip[0] - 24, j.hip[1] - 60, 7, 64) : '');
    case 'cable': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="' + j.wr[0].toFixed(1) + '" y2="0"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'cabletop': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="' + (j.wr[0] + 10).toFixed(1) + '" y2="0"/>';
    case 'cablerow': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="180" y2="' + j.wr[1].toFixed(1) + '"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 50, 8) + r(150, 120, 8, 70);
    case 'sled': return '<rect class="kb" x="' + (j.ank[0] - 3).toFixed(1) + '" y="' + (j.ank[1] - 26).toFixed(1) + '" width="7" height="44" rx="3" transform="rotate(-30 ' + j.ank[0].toFixed(1) + ' ' + j.ank[1].toFixed(1) + ')"/>';
    case 'pullbar': return r(40, p.hand[1] - 3, 110, 5) + r(44, p.hand[1] - 3, 5, 193 - p.hand[1]);
    case 'dipbars': return r(80, j.wr[1] + 2, 60, 5) + r(128, j.wr[1] + 2, 5, 190 - j.wr[1]);
    case 'preacher': return '<path class="kb" d="M70 116 L118 92 L122 100 L76 124 Z"/>' + r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'mseat': return r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(j.hip[0] - 26, j.hip[1] - 70, 8, 74) + r(j.hip[0] + 92, 40, 7, 150);
    case 'chestpad': return r(j.hip[0] - 22, j.hip[1] + 9, 44, 8) + r(j.hip[0] - 3, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(j.sh[0] + 14, j.sh[1] - 4, 8, 50) + r(j.hip[0] + 92, 40, 7, 150);
    case 'cablefly': return '<line class="kc" x1="' + j.wr[0].toFixed(1) + '" y1="' + j.wr[1].toFixed(1) + '" x2="12" y2="-20"/>' + r(6, -30, 7, 220);
    case 'pad': return r(30, j.hip[1] + 9, 110, 8) + r(48, j.hip[1] + 17, 6, 190 - j.hip[1] - 17) + r(116, j.hip[1] + 17, 6, 190 - j.hip[1] - 17);
    case 'hipbar': return r(10, 118, 50, 8) + r(28, 126, 6, 64);
    case 'step': return r(70, 186, 50, 6);
    case 'mat': return r(20, 186, 150, 4);
  }
  return '';
}
function txKitFront(p, j){
  const f = v => v.toFixed(1);
  const plate = (c, rr) => '<circle class="kt" cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="' + rr + '"/><circle class="kh" cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="2.6"/>';
  // v168: a dumbbell seen from the side is its end: a rounded block in the hand, the handle pointing at you.
  const db = c => '<rect class="kt" x="' + f(c[0] - 6) + '" y="' + f(c[1] - 6) + '" width="12" height="12" rx="3.5"/><circle class="kh" cx="' + f(c[0]) + '" cy="' + f(c[1]) + '" r="2"/>';
  switch(p.kit){
    case 'bar': case 'bench': case 'incline': case 'preacher': return plate(j.wr, p.kit === 'preacher' ? 10 : 13);
    case 'backbar': return plate(j.bar || [j.sh[0] - 3, j.sh[1] + 2], 13);
    case 'hipbar': return plate(j.bar || [j.hip[0] + 2, j.hip[1] - 8], 13);
    case 'db': case 'dbs': case 'seatdb': case 'benchdb': return db(j.wr);
    case 'chestdb': return '<rect class="kt" x="' + f(j.wr[0] - 6) + '" y="' + f(j.wr[1] - 11) + '" width="12" height="22" rx="4"/>';
    case 'mseat': case 'chestpad': return '<rect class="kt" x="' + f(j.wr[0] - 3) + '" y="' + f(j.wr[1] - 9) + '" width="6" height="18" rx="3"/>';
    case 'cablefly': return '<rect class="kt" x="' + f(j.wr[0] - 3) + '" y="' + f(j.wr[1] - 7) + '" width="6" height="14" rx="3"/>';
    case 'cable': case 'cabletop': case 'cablerow': return '<rect class="kt" x="' + f(j.wr[0] - 12) + '" y="' + f(j.wr[1] - 2.5) + '" width="24" height="5" rx="2"/>';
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
  return '<svg class="sx-svg ' + (cls || '') + '" viewBox="0 -34 192 234" aria-hidden="true"><line class="sx-floor" x1="8" y1="190" x2="184" y2="190"/><g class="sx-fig">' + txFrame(key, t) + '</g></svg>';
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
