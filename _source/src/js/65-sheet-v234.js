/* ---------- v234: Copy for sheet ----------
   Bailey's trainer's sheet has a session tab per routine (Upper 1, Lower 1, Upper 2, Lower 2). Each week's log grid is
   one row per exercise and, for sets 1-6, three cells: LOAD, REPS, RIR. So one paste fills a whole session.
   Week 1 grid starts at L32 and every week is 21 rows lower (week 2 = L53 ...). Block 1 starts Mon 21 Dec 2026.
   Only working sets that were ticked are included; warm-ups aren't logged in the grid. RIR isn't recorded per set in
   COACH, so those cells are left empty (never guessed). Nothing is saved; this only builds text to copy.
   ------------------------------------------------------------------------------ */
const SHEET_START = '2026-12-21';
function sheetBlock(w){
  if(!w || !Array.isArray(w.ex) || !/^(Upper|Lower) [12]$/.test(String(w.name || ''))) return null;
  const wk = Math.floor((asDate(w.d) - asDate(SHEET_START)) / 604800000) + 1;
  const rows = [];
  w.ex.forEach(e => {
    if(e.wu) return;
    const done = (e.sets || []).filter(s => s && s.t !== 'w' && s.done);
    const cells = [];
    for(let i = 0; i < 6; i++){
      const s = done[i];
      if(!s){ cells.push('', '', ''); continue; }
      const timed = s.sec !== '' && s.sec != null && (s.reps === '' || s.reps == null);
      cells.push(s.kg === '' || s.kg == null ? '' : String(s.kg), String(timed ? s.sec : (s.reps == null ? '' : s.reps)), '');
    }
    rows.push({n: e.n, cells, extra: Math.max(0, done.length - 6)});
  });
  if(!rows.length) return null;
  const week = Math.max(1, Math.min(6, wk)), row = 32 + 21 * (week - 1);
  return {tab: w.name, week, cell: 'L' + row, tsv: rows.map(r => r.cells.join('\t')).join('\n'), rows, extra: rows.some(r => r.extra)};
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
    '<p class="de-p">Copy, open the <b>' + esc(b.tab) + '</b> tab, tap cell <b>' + b.cell + '</b> and paste. It fills the load and reps for every set (on the computer; if it lands in one cell on your phone, use Data → Split text to columns).' + (b.extra ? ' Sets past 6 aren\'t included.' : '') + ' RIR cells stay empty for you.</p>' +
    '<button class="pl-btn" id="sh-copy">Copy for the sheet</button></div>';
}
(function(){
  const wo = trWrapOpen;
  trWrapOpen = function(w){
    const r = wo.apply(this, arguments);
    try{
      const b = sheetBlock(w), box = document.getElementById('ln-in'); if(!b || !box) return r;
      const cards = box.querySelectorAll('.ln-card'), last = cards[cards.length - 1]; if(!last) return r;
      last.insertAdjacentHTML('beforebegin', sheetCardHTML(b));
      const btn = document.getElementById('sh-copy');
      btn.onclick = () => { try{ tick(); }catch(e){} sheetCopy(b.tsv).then(ok => { btn.textContent = ok ? 'Copied. Paste into ' + b.cell : 'Couldn\'t copy'; try{ if(ok) sfx('food'); }catch(e){} }); };
    }catch(e){}
    return r;
  };
})();
