/* ---------- v234: Copy for sheet ----------
   Bailey's trainer's sheet has a session tab per routine (Upper 1, Lower 1, Upper 2, Lower 2). Each week's log grid is
   one row per exercise and, for sets 1-6, three cells: LOAD, REPS, RIR. So one paste fills a whole session.
   Week 1 grid starts at L32 and every week is 21 rows lower (week 2 = L53 ...). Block 1 starts Mon 21 Dec 2026.
   Only working sets that were ticked are included; warm-ups aren't logged in the grid. v236: RIR comes from each set's
   own RIR box (left empty if not typed, never guessed). Rows follow the sheet's exercise order (the program), not the
   order they were done in, so an added or skipped exercise can't push the rows out of line. Nothing is saved.
   ------------------------------------------------------------------------------ */
const SHEET_START = '2026-12-21';
function sheetBlock(w){
  if(!w || !Array.isArray(w.ex) || !/^(Upper|Lower) [12]$/.test(String(w.name || ''))) return null;
  const wk = Math.floor((asDate(w.d) - asDate(SHEET_START)) / 604800000) + 1;
  const rows = [], prog = (typeof TR_PROGRAM_DAYS !== 'undefined' ? TR_PROGRAM_DAYS : []).find(d => d.name === w.name);
  const same = (a, b) => a === b || (/^Goblet S(S|plit Squat)$/.test(a) && /^Goblet S(S|plit Squat)$/.test(b));
  const work = w.ex.filter(e => e && !e.wu);
  const order = prog ? prog.ex.map(r => work.find(e => same(e.n, r[0])) || {n: r[0], sets: []}) : work;
  order.forEach(e => {
    const done = (e.sets || []).filter(s => s && s.t !== 'w' && s.done);
    const cells = [];
    for(let i = 0; i < 6; i++){
      const s = done[i];
      if(!s){ cells.push('', '', ''); continue; }
      const timed = s.sec !== '' && s.sec != null && (s.reps === '' || s.reps == null);
      cells.push(s.kg === '' || s.kg == null ? '' : String(s.kg), String(timed ? s.sec : (s.reps == null ? '' : s.reps)), s.rir === '' || s.rir == null ? '' : String(s.rir));
    }
    const note = String(e.note || '').replace(/[\t\r\n]+/g, ' ').trim();
    rows.push({n: e.n, cells, note: /^[=+\-@]/.test(note) ? ' ' + note : note, extra: Math.max(0, done.length - 6)});
  });
  if(!rows.length || !rows.some(r => r.cells.some(c => c !== ''))) return null;
  const week = Math.max(1, Math.min(6, wk)), row = 32 + 21 * (week - 1);
  // v236: notes go in AF, past his locked avg-RIR and volume columns, so they're a second copy (one per row, same rows).
  const notes = rows.some(r => r.note) ? rows.map(r => r.note).join('\n') : '';
  return {tab: w.name, week, cell: 'L' + row, tsv: rows.map(r => r.cells.join('\t')).join('\n'), notes, noteCell: 'AF' + row, rows, extra: rows.some(r => r.extra)};
}
function sheetCopy(text){
  try{ if(navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(() => true, () => sheetCopyOld(text)); }catch(e){}
  return Promise.resolve(sheetCopyOld(text));
}
function sheetCopyOld(text){
  try{ const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(t); t.select(); t.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy'); t.remove(); return !!ok; }catch(e){ return false; }
}
function sheetCardHTML(b){
  return '<div class="ln-card ln-rise sh-card" style="--d:5"><div class="ln-lab">For your trainer\'s sheet<span>' + esc(b.tab) + ' · week ' + b.week + '</span></div>' +
    '<p class="de-p">Copy, open the <b>' + esc(b.tab) + '</b> tab, tap cell <b>' + b.cell + '</b> and paste. It fills load, reps and RIR for every set.' + (b.notes ? ' Then tap again to copy your notes and paste them at <b>' + b.noteCell + '</b>.' : '') + '' + (b.extra ? ' Sets past 6 aren\'t included.' : '') + '</p>' +
    '<button class="pl-btn" id="sh-copy">Copy for the sheet</button></div>';
}
function sheetWire(btn, b, short){
  if(!btn || !b) return;
  let step = 0;
  btn.onclick = () => { try{ tick(); }catch(e){}
    const notes = step === 1;
    sheetCopy(notes ? b.notes : b.tsv).then(ok => {
      if(!ok){ btn.textContent = 'Couldn\'t copy'; return; }
      try{ sfx('food'); }catch(e){}
      const cell = notes ? b.noteCell : b.cell;
      try{ if(short) showToast('Copied. Paste into ' + b.tab + ', cell ' + cell); }catch(e){}
      if(!notes && b.notes){ step = 1; btn.textContent = short ? 'Now copy notes' : 'Sets copied (paste at ' + cell + '). Now copy notes'; btn.classList.add('sh-next'); }
      else { step = 0; btn.textContent = short ? 'Copied · ' + cell : 'Copied. Paste into ' + cell; btn.classList.remove('sh-next'); }
    }); };
}
(function(){
  const wo = trWrapOpen;
  trWrapOpen = function(w){
    const r = wo.apply(this, arguments);
    try{
      const b = sheetBlock(w), box = document.getElementById('ln-in'); if(!b || !box) return r;
      const cards = box.querySelectorAll('.ln-card'), last = cards[cards.length - 1]; if(!last) return r;
      last.insertAdjacentHTML('beforebegin', sheetCardHTML(b));
      sheetWire(document.getElementById('sh-copy'), b);
    }catch(e){}
    return r;
  };
  // History: the same copy on any finished program workout.
  const ow = trOpenWorkout;
  trOpenWorkout = function(id){
    const r = ow.apply(this, arguments);
    try{
      const b = sheetBlock(trLoadW(id)), body = document.getElementById('tr-fin-body'), acts = body && body.querySelector('.tr-wo-acts');
      if(b && acts && !acts.querySelector('#tr-wo-sheet')){
        acts.insertAdjacentHTML('afterbegin', '<button class="tr-wo-edtop" id="tr-wo-sheet" title="' + esc(b.tab + ' · week ' + b.week + ' · cell ' + b.cell) + '">Copy for sheet</button>');
        sheetWire(acts.querySelector('#tr-wo-sheet'), b, true);
      }
    }catch(e){}
    return r;
  };
})();
