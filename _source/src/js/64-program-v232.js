/* ============================== v232 ==============================
   Coach's program (Block 1, from his Google Sheet "Bailey Walsh - Block 1", 21 Dec 2026):
   four routines, Upper 1 / Lower 1 / Upper 2 / Lower 2, each with a 3-exercise warm-up circuit.
   1. Routine exercises can carry the program's targets. All optional, so every older routine reads as before:
        reps ("8-12", "5", "15sec", "5breaths", "6/es"), rir (number), tempo ("3111"), wu (true = warm-up item)
      They show on the routine page and the live workout. Warm-up items start as W sets and don't count as working sets.
   2. One-time switch: the four routines are added at the top of coachtrain:routines. The routines that were there are
      copied, untouched, into coachtrain:routines-archive (a new key). Finished workouts are never touched.
      Marker key: coachtrain:program1. Run once; if the marker or the program ids are there, nothing happens.
=================================================================== */

// "8-12" -> "8–12 reps", "15sec" -> "15 sec", "6/es" -> "6 each side"
function trRepsTxt(reps, short){
  const t = String(reps == null ? '' : reps).replace(/[–—]/g, '-').trim(); if(!t) return '';
  let m = t.match(/^(\d+)\s*-\s*(\d+)$/); if(m) return m[1] + '–' + m[2] + (short ? '' : ' reps');
  if(/^\d+$/.test(t)) return t + (short ? '' : ' reps');
  m = t.match(/^(\d+)\s*sec$/i); if(m) return m[1] + ' sec';
  m = t.match(/^(\d+)\s*breaths$/i); if(m) return m[1] + ' breaths';
  m = t.match(/^(\d+)\s*\/\s*es$/i); if(m) return m[1] + ' each side';
  return t;
}
// "3111" -> "3-1-1-1", "2xx1" -> "2-x-x-1"
function trTempoTxt(t){
  const s = String(t == null ? '' : t).replace(/\.0$/, '').trim(); if(!/^[0-9xX]{4}$/.test(s)) return '';
  return s.toLowerCase().split('').join('-');
}
// One short line of the program's targets for an exercise, or '' when it has none.
function trProgLine(e){
  if(!e) return '';
  const p = [];
  if(e.reps != null && e.reps !== '' && !e.wu) p.push(trRepsTxt(e.reps));
  if(e.rir != null && e.rir !== '' && !e.wu) p.push(e.rir + ' RIR');
  const tp = trTempoTxt(e.tempo); if(tp && !e.wu) p.push('tempo ' + tp);
  if(e.rest && !e.wu) p.push('rest ' + fmtDur(e.rest));
  return p.join(' · ');
}

const TR_PROGRAM_ID = 'program1';
const TR_PROGRAM_CIRCUIT = '3 rounds, one after another, no rest. About 5 minutes.';
const TR_PROGRAM_UP_WU = [['Back-supported hanging leg raise', '10'], ['Banded Lat Stretch', '5breaths'], ['Half Kneeling Row and Reach', '6/es']];
const TR_PROGRAM_LOW_WU = [['Kneeling Rope Crunch', ''], ['DB Step Down (Cont Load)', ''], ['Couch Stretch', '']];
// [name, reps, tempo, rest seconds] - 3 working sets each, 1 RIR
const TR_PROGRAM_DAYS = [
  {id: 'p1-upper1', name: 'Upper 1', wu: TR_PROGRAM_UP_WU, ex: [
    ['Pull-up (Pronated Grip)', '8-12', '3111', 180], ['Seated Chest Press Machine', '8-12', '2122', 180],
    ['Half Kneeling Landmine Press', '10-12', '2221', 90], ['T-Bar Chest Supported Row', '8-12', '2122', 180],
    ['Preacher Curl (Machine)', '8-12', '2122', 120], ['Overhead Tricep Extension', '8-12', '2122', 120]]},
  {id: 'p1-lower1', name: 'Lower 1', wu: TR_PROGRAM_LOW_WU, ex: [
    ['Trap Bar Deadlift', '5', '2xx1', 240], ['Lying Hamstring Curl', '10-12', '2122', 120],
    ['Leg Press (Single Leg)', '10-12', '2221', 150], ['Heels Elevated Goblet Squat', '8-12', '3111', 120],
    ['Plate Loaded Hollow Hold', '15sec', 'xxxx', 90]]},
  {id: 'p1-upper2', name: 'Upper 2', wu: TR_PROGRAM_UP_WU, ex: [
    ['Single-arm lat pulldown', '8-12', '3111', 150], ['Hook Lying DB Press', '10-12', '2221', 150],
    ['Pec Deck Fly', '15-20', '2121', 120], ['Seated Cable Row Bi-Lateral grip', '10-12', '2122', 150],
    ['Single Arm Cable Curl (Face Away)', '8-12', '2122', 90], ['Straight Bar Tricep Push Down', '8-12', '2122', 90]]},
  {id: 'p1-lower2', name: 'Lower 2', wu: TR_PROGRAM_LOW_WU, ex: [
    ['Calf Raise (Seated)', '10-12', '2222', 120], ['Seated Hamstring Curl', '10-12', '2122', 120],
    ['Hack Squat', '8-10', '3111', 180], ['Goblet Split Squat', '8-10', '2221', 120],
    ['Declined Sit-up', '8-15', '3111', 120]]}
];
function trProgramRoutines(){
  return TR_PROGRAM_DAYS.map(d => {
    const ex = d.wu.map(w => { const e = {n: w[0], sets: 3, wu: true, ss: 'A', rest: 0}; if(w[1]) e.reps = w[1]; return e; });
    d.ex.forEach(r => ex.push({n: r[0], sets: 3, reps: r[1], rir: 1, tempo: r[2], rest: r[3]}));
    return {id: d.id, name: d.name, circ: TR_PROGRAM_CIRCUIT, ex: ex};
  });
}
// Safe to call any number of times: it acts once.
function trProgramSwitch(){
  try{
    if(CS.getItem('coachtrain:' + TR_PROGRAM_ID)) return false;
    const old = trJSON(TR_RT, []);
    if(!Array.isArray(old)) return false;
    if(old.some(r => r && /^p1-/.test(r.id))){ lsSet('coachtrain:' + TR_PROGRAM_ID, JSON.stringify({at: Date.now(), kept: 0})); return false; }
    if(old.length){
      let arch = trJSON('coachtrain:routines-archive', []); if(!Array.isArray(arch)) arch = [];
      old.forEach(r => { if(!arch.some(a => a && a.id === r.id)) arch.push(r); });
      lsSet('coachtrain:routines-archive', JSON.stringify(arch));
    }
    lsSet(TR_RT, JSON.stringify(trProgramRoutines()));
    lsSet('coachtrain:' + TR_PROGRAM_ID, JSON.stringify({at: Date.now(), kept: old.length}));
    return true;
  }catch(e){ return false; }
}
trProgramSwitch();
// v234: "Goblet SS" is now "Goblet Split Squat" in his saved routines (workouts already finished keep the old name).
function trGobletRename(){
  try{
    const rts = trJSON(TR_RT, []); let hit = false;
    if(Array.isArray(rts)) rts.forEach(r => (r && r.ex || []).forEach(e => { if(e && e.n === 'Goblet SS'){ e.n = 'Goblet Split Squat'; hit = true; } }));
    if(hit) lsSet(TR_RT, JSON.stringify(rts));
  }catch(e){}
}
trGobletRename();
