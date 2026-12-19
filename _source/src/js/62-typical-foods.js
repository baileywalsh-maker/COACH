// ===== v228: plain foods are known whatever the brand =====
// A bag of chia seeds is chia seeds, whoever packed it. The packet may only print the
// big numbers, but the food tables know everything else about chia. The strict matcher
// (gfMatch, 15-food-tables) insists every word of the table's name is in the packet's
// name and that carbs agree, so "Walnuts (Tesco)" missed "Walnuts, kernel only" (the
// word "kernel") and the American walnut (carbs counted with fibre).
// This second, looser pass is ONLY for plain, single-ingredient foods:
//   - the packet's name, minus brand and describing words, is one to three words, and
//     names nothing made (no bars, crisps, mixes, sauces, "flavour", "and"...);
//   - a table food has exactly the same naming words (synonyms allowed: flaxseed =
//     linseed, chickpea = garbanzo...);
//   - calories, protein and fat agree (carbs only for low-fat foods, since the tables
//     disagree on fibre).
// What it fills is marked "typical" and shown as such; numbers on the packet are never
// changed, and nothing borrowed is ever saved (gfOwn takes it back out, as before).
const TY_SYN = {flaxseed: 'linseed', flax: 'linseed', linseeds: 'linseed', garbanzo: 'chickpea', chick: 'chickpea',
  courgette: 'zucchini', aubergine: 'eggplant', prawn: 'shrimp', coriander: 'cilantro', rocket: 'arugula',
  swede: 'rutabaga', beetroot: 'beet', porridge: 'oat', oatmeal: 'oat', groat: 'oat', jumbo: 'oat',
  sultana: 'raisin', mangetout: 'snowpea', capsicum: 'pepper', maize: 'corn', sweetcorn: 'corn',
  hazelnut: 'hazelnut', filbert: 'hazelnut', yogurt: 'yogurt', yoghurt: 'yogurt', pinenut: 'pine'};
// Words that describe how it's sold, not what it is.
const TY_SOFT = new Set(('kernel kernels only whole halves halve half piece pieces chopped flaked flake ground milled cold '+
  'shelled unshelled hulled dehulled seed seeds nut nuts blanched natural rolled jumbo '+
  'uncooked dry dried raw organic premium superfood super food bag pouch '+
  'wholefood wholefoods grade quality pure 100 percent snack snacking baking').split(' '));
// Anything made, mixed or flavoured is not a plain food.
// Colours name a different food (brown rice, red lentils), except on nuts and seeds.
const TY_COLOUR = /^(white|black|red|green|golden|gold|brown|yellow|pink|purple)$/;
// How it was cooked: must be the same on both sides (baked beans aren't green beans,
// cooked chicken isn't raw chicken). Roasted/toasted nuts and seeds are let through.
const TY_COOK = /\b(mashed|cook|cooked|baked|bake|fried|fry|roast|roasted|toasted|grilled|boiled|stewed|steamed|poached|smoked|heated|microwaved|braised|barbecued?|canned|tinned)\b/gi;
const TY_TABLE_NO = /\b(fortified|enriched|added vitamins?|children'?s|flavou?red|glazed|barbecue|fruit on bottom|strawberry|raspberry|peach|blueberry|vanilla|sweetened|salted|syrup|honey|sauce|breaded|battered|coated|homemade|recipe|with|in oil|mashed|added|prepared|ready-to-heat|includes|takeaway|chocolate|caramel|toffee|mint|cherry|lemon|orange)\b|[A-Z]{4,}/;
const TY_MADE = /&|\+|\b(fruits?|squash drink|cordial|uht|barista|savoury|pilau|special|and|&|with|flavou?r|bar|bars|bites?|crisps?|chips?|crackers?|cakes?|biscuits?|cookies?|mix|mixed|medley|trail|granola|muesli|cereal|clusters?|butter|spread|paste|sauce|soup|dhal|daal|curry|salad|meal|ready|pudding|drink|milk|juice|smoothie|powder|protein|flour|pasta|noodles?|bread|chocolate|choc|coated|yogh?urt coated|honey|salted|salt|sweet|sugar|syrup|spiced|spicy|smoked|bbq|chilli|caramel|vanilla|infused|sprouted|activated|pesto|oil)\b/i;
function tyCore(name, nutty){
  const t = gfTokens(String(name || '').replace(/\([^)]*\)/g, ' ').replace(TY_COOK, ' '));
  const out = [];
  t.forEach(w => {
    if(GF_SOFT.has(w) || TY_SOFT.has(w) || /%|^\d/.test(w)) return;
    if(nutty && TY_COLOUR.test(w)) return;
    w = TY_SYN[w] || w;
    if(out.indexOf(w) < 0) out.push(w);
  });
  return out.sort();
}
function tyAgree(a, b){
  const near = (x, y, abs, rel) => { x = Number(x) || 0; y = Number(y) || 0; return Math.abs(x - y) <= Math.max(abs, rel * Math.max(x, y)); };
  if(!(a.kcal100 > 0) || !(b.kcal100 > 0)) return false;
  if(!near(a.kcal100, b.kcal100, 25, 0.18) || !near(a.p100, b.p100, 2, 0.25) || !near(a.f100, b.f100, 2, 0.3)) return false;
  if((Number(a.f100) || 0) < 15 && !near(a.c100, b.c100, 5, 0.35)) return false;
  return true;
}
const tyIndex = {};
function tyCooks(name){
  const out = {}; String(name || '').toLowerCase().replace(TY_COOK, m => { out[m.replace(/^(cook|bake|fry|roast)$/, x => ({cook: 'cooked', bake: 'baked', fry: 'fried', roast: 'roasted'})[x]).replace(/^tinned$/, 'canned').replace(/^barbecue$/, 'barbecued')] = 1; return m; });
  return out;
}
function tyPool(tag){
  if(tyIndex[tag]) return tyIndex[tag];
  const out = [];
  try{
    gfPool(tag).forEach(c => {
      const nm = c.r.name || '';
      if(TY_TABLE_NO.test(nm)) return;
      // the table's own "made" foods and anything cooked in a sauce stay out
      if(/,.*\b(with|in sauce|canned in|syrup|sweetened|salted|honey)\b/i.test(nm)) return;
      if(/weighed with|with shells?|with skin|flesh and skin/i.test(nm)) return;
      const two = nm.split(',').slice(0, 2).join(' ');
      const core = tyCore(two), nutCore = tyCore(two, true);
      if(core.length) out.push({c: c, key: core.join(' '), nkey: nutCore.join(' '), cook: tyCooks(nm)});
    });
  }catch(e){}
  tyIndex[tag] = out;
  return out;
}
const tyCache = {};
function tyMatch(food){
  if(!food || !food.name || !(food.kcal100 > 0) || food.perItem) return null;
  const bare = String(food.name).replace(/\([^)]*\)/g, ' ');
  if(TY_MADE.test(bare)) return null;
  const nutty = food.kcal100 >= 440 && (Number(food.f100) || 0) >= 25 && (Number(food.p100) || 0) < 35;
  const core = tyCore(bare, nutty), cook = tyCooks(bare);
  if(!core.length || core.length > 3) return null;
  const key = core.join(' ') + '|' + Math.round(food.kcal100) + '|' + Math.round(food.p100 || 0) + '|' + Math.round(food.f100 || 0);
  if(key in tyCache) return tyCache[key];
  let pick = null;
  const want = core.join(' ');
  const tables = ['COACH'].concat((typeof NF_TABLES !== 'undefined' ? NF_TABLES : []).map(t => t.k));
  for(const tag of tables){
    let best = null;
    tyPool(tag).forEach(x => {
      if((nutty ? x.nkey : x.key) !== want) return;
      if(/\bwater\b/i.test(x.c.r.name) && !/\bwater\b/i.test(bare)) return;   // coconut water isn't a coconut drink
      // the same cooking on both sides (nuts and seeds may be roasted or not)
      const a = Object.keys(cook).filter(k => !(nutty && /roasted|toasted/.test(k))), b = Object.keys(x.cook).filter(k => !(nutty && /roasted|toasted/.test(k)));
      if(a.length !== b.length || a.some(k => !x.cook[k])) return;
      if(!a.length && /\braw\b/i.test(x.c.r.name) && /\b(chicken|beef|pork|lamb|turkey|ham|bacon|fish|salmon|liver|duck|prawn|shrimp)\b/i.test(bare) && !/\braw\b/i.test(bare)) return;
      if(!tyAgree(food, x.c.r)) return;
      const n = Object.keys(x.c.r.micros100 || {}).length;
      const d = gfDistance(food, x.c.r);
      const s = n / 40 - d;
      if(!best || s > best.s) best = {x: x, s: s};
    });
    if(best){
      const r = best.x.c.r;
      if(tag === 'COACH'){
        const lf = LOCAL_FOODS[best.x.c.i];
        const lfFood = lf ? localToFood(lf, true) : null;
        if(lfFood) pick = {name: lfFood.name, table: 'COACH', full: 'COACH\u2019s own foods', micros: lfFood.micros100 || {}, sat100: lfFood.sat100, sug100: lfFood.sug100, typical: true};
      } else {
        const t = NF_TABLES.filter(z => z.k === tag)[0];
        pick = {name: r.name, table: tag, full: t ? t.full : tag, micros: r.micros100 || {}, sat100: r.sat100, sug100: r.sug100, typical: true};
      }
      if(pick) break;
    }
  }
  tyCache[key] = pick;
  return pick;
}
// gfMatch tries the strict match first, then this one.
(function(){
  const strict = gfMatch;
  gfMatch = function(food){
    const m = strict(food);
    if(m) return m;
    try{ return tyMatch(food); }catch(e){ return null; }
  };
})();

// ---- every food card links to the Food library ----
// The portion sheet and a logged food's page both show "what it's good for"
// (renderFoodSystems). Under that: the food's own page in the Food library, found by
// the food itself, its table twin, or what a plain packet is.
function libEntryFor(food){
  if(!food || !food.name) return -1;
  let pool; try{ pool = libPool(); }catch(e){ return -1; }
  const find = n => { if(!n) return -1; const low = String(n).toLowerCase().trim(); for(let i = 0; i < pool.length; i++) if(pool[i].low === low) return pool[i].ok || pool[i].loose ? i : -1; return -1; };
  let i = -1;
  if(food.src === 'local' || food.src === 'combined' || !food.code) i = find(food.name);
  if(i < 0 && food.gapFill) i = find(food.gapFill.name);
  if(i < 0){ let m = null; try{ m = gfMatch(food); }catch(e){} if(m) i = find(m.name); }
  return i;
}
(function(){
  const base = renderFoodSystems;
  renderFoodSystems = function(food, boxId){
    base(food, boxId);
    const box = document.getElementById(boxId || 'fd-sys');
    if(!box) return;
    // Its own row under the "good for" chips (they scroll sideways; this doesn't).
    const lid = (boxId || 'fd-sys') + '-lib';
    let slot = document.getElementById(lid);
    if(!slot){ slot = document.createElement('div'); slot.id = lid; slot.className = 'fd-lib-slot'; box.parentNode.insertBefore(slot, box.nextSibling); }
    slot.innerHTML = '';
    let i = -1; try{ i = libEntryFor(food); }catch(e){}
    if(i < 0) return;
    const e = libPool()[i];
    const typical = !!(food.gapFill && food.gapFill.typical);
    const a = document.createElement('button');
    a.className = 'fd-lib';
    a.innerHTML = libPhotoHTML(e.f.name, 'fd-lib-ph', e.cat) +
      '<span class="fd-lib-t"><span class="k">Food library' + (typical ? ' \u00b7 typical for' : '') + '</span><b>' + esc(libName(e.f)) + '</b>' +
      '<span class="s">What it\u2019s good for, at any amount</span></span><span class="fd-lib-go" aria-hidden="true">\u203a</span>';
    a.onclick = () => {
      // The library's pages sit before the food sheets on the page; bring them to the
      // top so they open over the card they were opened from.
      ['lib-backdrop', 'libsys-backdrop', 'libnut-backdrop', 'libfood-backdrop'].forEach(id => { const x = document.getElementById(id); if(x) document.body.appendChild(x); });
      try{ openLibFood(i); }catch(err){}
    };
    slot.appendChild(a);
    try{ libHydrate(slot); }catch(err){}
  };
})();
