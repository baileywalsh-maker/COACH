/* ============================ Food library (v221) ============================
   Every nutrient COACH knows, every food it has figures for, laid out the way
   the body uses them: Fuel first, then the twelve body systems. Search finds a
   nutrient (or a food) from anywhere. Each nutrient lists the foods richest in
   it at an amount you choose: 1 g, 10 g, 100 g, 1 kg, a normal portion, or any
   weight you type.

   Read-only. No figure here is COACH's own: every number comes from the tables
   already inside the app (UK CoFID, Australian AFCD, USDA FoodData Central) or
   from COACH's own food list, which is filled from those same tables.
   Photos come from Wikipedia, matched by a hand-picked word per food, and only
   for foods on that list. Anything else gets a drawn tile instead of a guess.

   Saved: `coachlib:amount` (the amount you last picked). Synced like any
   coach key. Photo answers are cached in `coachthumbs` (never synced).
=========================================================================== */
const LIB_AMT_KEY = 'coachlib:amount';
const LIB_PAGE = 30;

// ---- what each nutrient looks like ----------------------------------------
const LIB_EL = {calcium:['Ca',20], iron:['Fe',26], magnesium:['Mg',12], zinc:['Zn',30],
  potassium:['K',19], sodium:['Na',11], phosphorus:['P',15], selenium:['Se',34],
  copper:['Cu',29], manganese:['Mn',25], iodine:['I',53], chromium:['Cr',24], molybdenum:['Mo',42]};
const LIB_VIT = {'vitamin-a':'A', 'vitamin-c':'C', 'vitamin-d':'D', 'vitamin-e':'E', 'vitamin-k':'K',
  'vitamin-b1':'B1', 'vitamin-b2':'B2', 'vitamin-pp':'B3', 'vitamin-b5':'B5', 'vitamin-b6':'B6',
  'vitamin-b7':'B7', 'vitamin-b9':'B9', 'vitamin-b12':'B12'};
const LIB_SHORT = {kcal:'kcal', protein:'Pro', carbs:'Carb', fat:'Fat', fiber:'Fib', sugar:'Sug',
  freesugar:'Free', satfat:'Sat', transfat:'Trans', monofat:'Mono', polyfat:'Poly', omega3:'\u03c9-3',
  omega6:'\u03c9-6', epadha:'EPA', cholesterol:'Chl', choline:'Cho', leucine:'Leu', lysine:'Lys',
  methionine:'Met'};
const LIB_KIND_N = {macro:'Macro', fat:'Fat', mineral:'Mineral', vitamin:'Vitamin', amino:'Amino acid', other:'Nutrient'};
// Words people search for that aren't the nutrient's own name.
const LIB_ALIAS = {
  kcal:'calories energy kcal kj', protein:'protein', carbs:'carbs carbohydrate starch', fat:'fat total fat',
  fiber:'fibre fiber roughage', sugar:'sugar sugars total sugars', freesugar:'free sugars added sugar',
  satfat:'saturated fat sat fat', transfat:'trans fat', monofat:'monounsaturated mufa',
  polyfat:'polyunsaturated pufa', omega3:'omega 3 omega-3 ala', omega6:'omega 6 omega-6 linoleic',
  epadha:'epa dha fish oil omega 3 long chain', cholesterol:'cholesterol', sodium:'salt sodium na',
  potassium:'potassium k', calcium:'calcium ca', iron:'iron fe', magnesium:'magnesium mg', zinc:'zinc zn',
  phosphorus:'phosphorus phosphate', selenium:'selenium se', copper:'copper cu', manganese:'manganese mn',
  iodine:'iodine iodide', chromium:'chromium cr', molybdenum:'molybdenum mo',
  'vitamin-a':'vitamin a retinol carotene', 'vitamin-c':'vitamin c ascorbic', 'vitamin-d':'vitamin d sunshine calciferol',
  'vitamin-e':'vitamin e tocopherol', 'vitamin-k':'vitamin k phylloquinone', 'vitamin-b1':'thiamin thiamine b1 vitamin b1',
  'vitamin-b2':'riboflavin b2 vitamin b2', 'vitamin-pp':'niacin b3 vitamin b3 nicotinic', 'vitamin-b5':'pantothenic b5 vitamin b5',
  'vitamin-b6':'vitamin b6 pyridoxine', 'vitamin-b7':'biotin b7 vitamin b7', 'vitamin-b9':'folate folic acid b9 vitamin b9',
  'vitamin-b12':'vitamin b12 cobalamin b12', choline:'choline', leucine:'leucine bcaa amino', lysine:'lysine amino',
  methionine:'methionine amino'};

function libKind(k){
  if(LIB_EL[k]) return 'mineral';
  if(LIB_VIT[k]) return 'vitamin';
  if(/^(kcal|protein|carbs|fat|fiber|sugar|freesugar)$/.test(k)) return 'macro';
  if(/fat$|omega|epadha|cholesterol/.test(k)) return 'fat';
  if(/^(leucine|lysine|methionine|choline)$/.test(k)) return 'amino';
  return 'other';
}

// Every nutrient in the library, macros first, then COACH's own list in its order.
let libNutCache = null;
function libNuts(){
  if(libNutCache) return libNutCache;
  const out = [
    {k:'kcal', n:'Calories', u:'kcal'}, {k:'protein', n:'Protein', u:'g'},
    {k:'carbs', n:'Carbohydrate', u:'g'}, {k:'fat', n:'Fat', u:'g'}];
  MICROS.forEach(m=>out.push({k:m.k, n:m.n, u:m.u, limit:!!m.limit, info:!!m.info}));
  out.forEach(x=>{
    x.kind = libKind(x.k);
    x.sys = SYSTEMS.filter(s=>s.does[x.k]).map(s=>s.k);
    if(x.k === 'kcal' || x.k === 'carbs' || x.k === 'fat') x.sys = [];
    x.words = (x.n + ' ' + (LIB_ALIAS[x.k] || '') + ' ' + (LIB_EL[x.k] ? LIB_EL[x.k][0] : '')).toLowerCase();
  });
  libNutCache = out;
  return out;
}
function libNut(k){ return libNuts().filter(x=>x.k === k)[0] || null; }
const LIB_FUEL = ['kcal', 'protein', 'carbs', 'fat', 'fiber', 'sugar', 'freesugar', 'satfat'];

// Your own daily figure for it, and whether it's a limit.
function libTarget(k){
  if(k === 'kcal' || k === 'protein' || k === 'carbs' || k === 'fat'){
    const v = targets ? Number(targets[k]) : 0;
    return {t: v > 0 ? v : null, limit: false, ul: null};
  }
  let spec = null;
  try{ spec = microTargetsFor([], new Date()).filter(m=>m.k === k)[0]; }catch(e){ spec = null; }
  const base = MICROS.filter(m=>m.k === k)[0];
  if(!base) return {t:null, limit:false, ul:null};
  let t = spec && spec.target != null ? spec.target : null;
  if(t == null){
    let sx = 'm'; try{ sx = loadProfile().sex === 'female' ? 'f' : 'm'; }catch(e){}
    t = base.rda ? base.rda[sx] : null;
  }
  return {t: t > 0 ? t : null, limit: !!base.limit, ul: base.ul || null};
}

// ---- the foods --------------------------------------------------------------
// American chain menus carry a brand in capitals ("APPLEBEE'S, ...") and are
// menus, not foods to learn from; baby food and formula aren't for this either.
// Case matters for this one: a chain's name in capitals.
const LIB_CAPS = /^[A-Z][A-Z0-9'&.\- ]{2,},|^[A-Z]{3,}\s/;
const LIB_SKIP = /babyfood|baby food|\bbaby\b|toddler|infant formula|meal replacement|supplement|protein powder|^formulated|^beverages?, .*powder|^leavening|nutrition bar|meal bar|creamer|weighed with|as ingredient|industrial|shortening|meat extender|alaska native|\b(bear|beaver|raccoon|squirrel|opossum|muskrat|caribou|moose|seal|whale|walrus|armadillo|tunicate|oopah|frog legs|turtle|jellyfish|rennin|sisymbrium|cottonseed|willow)\b|\((alaska native|navajo|shoshone|northern plains|apache|hopi)/i;
// Fine to list under a limit (that IS where salt and sugar come from), but not
// a food to suggest for a good nutrient: concentrates, condiments and dishes.
const LIB_NOTFOOD = /masala|curry paste|seasoning|stock cube|stock gel|\bstock\b|bouillon|gravy|extract|\byeast\b|marmite|vegemite|gluten|lemon ?grass|wattle|powder|dried egg|dehydrated|freeze-dried|\bsauce\b|ketchup|mayonnaise|dressing|syrup|jelly|gelatin|\bjerky\b|rinds|crackling/i;
// Weighed dry, fortified or ground into a flour: true per 100 g, not how it's eaten.
const LIB_CONC = /^cereals?\b|mature seeds, raw|uncooked|fish oil|cod liver oil|\b(dried|dry|dehydrated|flour|powder|concentrate|isolate|defatted|fortified|enriched|ready-to-eat|instant|gums?|granules)\b/i;
const LIB_MIXED = /\b(and|with|w\/)\b|&|salad|sandwich|burger|pizza|\bpie\b|soup|stew|casserole|\bcurry\b|\bcake\b|\broll\b|\bwrap\b|\bbar\b|bars\b|snack|crisps|chips|biscuit|cookie|cereal bar|takeaway|ready meal|meal\b|dish\b|lasagne|risotto|paella|omelette|quiche|sushi/i;
const LIB_RAWMEAT = /\b(beef|lamb|pork|chicken|turkey|liver|kidney|mince|steak|bacon|sausage|duck|venison|veal|goose|rabbit|squid|octopus)\b/i;

// What kind of food it is: for the filter chips and for the drawn tile.
const LIB_CATS = [
  {k:'nuts', n:'Nuts & seeds', e:'\u{1F95C}', re:/\b(nut|nuts|almond|almonds|cashew|walnut|pecan|pistachio|hazelnut|macadamia|brazil|peanut|peanuts|seed|seeds|tahini|chia|flax|linseed|sesame|pumpkin seed|sunflower)\b/i},
  {k:'fish', n:'Fish & seafood', e:'\u{1F41F}', re:/\b(fish|salmon|tuna|cod|haddock|mackerel|sardine|sardines|herring|trout|anchov\w*|prawn|prawns|shrimp|crab|lobster|mussel|mussels|oyster|oysters|clam|clams|scallop|scallops|pilchard|pilchards|kipper|plaice|sole|tilapia|halibut|roe|caviar|whitebait|pollock|hake|sea bass|bream|swordfish|eel|cockles?|winkles?|squid|octopus|calamari|mollusks?|molluscs?|cuttlefish|whelks?|abalone|snails?|escargot|sprats?|smelt|shad|sablefish|mullet|monkfish|seafood|kippers?)\b/i},
  {k:'meat', n:'Meat', e:'\u{1F357}', re:/\b(chicken|beef|pork|lamb|turkey|duck|ham|bacon|sausage|sausages|liver|kidney|venison|veal|mince|steak|goose|rabbit|pheasant|offal|tongue|gammon|salami|chorizo|prosciutto|pate|black pudding|haggis|mutton|goat|veal|brisket|meatball|burger|liverwurst|gizzard|heart|partridge|quail|game meat|bison|buffalo|deer)\b/i},
  {k:'dairy', n:'Dairy & eggs', e:'\u{1F9C0}', re:/\b(milk|cheese|cheddar|yogurt|yoghurt|cream|butter|egg|eggs|kefir|quark|whey|fromage|mozzarella|parmesan|feta|brie|ricotta|paneer|custard|skyr)\b/i},
  {k:'beans', n:'Beans & grains', e:'\u{1F33E}', re:/\b(bean|beans|lentil|lentils|chickpea|chickpeas|peas|pea|tofu|tempeh|soya|soy|edamame|oat|oats|porridge|rice|bread|pasta|wheat|barley|quinoa|cereal|flour|bran|rye|millet|buckwheat|couscous|noodle|noodles|bulgur|spelt|muesli|granola|cracker|crispbread|wholemeal|wholegrain|bagel|tortilla)\b/i},
  {k:'fruit', n:'Fruit', e:'\u{1F353}', re:/\b(apple|apples|banana|bananas|berry|berries|blueberries|strawberries|raspberries|blackberries|blackcurrants?|redcurrants?|orange|oranges|kiwi|kiwifruit|mango|grape|grapes|melon|watermelon|pear|peach|plum|cherry|cherries|apricot|apricots|fig|figs|dates?|lemon|lime|pineapple|papaya|guava|pomegranate|raisins?|sultanas?|prunes?|avocado|avocados|grapefruit|satsuma|clementine|nectarine|passion fruit|lychee|cranberr\w*|gooseberr\w*|currants?|rhubarb|fruit|tangerine|persimmon|jackfruit|acerola)\b/i},
  {k:'veg', n:'Vegetables', e:'\u{1F966}', re:/\b(spinach|kale|broccoli|cabbage|carrot|carrots|pepper|peppers|tomato|tomatoes|potato|potatoes|sweet potato|onion|onions|garlic|leek|leeks|lettuce|cucumber|celery|courgette|zucchini|aubergine|eggplant|mushroom|mushrooms|cauliflower|sprouts|asparagus|beetroot|beet|squash|pumpkin|parsnip|turnip|swede|radish|rocket|watercress|chard|okra|artichoke|fennel|greens|collard|pak choi|bok choy|vegetable|vegetables|corn|sweetcorn|seaweed|spirulina)\b/i}
];
const LIB_OTHER = {k:'other', n:'Other', e:'\u{1F37D}\u{FE0F}'};
// The drawn tile, when there's no photo: the food's own emoji where there is one.
const LIB_EMO = [
  [/avocado/,'\u{1F951}'], [/\begg/,'\u{1F95A}'], [/cheese|cheddar|parmesan|mozzarella|feta|brie/,'\u{1F9C0}'],
  [/milk|kefir/,'\u{1F95B}'], [/yogh?urt|skyr/,'\u{1F963}'], [/butter(?!nut)/,'\u{1F9C8}'], [/banana/,'\u{1F34C}'],
  [/watermelon/,'\u{1F349}'], [/melon/,'\u{1F348}'], [/apple/,'\u{1F34E}'], [/orange|satsuma|clementine|tangerine/,'\u{1F34A}'],
  [/lemon|lime/,'\u{1F34B}'], [/grape|raisin|sultana/,'\u{1F347}'], [/cherr/,'\u{1F352}'], [/peach|nectarine|apricot/,'\u{1F351}'],
  [/pear/,'\u{1F350}'], [/kiwi/,'\u{1F95D}'], [/mango|papaya|pawpaw|guava/,'\u{1F96D}'], [/pineapple/,'\u{1F34D}'],
  [/coconut/,'\u{1F965}'], [/blueberr|blackcurrant|blackberr/,'\u{1FAD0}'], [/strawberr|raspberr/,'\u{1F353}'],
  [/broccoli|kale|cabbage|sprout/,'\u{1F966}'], [/spinach|lettuce|chard|watercress|rocket|pak choi|bok choy|greens|leaf/,'\u{1F96C}'],
  [/sweet potato|yam/,'\u{1F360}'], [/potato/,'\u{1F954}'], [/carrot/,'\u{1F955}'], [/tomato/,'\u{1F345}'],
  [/pepper|capsicum|pimiento/,'\u{1FAD1}'], [/sweetcorn|corn\b/,'\u{1F33D}'], [/cucumber|courgette|zucchini/,'\u{1F952}'],
  [/garlic/,'\u{1F9C4}'], [/onion|leek/,'\u{1F9C5}'], [/mushroom/,'\u{1F344}'], [/aubergine|eggplant/,'\u{1F346}'],
  [/peanut/,'\u{1F95C}'], [/almond|hazelnut|chestnut|walnut|pecan|cashew|brazil|macadamia|pistachio|\bnut/,'\u{1F330}'],
  [/bean|lentil|chickpea|\bpeas?\b|soya|soy|edamame|tofu|tempeh/,'\u{1FAD8}'], [/bread|toast|bagel/,'\u{1F35E}'],
  [/rice/,'\u{1F35A}'], [/pasta|spaghetti|noodle/,'\u{1F35D}'], [/oat|porridge|muesli|granola|cereal|bran/,'\u{1F963}'],
  [/prawn|shrimp/,'\u{1F990}'], [/crab/,'\u{1F980}'], [/lobster/,'\u{1F99E}'], [/squid|octopus|calamari/,'\u{1F991}'],
  [/oyster|mussel|clam|scallop|cockle/,'\u{1F9AA}'], [/chicken|turkey|duck|goose/,'\u{1F357}'], [/bacon/,'\u{1F953}'],
  [/beef|steak|lamb|pork|venison|veal|mince|liver|kidney|\bham\b|gammon/,'\u{1F969}'], [/honey/,'\u{1F36F}'],
  [/chocolate|cocoa/,'\u{1F36B}'], [/olive/,'\u{1FAD2}'], [/seed|chia|flax|linseed|sesame|tahini/,'\u{1F33B}']
];
function libEmoji(name, cat){
  const n = String(name || '').toLowerCase();
  for(const [re, e] of LIB_EMO) if(re.test(n)) return e;
  return cat.e;
}
function libCatOf(name){
  const n = String(name || '');
  // "Peanut butter" is a nut; "butternut squash" is a vegetable; "coconut milk" is a nut.
  if(/butternut/i.test(n)) return LIB_CATS.filter(c=>c.k === 'veg')[0];
  for(const c of LIB_CATS) if(c.re.test(n)) return c;
  return LIB_OTHER;
}

let libPoolCache = null;
// v231: built a slice at a time while the app is idle (libPoolStep), or all at once if
// something needs it now (libPool finishes whatever is left). Same rows, same order.
let libPoolBuild = null;
function libPoolStart(){
  const out = [], seen = {};
  const add = (f, src) => {
    if(!f || !f.name || LIB_SKIP.test(f.name) || LIB_CAPS.test(f.name)) return;
    if(!(f.kcal100 >= 0)) return;
    const low = String(f.name).toLowerCase().trim();
    if(seen[low]) return;
    seen[low] = 1;
    const cat = libCatOf(f.name);
    const rawMeat = /\braw\b/i.test(f.name) && LIB_RAWMEAT.test(f.name);
    let ok = true, loose = true;
    try{
      loose = !(NOT_A_PORTION.test(f.name) || HERB_OR_SPICE.test(f.name)) &&
              !(typeof BRANDS !== 'undefined' && BRANDS.test(f.name));
      ok = loose && richOk(f) && !LIB_NOTFOOD.test(f.name) && !LIB_MIXED.test(f.name) &&
           !(LIB_CONC.test(f.name) && cat.k !== 'fruit');
    }catch(e){}
    out.push({f, low, src, cat, rawMeat, ok, loose});
  };
  const srcs = [{get: ()=>{ try{ return typeof LOCAL_FOODS === 'undefined' ? [] : LOCAL_FOODS; }catch(e){ return []; } },
                 feed: row => { if(isPerItemRow(row)) return; let f = null; try{ f = localToFood(row); }catch(e){ f = null; } add(f, 'COACH'); }, i: 0, rows: null}];
  try{ NF_TABLES.forEach(t => srcs.push({get: () => nfAll(t.k), feed: r => add(r, t.k), i: 0, rows: null})); }catch(e){}
  return {out, srcs, si: 0};
}
function libPoolStep(budgetMs){
  if(libPoolCache) return true;
  const B = libPoolBuild || (libPoolBuild = libPoolStart());
  const end = budgetMs == null ? Infinity : performance.now() + budgetMs;
  while(B.si < B.srcs.length){
    const s = B.srcs[B.si];
    if(!s.rows) s.rows = s.get() || [];
    while(s.i < s.rows.length){
      s.feed(s.rows[s.i++]);
      if((s.i & 63) === 0 && performance.now() > end) return false;
    }
    B.si++;
    if(performance.now() > end) return false;
  }
  libPoolCache = B.out; libPoolBuild = null;
  return true;
}
function libPool(){
  if(libPoolCache) return libPoolCache;
  libPoolStep(null);
  return libPoolCache;
}
const LIB_SRC_N = {COACH:'COACH', UK:'UK food tables', AU:'Australian food tables', US:'USDA'};

// What a food has of a nutrient, per 100 g. Null means not measured: never zero.
function libPer100(f, k){
  if(!f) return null;
  let v = null;
  if(k === 'kcal') v = f.kcal100;
  else if(k === 'protein') v = f.p100;
  else if(k === 'carbs') v = f.c100;
  else if(k === 'fat') v = f.f100;
  else if(k === 'sugar') v = f.sug100;
  else if(k === 'satfat') v = f.sat100;
  else if(k === 'freesugar'){
    if(f.free100 != null) v = f.free100;
    else if(f.sug100 != null){
      let fr = null;
      try{ fr = freeSugarFractionFor(f); }catch(e){ fr = null; }
      v = (fr && fr.frac != null) ? f.sug100 * fr.frac : null;
    }
  }
  else v = f.micros100 ? f.micros100[k] : null;
  v = Number(v);
  return (v != null && isFinite(v)) ? v : null;
}

// Foods ranked for one nutrient. A "good" nutrient only lists real foods you'd
// eat a portion of; a limit lists everything, because a crisp or a sauce IS
// where salt and sugar come from.
const libRankCache = {};
const LIB_GENERIC = /^(seed|nut|meat|flesh|cooked|raw|canned|tinned|dried|fresh|boiled|grilled|roasted|roast|fried|baked|poached|steamed|stewed|microwaved|fillet|fillets|breast|whole|plain|only|and|with|in|on|the|a|of|or|for|without|skin|salt|added|drained|solids|liquid|unsalted|salted|frozen|prepared|kernel|ns|as|to|from|mature|immature|regular|commercial|average|includes|homemade|weighed|edible|portion|lean|fat|trimmed|untrimmed|separable|ready|eat|low|reduced|free|light|lite|sodium|all|clas|classe|mixed|specie|species|english|hulled|dehulled|topping|farmed|wild|atlantic|pacific|american|european|chinese|common|smoked|kippered|chicken|pork|beef|lamb|turkey|veal|fish|cheese|mollusk|mollusc|nuts|seeds|fruit|vegetable|raw|style|type|variety|brand|retail|cut|cuts|piece|pieces|slice|sliced|diced|chopped|shredded|grated|ground|flaked|large|small|medium|red|green|yellow|white|black|brown|sweet|bean|beans|leaves|leaf|simmered|braised|broiled|broiler|broilers|fryer|fryers|pan|heat|moist|method|cooking|rotisserie|barbecued|stir|deep|shallow|microwave|done|well|rare|separ|separable|choice|select|prime|grade|retail|edible|portion)$/i;
// Two names for one thing.
const LIB_SYN = {flaxseed:'flax', linseed:'flax', capsicum:'pepper', courgette:'zucchini', aubergine:'eggplant',
  garbanzo:'chickpea', prawn:'shrimp', coriander:'cilantro', rocket:'arugula', yoghurt:'yogurt', kiwifruit:'kiwi',
  pawpaw:'papaya', acerola:'westindiancherry', mince:'ground'};
function libNouns(name){
  const out = [];
  String(name).toLowerCase().replace(/west indian cherr\w*/g, 'westindiancherry').split(/[^a-z0-9]+/).forEach(x=>{
    x = x.replace(/(ies)$/, 'y').replace(/s$/, '');
    x = LIB_SYN[x] || x;
    if(x.length > 2 && !LIB_GENERIC.test(x) && out.indexOf(x) < 0) out.push(x);
  });
  return out;
}
// One line per food: a name whose words are all inside one already listed
// ("Cheese, parmesan, low sodium" after "Parmesan") is the same food again.
function libDedupe(rows){
  const sets = [], byWord = {}, out = [];
  rows.forEach(r=>{
    const ns = libNouns(r.e.f.name);
    if(!ns.length) return;
    const cand = {};
    ns.forEach(w=>(byWord[w] || []).forEach(i=>{ cand[i] = 1; }));
    for(const i in cand){
      const t = sets[i];
      const sub = ns.every(w=>t.indexOf(w) >= 0), sup = t.every(w=>ns.indexOf(w) >= 0);
      if(sub || sup) return;
    }
    const id = sets.length;
    sets.push(ns);
    ns.forEach(w=>{ (byWord[w] = byWord[w] || []).push(id); });
    out.push(r);
  });
  return out;
}
function libRank(k){
  if(libRankCache[k]) return libRankCache[k];
  const nut = libNut(k);
  const lim = !!(nut && nut.limit);
  const rows = [];
  libPool().forEach(e=>{
    if(e.rawMeat) return;
    if(lim ? !e.loose : !e.ok) return;
    const v = libPer100(e.f, k);
    if(v == null || !(v > 0)) return;
    rows.push({e, v});
  });
  rows.sort((a,b)=>b.v - a.v);
  // The same food from three tables is one line: the richest version wins.
  const out = libDedupe(rows);
  libRankCache[k] = out;
  return out;
}

// ---- the amount -------------------------------------------------------------
let libAmt = null;
function libAmount(){
  if(libAmt) return libAmt;
  let a = null;
  try{ a = JSON.parse(CS.getItem(LIB_AMT_KEY)); }catch(e){ a = null; }
  if(!a || !(a.mode === 'portion' || (a.mode === 'g' && Number(a.g) > 0))) a = {mode:'g', g:100};
  libAmt = a;
  return a;
}
function libSetAmount(a){
  libAmt = a;
  try{ CS.setItem(LIB_AMT_KEY, JSON.stringify(a)); }catch(e){}
}
const LIB_PORTION = new WeakMap();
function libPortionOf(f){
  let p = LIB_PORTION.get(f);
  if(p === undefined){
    try{ p = realisticPortion(f); }catch(e){ p = 100; }
    if(!(p > 0)) p = 100;
    LIB_PORTION.set(f, p);
  }
  return p;
}
function libGramsFor(f){
  const a = libAmount();
  return a.mode === 'portion' ? libPortionOf(f) : Number(a.g);
}
function libAmtLabel(a){
  a = a || libAmount();
  if(a.mode === 'portion') return 'a portion';
  const g = Number(a.g);
  if(g >= 1000) return libTrim(g / 1000) + ' kg';
  return libTrim(g) + ' g';
}
function libTrim(v){
  if(v >= 100) return Math.round(v).toLocaleString('en-GB');
  if(v >= 10) return String(Math.round(v * 10) / 10);
  if(v >= 1) return String(Math.round(v * 100) / 100);
  return String(Number(v.toPrecision(2)));
}
// A value in its unit, stepped to a readable one (0.004 g reads as 4 mg).
function libFmt(v, u){
  if(v == null || !isFinite(v)) return {n:'\u2014', u:''};
  let x = v, unit = u;
  const steps = {g:['g', 1], mg:['mg', 1e-3], ug:['\u00b5g', 1e-6]};
  if(u === 'g' || u === 'mg' || u === 'ug'){
    const grams = v * steps[u][1];
    if(grams >= 1){ x = grams; unit = 'g'; }
    else if(grams >= 1e-3){ x = grams * 1e3; unit = 'mg'; }
    else { x = grams * 1e6; unit = '\u00b5g'; }
    // Keep a vitamin in its own unit when the table uses it and it's still readable.
    if(u === 'mg' && unit === 'g' && grams < 10){ x = v; unit = 'mg'; }
    if(u === 'ug' && unit === 'mg' && grams < 1e-2){ x = v; unit = '\u00b5g'; }
  }
  if(x >= 1000 && unit === 'kcal') return {n: Math.round(x).toLocaleString('en-GB'), u: 'kcal'};
  return {n: libTrim(x), u: unit};
}
function libPct(v, k){
  const t = libTarget(k);
  if(!(t.t > 0) || v == null) return null;
  return v / t.t * 100;
}
// Over the safe upper limit at this amount: said plainly, in place of the percentage.
// Vitamin A's limit is for retinol, the animal form. Carrots and spinach carry
// beta-carotene, which the body only converts as it needs, so no warning there.
const LIB_ANIMAL_CAT = {meat:1, fish:1, dairy:1};
function libOverUL(v, k, cat){
  const t = libTarget(k);
  if(k === 'vitamin-a' && !(cat && LIB_ANIMAL_CAT[cat.k])) return false;
  return !t.limit && t.ul > 0 && v > t.ul;
}
function libPctText(p, k, v, cat){
  if(v != null && libOverUL(v, k, cat)) return '<em class="lib-ul">Over the safe upper limit</em>';
  if(p == null) return '';
  const lim = libTarget(k).limit;
  const of = lim ? 'of your max' : 'of your day';
  if(p >= 200) return libTrim(p / 100) + '\u00d7 ' + (lim ? 'your max' : 'your day');
  if(p < 1) return '<1% ' + of;
  return Math.round(p) + '% ' + of;
}

// ---- photos ----------------------------------------------------------------
/* One word per food, picked by hand so a photo can't be of the wrong thing:
   "liver" is the dish, not the organ; "salmon" is the fillet, not the fish in a
   river. Order matters: the longer name is tested before the shorter one inside
   it ("sweet potato" before "potato"). The word is a Wikipedia search, and one
   answer is shared by every food with that word, so a list of 30 asks a handful
   of times, once ever. */
const LIB_PHOTO = [
  ['sweet potato','Sweet potato'], ['peanut butter','Peanut butter'], ['brussels sprout','Brussels sprout'],
  ['kidney bean','Kidney bean'], ['black bean','Black turtle bean'], ['baked bean','Baked beans'],
  ['butter bean','Lima bean'], ['broad bean','Vicia faba'], ['green bean','Green bean'], ['soya bean','Soybean'],
  ['soybean','Soybean'], ['edamame','Edamame'], ['chickpea','Chickpea'], ['lentil','Lentil'], ['tofu','Tofu'],
  ['tempeh','Tempeh'], ['hummus','Hummus'], ['coconut','Coconut'], ['olive oil','Olive oil'], ['olive','Olive'],
  ['dark chocolate','Types of chocolate'], ['chocolate','Chocolate'], ['oyster','Oyster'], ['mussel','Mussel'],
  ['clam','Clams casino'], ['scallop','Scallop'], ['prawn','Shrimp and prawn as food'], ['shrimp','Shrimp and prawn as food'],
  ['crab','Crab meat'], ['lobster','Lobster'], ['squid','Squid as food'], ['octopus','Octopus as food'],
  ['salmon','Salmon as food'], ['sardine','Sardine'], ['mackerel','Mackerel as food'],
  ['herring','Herring as food'], ['kipper','Kipper'], ['anchov','Anchovies as food'], ['tuna','Tuna as food'],
  ['trout','Trout'], ['cod','Cod as food'], ['haddock','Haddock'], ['pilchard','Sardine'],
  ['caviar','Caviar'], ['roe','Roe'], ['liver','Liver (food)'], ['kidney','Kidney (food)'],
  ['chicken','Chicken as food'], ['turkey','Turkey meat'], ['duck','Duck as food'], ['bacon','Bacon'],
  ['ham','Ham'], ['sausage','Sausage'], ['pork','Pork'], ['lamb','Lamb and mutton'], ['venison','Venison'],
  ['beef','Beef'], ['steak','Steak'], ['egg','Egg as food'], ['cheddar','Cheddar cheese'],
  ['parmesan','Parmigiano Reggiano'], ['mozzarella','Mozzarella'], ['feta','Feta'], ['cheese','Cheese'],
  ['greek yog','Strained yogurt'], ['yogurt','Yogurt'], ['yoghurt','Yogurt'], ['kefir','Kefir'],
  ['milk','Milk'], ['butter','Butter'], ['cream','Cream'], ['whey','Whey'],
  ['almond','Almond'], ['cashew','Cashew'], ['walnut','Walnut'], ['pecan','Pecan'], ['pistachio','Pistachio'],
  ['hazelnut','Hazelnut'], ['macadamia','Macadamia'], ['brazil nut','Brazil nut'], ['peanut','Peanut'],
  ['chia','Chia seed'], ['flax','Flax'], ['linseed','Flax'], ['sesame','Sesame'], ['tahini','Tahini'],
  ['pumpkin seed','Pepita'], ['sunflower seed','Sunflower seed'], ['hemp','Hemp seed'],
  ['oat','Oat'], ['porridge','Porridge'], ['muesli','Muesli'], ['granola','Granola'], ['quinoa','Quinoa'],
  ['brown rice','Brown rice'], ['rice','Rice'], ['pasta','Pasta'], ['noodle','Noodle'], ['couscous','Couscous'],
  ['buckwheat','Buckwheat'], ['barley','Barley'], ['rye bread','Rye bread'], ['bread','Bread'], ['bagel','Bagel'],
  ['wheat germ','Wheat germ'], ['wheatgerm','Wheat germ'], ['bran','Bran'],
  ['blueberr','Blueberry'], ['strawberr','Strawberry'], ['raspberr','Raspberry'], ['blackberr','Blackberry'],
  ['blackcurrant','Blackcurrant'], ['cranberr','Cranberry'], ['goji','Goji'], ['cherr','Cherry'],
  ['acerola','Malpighia emarginata'], ['guava','Guava'], ['kiwi','Kiwifruit'], ['papaya','Papaya'],
  ['mango','Mango'], ['pineapple','Pineapple'], ['orange','Orange (fruit)'], ['grapefruit','Grapefruit'],
  ['lemon','Lemon'], ['lime','Lime (fruit)'], ['banana','Banana'], ['apple','Apple'], ['pear','Pear'],
  ['peach','Peach'], ['nectarine','Nectarine'], ['apricot','Apricot'], ['plum','Plum'], ['prune','Prune'],
  ['raisin','Raisin'], ['sultana','Sultana (grape)'], ['date','Date palm'], ['fig','Common fig'],
  ['grape','Grape'], ['watermelon','Watermelon'], ['melon','Melon'], ['pomegranate','Pomegranate'],
  ['avocado','Avocado'], ['passion fruit','Passionfruit'], ['lychee','Lychee'],
  ['spinach','Spinach'], ['kale','Kale'], ['broccoli','Broccoli'], ['cauliflower','Cauliflower'],
  ['cabbage','Cabbage'], ['watercress','Watercress'], ['rocket','Eruca vesicaria'], ['lettuce','Lettuce'],
  ['chard','Chard'], ['pak choi','Bok choy'], ['bok choy','Bok choy'], ['asparagus','Asparagus as food'],
  ['red pepper','Bell pepper'], ['pepper, ','Bell pepper'], ['peppers','Bell pepper'], ['tomato','Tomato'],
  ['carrot','Carrot'], ['beetroot','Beetroot'], ['potato','Potato'], ['pumpkin','Pumpkin'], ['squash','Cucurbita'],
  ['courgette','Zucchini'], ['zucchini','Zucchini'], ['cucumber','Cucumber'], ['celery','Celery'],
  ['mushroom','Edible mushroom'], ['onion','Onion'], ['leek','Leek'], ['garlic','Garlic'], ['parsnip','Parsnip'],
  ['sweetcorn','Sweet corn'], ['peas','Pea'], ['okra','Okra'], ['aubergine','Eggplant'], ['artichoke','Artichoke'],
  ['seaweed','Edible seaweed'], ['spirulina','Spirulina (dietary supplement)'], ['nori','Nori']
];
function libPhotoWord(name){
  const n = ' ' + String(name || '').toLowerCase() + ' ';
  for(const [w, q] of LIB_PHOTO){
    // Whole words for short ones, so "ham" isn't found inside "graham".
    const re = w.length <= 4 ? new RegExp('[^a-z]' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + 's?[^a-z]') : null;
    if(re ? re.test(n) : n.indexOf(w) >= 0) return q;
  }
  return null;
}
const libPhotoWait = {};
let libPhotoBusy = 0;
const libPhotoQueue = [];
function libPhotoCached(q){
  if(!q) return null;
  try{ const v = thumbGet('wk:' + q); return v === undefined ? undefined : v; }catch(e){ return undefined; }
}
function libPhotoFetch(q){
  if(!q) return Promise.resolve(null);
  const c = libPhotoCached(q);
  if(c !== undefined) return Promise.resolve(c);
  if(libPhotoWait[q]) return libPhotoWait[q];
  libPhotoWait[q] = new Promise(res=>{
    libPhotoQueue.push(async ()=>{
      let url = null, ok = false;
      const base = 'https://en.wikipedia.org/w/api.php?action=query&format=json&origin=*' +
        '&prop=pageimages&piprop=thumbnail&pithumbsize=360';
      const pick = j => {
        const pages = (j && j.query && j.query.pages) || {};
        for(const id in pages){ const t = pages[id].thumbnail; if(t && t.source) return t.source; }
        return null;
      };
      try{
        // The exact article first; if that title has moved or has no picture,
        // Wikipedia's own search for the same words.
        let r = await fetch(base + '&redirects=1&titles=' + encodeURIComponent(q));
        if(r.ok){ ok = true; url = pick(await r.json()); }
        if(ok && !url){
          r = await fetch(base + '&generator=search&gsrnamespace=0&gsrlimit=1&gsrsearch=' + encodeURIComponent(q + ' food'));
          if(r.ok) url = pick(await r.json());
        }
      }catch(e){ ok = false; }
      // No signal: ask again another day. A real "no picture" is remembered.
      if(ok){ try{ thumbPut('wk:' + q, url); }catch(e){} }
      delete libPhotoWait[q];
      res(url);
    });
    libPhotoPump();
  });
  return libPhotoWait[q];
}
function libPhotoPump(){
  while(libPhotoBusy < 4 && libPhotoQueue.length){
    const job = libPhotoQueue.shift();
    libPhotoBusy++;
    job().finally(()=>{ libPhotoBusy--; libPhotoPump(); });
  }
}
// A photo tile: the drawn fallback is always there underneath; the photo fades in on top.
function libPhotoHTML(name, cls, catOverride){
  const cat = catOverride || libCatOf(name);
  const q = libPhotoWord(name);
  const url = libPhotoCached(q);
  return '<span class="lib-ph ' + (cls || '') + ' c-' + cat.k + '"' + (q && url === undefined ? ' data-libph="' + esc(q) + '"' : '') + '>' +
    '<i class="lib-ph-e" aria-hidden="true">' + libEmoji(name, cat) + '</i>' +
    (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" onload="this.classList.add(\'in\')" onerror="this.remove()">' : '') +
    '</span>';
}
let libObs = null;
function libHydrate(root){
  if(!root) return;
  const els = root.querySelectorAll('[data-libph]');
  if(!els.length) return;
  const go = el=>{
    const q = el.getAttribute('data-libph');
    el.removeAttribute('data-libph');
    libPhotoFetch(q).then(url=>{
      if(!url || el.querySelector('img')) return;
      const im = document.createElement('img');
      im.alt = ''; im.onload = ()=>im.classList.add('in'); im.onerror = ()=>im.remove();
      im.src = url;
      el.appendChild(im);
      // Every other tile on screen waiting for the same word gets it too.
      document.querySelectorAll('[data-libph="' + CSS.escape(q) + '"]').forEach(o=>go(o));
    });
  };
  if(!('IntersectionObserver' in window)){ els.forEach(go); return; }
  if(!libObs) libObs = new IntersectionObserver(list=>{
    list.forEach(x=>{ if(x.isIntersecting){ libObs.unobserve(x.target); go(x.target); } });
  }, {rootMargin: '300px'});
  els.forEach(el=>libObs.observe(el));
}

// ---- the nutrient tile ------------------------------------------------------
function libTile(k, size){
  const nut = libNut(k);
  const kind = nut ? nut.kind : 'other';
  let main = LIB_SHORT[k] || (nut ? nut.n.slice(0, 3) : '?'), sub = '';
  if(LIB_EL[k]){ main = LIB_EL[k][0]; sub = String(LIB_EL[k][1]); }
  else if(LIB_VIT[k]){ main = LIB_VIT[k]; sub = 'vit'; }
  return '<span class="lib-tile k-' + kind + ' t-' + esc(k) + (size ? ' ' + size : '') + '" aria-hidden="true">' +
    (sub ? '<s>' + sub + '</s>' : '') + '<b>' + esc(main) + '</b></span>';
}
function libSys(k){ return SYSTEMS.filter(s=>s.k === k)[0] || null; }
// A system's drawing, already filled (no animation needed), sized for a card.
let libArtN = 0;
function libArt(key, pct){
  let s = ''; const uid = 'lib' + (++libArtN) + 'sac-';   // v256: its own id each time (one shared with a hidden copy lost its shape)
  try{ s = sysArt(key, pct == null ? 72 : pct, 'var(--accent)'); }catch(e){ s = ''; }
  if(!s) return '';
  const y = (120 - 120 * (pct == null ? 72 : pct) / 100).toFixed(1);
  return s.replace(' role="button" tabindex="0" aria-label="Play the level again"', ' aria-hidden="true"')
          .replace('width="168" height="168"', '')
          .replace('class="sysart"', 'class="sysart lib-art"')
          .replace('style="transform:translateY(120px)"', 'style="transform:translateY(' + y + 'px)"')
          .replace(/id="sac-/g, 'id="' + uid).replace(/url\(#sac-/g, 'url(#' + uid);
}
function libSysTone(key){ try{ return (ORGAN3[key] && ORGAN3[key].tone) || 'var(--accent)'; }catch(e){ return 'var(--accent)'; } }

// ---- foods you eat ----------------------------------------------------------
let libMineAt = 0, libMineSet = null;
function libMine(){
  if(libMineSet && Date.now() - libMineAt < 60000) return libMineSet;
  const s = {};
  try{ eatenHistory().forEach(r=>{ s[String(r.name).toLowerCase().trim()] = r.n; }); }catch(e){}
  libMineSet = s; libMineAt = Date.now();
  return s;
}

// ============================ the pages ======================================
let libState = {q: '', sys: null, nut: null, cat: 'all', shown: LIB_PAGE, food: null};

function openLibrary(){
  libState.q = '';
  const inp = document.getElementById('lib-q');
  if(inp) inp.value = '';
  libRenderHome();
  const sh = document.querySelector('#lib-backdrop .sheet');
  if(sh) sh.scrollTop = 0;
  openSheet('lib-backdrop');
  // The pool is big; build it just after the page is up, not before.
  setTimeout(()=>{ try{ libPool(); libRenderCount(); }catch(e){} }, 380);
}
function libRenderCount(){
  const el = document.getElementById('lib-count');
  if(!el) return;
  const n = libPoolCache ? libPoolCache.length : null;
  el.textContent = (n ? n.toLocaleString('en-GB') + ' foods \u00b7 ' : '') + libNuts().length + ' nutrients \u00b7 ' + SYSTEMS.length + ' body systems';
}

const LIB_HERO = ['Salmon', 'Blueberries', 'Almonds', 'Avocado', 'Broccoli', 'Eggs', 'Spinach', 'Lentils'];
function libRenderHome(){
  const hero = document.getElementById('lib-hero');
  if(hero){
    hero.innerHTML = '<div class="lib-mosaic">' + LIB_HERO.map((n, i)=>
      '<div class="m m' + i + '">' + libPhotoHTML(n) + '</div>').join('') + '</div>' +
      '<div class="lib-hero-t"><div class="lib-kick">COACH</div><h2>Food library</h2>' +
      '<p id="lib-count"></p></div>';
    libRenderCount();
    libHydrate(hero);
  }
  libRenderBody();
}
function libRenderBody(){
  const box = document.getElementById('lib-body');
  if(!box) return;
  const q = libState.q.trim().toLowerCase();
  box.innerHTML = q ? libSearchHTML(q) : libHomeHTML();
  libWire(box);
  libHydrate(box);
}
function libHomeHTML(){
  const fuel = LIB_FUEL.map(k=>libNut(k)).filter(x=>x);
  let h = '<div class="lib-h">Fuel</div><div class="lib-fuel">' + fuel.map(n=>
    '<button class="lib-fchip" data-libnut="' + n.k + '">' + libTile(n.k) + '<span>' + esc(n.n) + '</span></button>').join('') + '</div>';
  h += '<div class="lib-h">Body systems<span>tap one to explore</span></div><div class="lib-grid">' + SYSTEMS.map(s=>{
    const keys = s.all.slice(0, 4);
    return '<button class="lib-sc" data-libsys="' + s.k + '" style="--tone:' + libSysTone(s.k) + '">' +
      '<span class="lib-sc-art">' + libArt(s.k, 70) + '</span>' +
      '<span class="lib-sc-n">' + esc(s.n) + '</span>' +
      '<span class="lib-sc-c">' + s.all.length + ' nutrients</span>' +
      '<span class="lib-sc-t">' + keys.map(k=>libTile(k, 'xs')).join('') + (s.all.length > 4 ? '<em>+' + (s.all.length - 4) + '</em>' : '') + '</span>' +
    '</button>';
  }).join('') + '</div>';
  h += '<div class="lib-h">Every nutrient<span>A to Z</span></div><div class="lib-az">' +
    libNuts().slice().sort((a,b)=>a.n.localeCompare(b.n)).map(n=>
      '<button data-libnut="' + n.k + '">' + libTile(n.k, 'xs') + '<span>' + esc(n.n) + '</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>').join('') + '</div>';
  h += libFootHTML();
  return h;
}
function libFootHTML(){
  return '<p class="lib-foot">Figures from the UK, Australian and US government food tables and COACH\'s own food list, ' +
    'per 100 g as eaten. Your targets are your own. Photos: Wikipedia.</p>';
}
function libSearchHTML(q){
  const words = q.split(/\s+/).filter(x=>x);
  const hitN = libNuts().filter(n=>words.every(w=>n.words.indexOf(w) >= 0) || (LIB_EL[n.k] && LIB_EL[n.k][0].toLowerCase() === q));
  const hitS = SYSTEMS.filter(s=>words.every(w=>(s.n + ' ' + s.k).toLowerCase().indexOf(w) >= 0));
  let h = '';
  if(hitN.length){
    h += '<div class="lib-h">Nutrients</div><div class="lib-az">' + hitN.map(n=>
      '<button data-libnut="' + n.k + '">' + libTile(n.k, 'xs') + '<span>' + esc(n.n) +
      (n.sys.length ? '<s>' + n.sys.map(k=>libSys(k)).filter(x=>x).map(s=>s.ico).join(' ') + '</s>' : '') +
      '</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>').join('') + '</div>';
  }
  if(hitS.length){
    h += '<div class="lib-h">Body systems</div><div class="lib-az">' + hitS.map(s=>
      '<button data-libsys="' + s.k + '"><span class="lib-ico">' + s.ico + '</span><span>' + esc(s.n) + '</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>').join('') + '</div>';
  }
  // Foods too, from the third letter: a quick way to a food's full profile.
  if(q.length >= 3){
    const pool = libPool();
    const mine = libMine();
    const fh = pool.filter(e=>e.loose && words.every(w=>e.low.indexOf(w) >= 0))
      .sort((a,b)=>((mine[b.low] || 0) - (mine[a.low] || 0)) || ((b.ok ? 1 : 0) - (a.ok ? 1 : 0)) || (a.low.indexOf(words[0]) - b.low.indexOf(words[0])) || (a.low.length - b.low.length))
      .slice(0, 12);
    if(fh.length){
      h += '<div class="lib-h">Foods</div><div class="lib-fl">' + fh.map(e=>
        '<button class="lib-fr" data-libfood="' + pool.indexOf(e) + '">' + libPhotoHTML(e.f.name, 'sm', e.cat) +
        '<span class="lib-fr-n">' + esc(libName(e.f)) + '<s>' + esc(e.cat.n) + ' \u00b7 ' + esc(LIB_SRC_N[e.src] || e.src) +
        (mine[e.low] ? ' \u00b7 <b class="lib-mine">You eat this</b>' : '') + '</s></span>' +
        '<span class="lib-fr-v">' + Math.round(e.f.kcal100) + '<s>kcal / 100 g</s></span></button>').join('') + '</div>';
    }
  }
  if(!h) h = '<div class="lib-empty"><b>Nothing called \u201c' + esc(q) + '\u201d</b><span>Try a nutrient like iron, B12 or omega-3, a body system like bones, or a food.</span></div>';
  return h;
}
// Table names carry the lab's bookkeeping ("all classes", "separable lean only");
// the food reads better without it. Nothing about WHAT the food is goes.
function libClean(n){
  return String(n || '')
    .replace(/\s*\((includes|alaska|navajo|shoshone|northern|hopi|apache)[^)]*\)/gi, '')
    .replace(/,\s*(all classes|mixed species|nfs|ns as to [^,]*|separable lean (and fat|only)|lean only|flesh only|meat only|without (added )?salt|with salt|drained solids|edible portion|all grades|composite of [^,]*)(?=,|$)/gi, '')
    .replace(/\s+,/g, ',').replace(/,\s*$/, '').trim();
}
function libName(f){
  let n = f.name;
  try{ n = shownName(f.name, f) || f.name; }catch(e){}
  return libClean(n);
}
function libWire(root){
  root.querySelectorAll('[data-libnut]').forEach(b=>{ b.onclick = ()=>openLibNutrient(b.dataset.libnut); });
  root.querySelectorAll('[data-libsys]').forEach(b=>{ b.onclick = ()=>openLibSystem(b.dataset.libsys); });
  root.querySelectorAll('[data-libfood]').forEach(b=>{ b.onclick = ()=>openLibFood(Number(b.dataset.libfood)); });
}

// ---- a body system -----------------------------------------------------------
// Foods that cover the most of this system in a normal portion: each nutrient
// counts up to a full day, so one huge figure can't carry a food on its own.
const libSysBestCache = {};
function libSysBest(key, n){
  const s = libSys(key);
  if(!s) return [];
  if(libSysBestCache[key]) return libSysBestCache[key].slice(0, n || 8);
  const keys = s.all.filter(k=>{ const nu = libNut(k); return nu && !nu.limit; });
  const T = {}; keys.forEach(k=>{ T[k] = libTarget(k).t; });
  const rows = [];
  libPool().forEach(e=>{
    if(!e.ok || e.rawMeat) return;
    const g = libPortionOf(e.f) / 100;
    let sc = 0, hit = 0;
    keys.forEach(k=>{
      const v = libPer100(e.f, k);
      if(v == null || !(T[k] > 0)) return;
      const share = Math.min(1, v * g / T[k]);
      sc += share; if(share >= 0.15) hit++;
    });
    if(hit >= 2) rows.push({e, sc: sc / keys.length, hit});
  });
  rows.sort((a,b)=>b.sc - a.sc);
  const taken = {}, out = [];
  for(const r of rows){
    const ns = libNouns(r.e.f.name);
    if(!ns.length || ns.some(x=>taken[x])) continue;
    ns.forEach(x=>{ taken[x] = 1; });
    out.push(r);
    if(out.length >= 12) break;
  }
  libSysBestCache[key] = out;
  return out.slice(0, n || 8);
}
function openLibSystem(key){
  const s = libSys(key);
  if(!s) return;
  libState.sys = key;
  const box = document.getElementById('libsys-body');
  const tone = libSysTone(key);
  const page = (typeof SYS_PAGE !== 'undefined' && SYS_PAGE[key]) || {};
  const bt = document.getElementById('libsys-bt');
  if(bt) bt.textContent = s.n;
  let h = '<div class="lib-shero" style="--tone:' + tone + '"><div class="lib-shero-art">' + libArt(key, 78) + '</div>' +
    '<div class="lib-kick">Body system</div><h2>' + esc(s.n) + '</h2><p>' + esc(s.blurb) + '</p></div>';
  const best = libSysBest(key, 10);
  if(best.length){
    h += '<div class="lib-h">Foods that feed it most<span>in a normal portion</span></div><div class="lib-carousel">' +
      best.map(r=>'<button class="lib-cc" data-libfood="' + libPool().indexOf(r.e) + '">' +
        libPhotoHTML(r.e.f.name, 'lg', r.e.cat) +
        '<span class="lib-cc-n">' + esc(libName(r.e.f)) + '</span>' +
        '<span class="lib-cc-s">' + r.hit + ' of its nutrients</span></button>').join('') + '</div>';
  }
  h += '<div class="lib-h">Its nutrients<span>' + s.all.length + '</span></div><div class="lib-nl">' + s.all.map(k=>{
    const n = libNut(k);
    if(!n) return '';
    const top = libRank(k).slice(0, 3);
    return '<button class="lib-nr" data-libnut="' + k + '">' + libTile(k) +
      '<span class="lib-nr-t"><b>' + esc(n.n) + (n.limit ? ' <em class="lib-lim">keep under</em>' : '') + '</b>' +
      '<span>' + esc(s.does[k] || '') + '</span>' +
      (top.length ? '<span class="lib-stack">' + top.map(r=>libPhotoHTML(r.e.f.name, 'xs', r.e.cat)).join('') +
        '<s>' + esc(top.map(r=>libShort(r.e.f)).join(', ')) + '</s></span>' : '') +
      '</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>';
  }).join('') + '</div>';
  if(page.tips && page.tips.length){
    h += '<div class="lib-h">What helps it</div><div class="lib-tips">' + page.tips.map(t=>'<p>' + esc(t) + '</p>').join('') + '</div>';
  }
  h += libFootHTML();
  box.innerHTML = h;
  libWire(box);
  libHydrate(box);
  const sh = document.querySelector('#libsys-backdrop .sheet');
  if(sh) sh.scrollTop = 0;
  openSheet('libsys-backdrop');
}
// "Almonds, flaked and ground" -> "Almonds"; the short name for a photo caption.
const LIB_CLASS = /^(nuts|seeds?|fish|mollusks?|molluscs?|crustaceans|cheese|cereals?|spices|vegetables|fruits?|beans|legumes|grains|game meat|beverages|oils?)$/i;
const LIB_ANIMAL = /^(chicken|beef|pork|lamb|turkey|veal|duck|goose|goat|venison|mutton)$/i;
function libShort(f){
  const p = libName(f).split(',').map(x=>x.trim()).filter(x=>x);
  let s = p[0] || '';
  // USDA puts the kind first: "Nuts, almonds" -> "Almonds"; "Chicken, liver" -> "Chicken liver".
  if(p[1] && LIB_CLASS.test(s)) s = p[1];
  else if(p[1] && LIB_ANIMAL.test(s) && !/cooked|raw|roast|grill|fried|boil|bak|stew|brais|broil|ground|whole|meat/i.test(p[1])) s = s + ' ' + p[1].toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---- a nutrient ----------------------------------------------------------------
function openLibNutrient(k){
  const n = libNut(k);
  if(!n) return;
  libState.nut = k; libState.cat = 'all'; libState.shown = LIB_PAGE;
  const bt = document.getElementById('libnut-bt');
  if(bt) bt.textContent = n.n;
  libRenderNutrient(true);
  const sh = document.querySelector('#libnut-backdrop .sheet');
  if(sh) sh.scrollTop = 0;
  openSheet('libnut-backdrop');
}
function libNutRows(){
  const k = libState.nut;
  let rows = libRank(k);
  if(libState.cat === 'mine'){
    const mine = libMine();
    rows = rows.filter(r=>mine[r.e.low]);
  } else if(libState.cat !== 'all') rows = rows.filter(r=>r.e.cat.k === libState.cat);
  // At "a portion" the order is what a portion gives, not what 100 g gives.
  if(libAmount().mode === 'portion'){
    rows = rows.map(r=>({e: r.e, v: r.v, pv: r.v * libPortionOf(r.e.f) / 100})).sort((a,b)=>b.pv - a.pv);
  }
  return rows;
}
function libRenderNutrient(fresh){
  const k = libState.nut;
  const n = libNut(k);
  const box = document.getElementById('libnut-body');
  if(!n || !box) return;
  const T = libTarget(k);
  const kindLine = n.kind === 'mineral' ? 'Mineral \u00b7 ' + LIB_EL[k][0] + ' \u00b7 element ' + LIB_EL[k][1]
                 : n.kind === 'vitamin' ? 'Vitamin ' + LIB_VIT[k] : LIB_KIND_N[n.kind];
  const unit = libFmt(T.t, n.u);
  let h = '<div class="lib-nhero k-' + n.kind + '">' + libTile(k, 'xl') +
    '<div class="lib-kick">' + esc(kindLine) + '</div><h2>' + esc(n.n) + '</h2>' +
    '<div class="lib-pills">' +
      (T.t ? '<span class="lib-pill">' + (T.limit ? 'Keep under ' : 'Your target ') + '<b>' + unit.n + ' ' + unit.u + '</b> a day</span>' : '') +
      (T.ul ? '<span class="lib-pill ghost">Upper limit ' + libFmt(T.ul, n.u).n + ' ' + libFmt(T.ul, n.u).u + '</span>' : '') +
    '</div>' +
    (k === 'omega3' ? '<button class="lib-xl" data-libnut="epadha">Oily fish is listed under <b>EPA + DHA</b>, the omega-3s it carries <i class="ti ti-chevron-right" aria-hidden="true"></i></button>' : '') +
    (k === 'epadha' ? '<button class="lib-xl" data-libnut="omega3">Plant omega-3 (flax, chia, walnuts) is under <b>Omega-3</b> <i class="ti ti-chevron-right" aria-hidden="true"></i></button>' : '') +
    '</div>';
  // What it does, one line per system it serves.
  const sys = n.sys.map(x=>libSys(x)).filter(x=>x);
  if(sys.length){
    h += '<div class="lib-h">What it does</div><div class="lib-does">' + sys.map(s=>
      '<button data-libsys="' + s.k + '" style="--tone:' + libSysTone(s.k) + '"><span class="lib-ico">' + s.ico + '</span>' +
      '<span><b>' + esc(s.n) + '</b>' + esc(s.does[k] || '') + '</span><i class="ti ti-chevron-right" aria-hidden="true"></i></button>').join('') + '</div>';
  }
  h += '<div id="libnut-live"></div>';
  box.innerHTML = h;
  libWire(box);
  libRenderNutrientLive();
}
function libAmountBar(){
  const a = libAmount();
  const opts = [['g', 1, '1 g'], ['g', 10, '10 g'], ['g', 100, '100 g'], ['g', 1000, '1 kg'], ['portion', 0, 'Portion']];
  const isPreset = a.mode === 'portion' || [1, 10, 100, 1000].indexOf(Number(a.g)) >= 0;
  return '<div class="lib-amt" role="tablist" aria-label="Amount">' + opts.map(([m, g, l])=>{
      const on = (m === 'portion' && a.mode === 'portion') || (m === 'g' && a.mode === 'g' && Number(a.g) === g);
      return '<button class="' + (on ? 'on' : '') + '" data-libamt="' + m + ':' + g + '">' + l + '</button>';
    }).join('') +
    '<button class="' + (!isPreset ? 'on' : '') + '" data-libamt="custom">' + (!isPreset ? libAmtLabel(a) : 'Custom') + '</button>' +
    '</div><div class="lib-custom" id="lib-custom"' + (libState.custom ? '' : ' hidden') + '>' +
      '<input id="lib-cg" type="number" inputmode="decimal" min="0.1" step="any" placeholder="Amount" value="' + (a.mode === 'g' && !isPreset ? libTrim(Number(a.g) >= 1000 ? a.g / 1000 : a.g) : '') + '">' +
      '<div class="lib-cu"><button data-libcu="g" class="' + (!(a.mode === 'g' && !isPreset && a.g >= 1000) ? 'on' : '') + '">g</button><button data-libcu="kg" class="' + (a.mode === 'g' && !isPreset && a.g >= 1000 ? 'on' : '') + '">kg</button></div>' +
      '<button class="lib-cgo" data-libcgo>Show</button></div>';
}
function libCatBar(){
  const rows = libRank(libState.nut);
  const counts = {};
  rows.forEach(r=>{ counts[r.e.cat.k] = (counts[r.e.cat.k] || 0) + 1; });
  const mine = libMine();
  const mineN = rows.filter(r=>mine[r.e.low]).length;
  const cats = [{k:'all', n:'All', e:''}].concat(LIB_CATS.filter(c=>counts[c.k])).concat(counts.other ? [LIB_OTHER] : []);
  return '<div class="lib-cats">' + cats.map(c=>
    '<button class="' + (libState.cat === c.k ? 'on' : '') + '" data-libcat="' + c.k + '">' + (c.e ? c.e + ' ' : '') + esc(c.n) + '</button>').join('') +
    (mineN ? '<button class="mine ' + (libState.cat === 'mine' ? 'on' : '') + '" data-libcat="mine">\u2605 Foods I eat</button>' : '') + '</div>';
}
function libRenderNutrientLive(){
  const k = libState.nut;
  const n = libNut(k);
  const live = document.getElementById('libnut-live');
  if(!n || !live) return;
  const rows = libNutRows();
  const mine = libMine();
  const amt = libAmount();
  const valAt = r => r.v * libGramsFor(r.e.f) / 100;
  let h = '';
  // The podium: the top three, big.
  const top = rows.slice(0, 3);
  if(top.length >= 3){
    h += '<div class="lib-pod">' + [1, 0, 2].map(i=>{
      const r = top[i], v = libFmt(valAt(r), n.u);
      return '<button class="lib-pd p' + (i + 1) + '" data-libfood="' + libPool().indexOf(r.e) + '">' +
        libPhotoHTML(r.e.f.name, 'pod', r.e.cat) + '<span class="lib-pd-r">' + (i + 1) + '</span>' +
        '<span class="lib-pd-n">' + esc(libShort(r.e.f)) + '</span>' +
        '<span class="lib-pd-v">' + v.n + '<s>' + v.u + '</s></span></button>';
    }).join('') + '</div>';
  }
  h += '<div class="lib-ctl">' + libAmountBar() + libCatBar() + '</div>';
  h += '<div class="lib-lh"><span>' + (n.limit ? 'Highest in ' : 'Richest in ') + esc(n.n.toLowerCase()) + '</span><span>in ' + libAmtLabel(amt) + '</span></div>';
  if(!rows.length){
    h += '<div class="lib-empty"><b>No foods here yet</b><span>' + (libState.cat === 'mine' ? 'None of the foods you\u2019ve logged have a figure for this.' : 'Nothing in this group has a figure for it.') + '</span></div>';
  } else {
    const max = valAt(rows[0]) || 1;
    const shown = rows.slice(0, libState.shown);
    h += '<div class="lib-list">' + shown.map((r, i)=>{
      const g = libGramsFor(r.e.f);
      const v = valAt(r), fv = libFmt(v, n.u), p = libPct(v, k);
      const w = Math.max(3, Math.min(100, v / max * 100));
      const port = amt.mode === 'portion' ? ' \u00b7 ' + libTrim(g) + ' g' : '';
      return '<button class="lib-row" data-libfood="' + libPool().indexOf(r.e) + '">' +
        '<span class="lib-rk">' + (i + 1) + '</span>' + libPhotoHTML(r.e.f.name, 'sm', r.e.cat) +
        '<span class="lib-rm"><span class="lib-rn">' + esc(libName(r.e.f)) + '</span>' +
          '<span class="lib-rs">' + (mine[r.e.low] ? '<b class="lib-mine">\u2605 You eat this</b> \u00b7 ' : '') + esc(r.e.cat.n) + port + '</span>' +
          '<span class="lib-bar k-' + n.kind + (n.limit ? ' lim' : '') + '"><em style="width:' + w.toFixed(1) + '%"></em></span></span>' +
        '<span class="lib-rv"><b>' + fv.n + '<s>' + fv.u + '</s></b>' + (p != null ? '<span>' + libPctText(p, k, v, r.e.cat) + '</span>' : '') + '</span>' +
      '</button>';
    }).join('') + '</div>';
    if(rows.length > libState.shown) h += '<button class="lib-more" data-libmore>Show more <s>' + (rows.length - libState.shown).toLocaleString('en-GB') + ' left</s></button>';
    h += '<p class="lib-foot">' + rows.length.toLocaleString('en-GB') + ' foods with a measured figure. ' +
      (n.limit ? 'Every food is listed here, because the everyday ones are where most of it comes from.'
               : 'Plain foods only: herbs, spices, powders, fortified and dried products and mixed dishes are left out.') +
      ' Tap a food for everything in it.</p>';
  }
  live.innerHTML = h;
  libWire(live);
  libHydrate(live);
  live.querySelectorAll('[data-libamt]').forEach(b=>{
    b.onclick = ()=>{
      const v = b.dataset.libamt;
      if(v === 'custom'){
        libState.custom = !libState.custom;
        const c = live.querySelector('#lib-custom');
        if(c){ c.hidden = !libState.custom; if(libState.custom){ const i = live.querySelector('#lib-cg'); if(i) i.focus(); } }
        return;
      }
      const [m, g] = v.split(':');
      libState.custom = false;
      libSetAmount(m === 'portion' ? {mode:'portion'} : {mode:'g', g:Number(g)});
      libRenderNutrientLive();
    };
  });
  live.querySelectorAll('[data-libcu]').forEach(b=>{
    b.onclick = ()=>{ live.querySelectorAll('[data-libcu]').forEach(x=>x.classList.toggle('on', x === b)); };
  });
  const goCustom = ()=>{
    const i = live.querySelector('#lib-cg');
    let v = i ? Number(String(i.value).replace(',', '.')) : 0;
    if(!(v > 0)) return;
    const kg = live.querySelector('[data-libcu="kg"].on');
    if(kg) v *= 1000;
    v = Math.min(100000, Math.max(0.1, v));
    libState.custom = false;
    libSetAmount({mode:'g', g: Math.round(v * 10) / 10});
    libRenderNutrientLive();
  };
  const cgo = live.querySelector('[data-libcgo]');
  if(cgo) cgo.onclick = goCustom;
  const ci = live.querySelector('#lib-cg');
  if(ci) ci.onkeydown = e=>{ if(e.key === 'Enter'){ e.preventDefault(); ci.blur(); goCustom(); } };
  live.querySelectorAll('[data-libcat]').forEach(b=>{
    b.onclick = ()=>{ libState.cat = b.dataset.libcat; libState.shown = LIB_PAGE; libRenderNutrientLive(); };
  });
  const more = live.querySelector('[data-libmore]');
  if(more) more.onclick = ()=>{ libState.shown += LIB_PAGE; libRenderNutrientLive(); };
}

// ---- a food -------------------------------------------------------------------
function openLibFood(i){
  const e = libPool()[i];
  if(!e) return;
  libState.food = i;
  libRenderFood();
  const sh = document.querySelector('#libfood-backdrop .sheet');
  if(sh) sh.scrollTop = 0;
  openSheet('libfood-backdrop');
}
function libRenderFood(){
  const e = libPool()[libState.food];
  const box = document.getElementById('libfood-body');
  if(!e || !box) return;
  const f = e.f;
  const g = libGramsFor(f);
  const mine = libMine();
  const bt = document.getElementById('libfood-bt');
  if(bt) bt.textContent = libShort(f);
  const macro = (k, lab, col) => {
    const v = libPer100(f, k);
    const fv = libFmt(v == null ? null : v * g / 100, k === 'kcal' ? 'kcal' : 'g');
    return '<div class="lib-mc" style="--c:' + col + '"><b>' + fv.n + '<s>' + (k === 'kcal' ? '' : fv.u) + '</s></b><span>' + lab + '</span></div>';
  };
  // Everything measured in it, by how much of your day this amount covers.
  const all = libNuts().filter(n=>n.k !== 'kcal').map(n=>{
    const v = libPer100(f, n.k);
    if(v == null || !(v > 0)) return null;
    const at = v * g / 100;
    return {n, at, p: libPct(at, n.k)};
  }).filter(x=>x);
  const good = all.filter(x=>!x.n.limit && x.p != null).sort((a,b)=>b.p - a.p);
  const lims = all.filter(x=>x.n.limit && x.p != null).sort((a,b)=>b.p - a.p);
  const row = x => {
    const fv = libFmt(x.at, x.n.u);
    return '<button class="lib-fn" data-libnut="' + x.n.k + '">' + libTile(x.n.k, 'xs') +
      '<span class="lib-fn-t"><b>' + esc(x.n.n) + '</b><span class="lib-bar k-' + x.n.kind + (x.n.limit ? ' lim' : '') + '"><em style="width:' + Math.min(100, Math.max(2, x.p)).toFixed(1) + '%"></em></span></span>' +
      '<span class="lib-fn-v"><b>' + fv.n + '<s>' + fv.u + '</s></b><span>' + libPctText(x.p, x.n.k, x.at, e.cat) + '</span></span></button>';
  };
  let sysHTML = '';
  try{
    const list = (typeof systemStrength === 'function') ? systemStrength(f, 4) : [];
    if(list.length) sysHTML = '<div class="lib-h">Good for</div><div class="lib-good">' + list.map(x=>
      '<button data-libsys="' + esc(x.k) + '" style="--tone:' + libSysTone(x.k) + '"><span class="lib-ico">' + x.ico + '</span><span><b>' + esc(x.band) + '</b> for ' + esc(x.n.toLowerCase()) + '</span></button>').join('') + '</div>';
  }catch(err){}
  let h = '<div class="lib-fhero">' + libPhotoHTML(f.name, 'hero', e.cat) +
    '<div class="lib-fhero-t"><div class="lib-kick">' + esc(e.cat.n) + ' \u00b7 ' + esc(LIB_SRC_N[e.src] || e.src) + '</div>' +
    '<h2>' + esc(libName(f)) + '</h2>' + (mine[e.low] ? '<span class="lib-mine">\u2605 You eat this \u00b7 ' + mine[e.low] + ' time' + (mine[e.low] === 1 ? '' : 's') + ' lately</span>' : '') + '</div></div>';
  h += '<div class="lib-ctl flat">' + libAmountBar() + '</div>';
  h += '<div class="lib-macros">' + macro('kcal', 'kcal', 'var(--text)') + macro('protein', 'protein', 'var(--prot)') +
    macro('carbs', 'carbs', 'var(--carb)') + macro('fat', 'fat', 'var(--fat)') + '</div>';
  if(e.src !== 'COACH' || f.unitName){
    const p = libPortionOf(f);
    h += '<p class="lib-port">A normal portion is about <b>' + libTrim(p) + ' g</b>' + (f.unitName && f.unitGrams ? ' \u00b7 1 ' + esc(f.unitName) + ' is ' + libTrim(f.unitGrams) + ' g' : '') + '</p>';
  }
  h += sysHTML;
  if(good.length) h += '<div class="lib-h">Richest in<span>% of your day in ' + libAmtLabel() + (libAmount().mode === 'portion' ? ' (' + libTrim(g) + ' g)' : '') + '</span></div><div class="lib-fns">' + good.slice(0, 12).map(row).join('') + '</div>' +
    (good.length > 12 ? '<details class="lib-fold"><summary>' + (good.length - 12) + ' more nutrients</summary><div class="lib-fns">' + good.slice(12).map(row).join('') + '</div></details>' : '');
  if(lims.length) h += '<div class="lib-h">Keep an eye on</div><div class="lib-fns">' + lims.map(row).join('') + '</div>';
  h += '<button class="save-btn lib-add" data-libadd><i class="ti ti-plus" aria-hidden="true"></i> Add to today</button>';
  h += '<p class="lib-foot">From ' + esc(e.src === 'COACH' ? 'COACH\u2019s food list (filled from the national tables)' : (NF_TABLES.filter(t=>t.k === e.src)[0] || {}).full || e.src) + '. A blank means not measured, not zero.</p>';
  box.innerHTML = h;
  libWire(box);
  libHydrate(box);
  box.querySelectorAll('[data-libamt]').forEach(b=>{
    b.onclick = ()=>{
      const v = b.dataset.libamt;
      if(v === 'custom'){
        libState.custom = !libState.custom;
        const c = box.querySelector('#lib-custom');
        if(c){ c.hidden = !libState.custom; if(libState.custom){ const i = box.querySelector('#lib-cg'); if(i) i.focus(); } }
        return;
      }
      const [m, gg] = v.split(':');
      libState.custom = false;
      libSetAmount(m === 'portion' ? {mode:'portion'} : {mode:'g', g:Number(gg)});
      libRenderFood();
      if(libState.nut) libRenderNutrientLive();
    };
  });
  box.querySelectorAll('[data-libcu]').forEach(b=>{
    b.onclick = ()=>{ box.querySelectorAll('[data-libcu]').forEach(x=>x.classList.toggle('on', x === b)); };
  });
  const go = ()=>{
    const i = box.querySelector('#lib-cg');
    let v = i ? Number(String(i.value).replace(',', '.')) : 0;
    if(!(v > 0)) return;
    if(box.querySelector('[data-libcu="kg"].on')) v *= 1000;
    libState.custom = false;
    libSetAmount({mode:'g', g: Math.round(Math.min(100000, Math.max(0.1, v)) * 10) / 10});
    libRenderFood();
    if(libState.nut) libRenderNutrientLive();
  };
  const cgo = box.querySelector('[data-libcgo]');
  if(cgo) cgo.onclick = go;
  const ci = box.querySelector('#lib-cg');
  if(ci) ci.onkeydown = ev=>{ if(ev.key === 'Enter'){ ev.preventDefault(); ci.blur(); go(); } };
  const add = box.querySelector('[data-libadd]');
  if(add) add.onclick = ()=>{
    const food = Object.assign({}, f);
    const gg = libGramsFor(f);
    if(gg > 0 && gg <= 5000) food.startAmount = Math.round(gg * 10) / 10;
    try{ openPortion(food); }catch(err){}
  };
}

// ---- wiring --------------------------------------------------------------------
function libInit(){
  try{
    wirePage('lib-backdrop', ()=>closeSheet('lib-backdrop'));
    wirePage('libsys-backdrop', ()=>closeSheet('libsys-backdrop'));
    wirePage('libnut-backdrop', ()=>closeSheet('libnut-backdrop'));
    wirePage('libfood-backdrop', ()=>closeSheet('libfood-backdrop'));
  }catch(e){}
  const inp = document.getElementById('lib-q');
  if(inp){
    let t = null;
    inp.addEventListener('input', ()=>{
      clearTimeout(t);
      t = setTimeout(()=>{ libState.q = inp.value; libRenderBody(); }, 120);
    });
    inp.addEventListener('keydown', e=>{ if(e.key === 'Enter'){ e.preventDefault(); inp.blur(); } });
  }
  const clr = document.getElementById('lib-qx');
  if(clr) clr.onclick = ()=>{ if(inp){ inp.value = ''; libState.q = ''; libRenderBody(); inp.focus(); } };
  const card = document.getElementById('lib-entry');
  if(card){ card.onclick = openLibrary; libEntryPaint(); }
  const sx = document.getElementById('sysd-lib');
  if(sx) sx.onclick = ()=>{
    const name = document.getElementById('sysd-name');
    const s = SYSTEMS.filter(x=>name && x.n === name.textContent)[0];
    if(s) openLibSystem(s.k);
  };
}
function libEntryPaint(){
  const card = document.getElementById('lib-entry');
  if(!card) return;
  const ph = card.querySelector('.lib-en-ph');
  if(ph && !ph.childElementCount){
    ph.innerHTML = ['Salmon', 'Blueberries', 'Almonds', 'Broccoli'].map(n=>libPhotoHTML(n)).join('');
    libHydrate(ph);
  }
}
// ---- on Today (v225) ---------------------------------------------------------
/* Under "Your body today": a "Library" link on the heading, and a spotlight on the
   nutrient you're shortest on so far that day, with the three foods that give the
   most of it in a normal portion. Tap it to open that nutrient in the library.
   A day with nothing measured yet gets a nutrient of the day instead. */
function libSpotPick(){
  const ds = ymd(currentDate), today = todayYMD();
  let entries = []; try{ entries = loadEntries(currentDate); }catch(e){}
  let by = {}; try{ by = systemSpecs(entries); }catch(e){}
  const keys = [];
  SYSTEMS.forEach(sy => sy.all.forEach(k => { if(keys.indexOf(k) < 0) keys.push(k); }));
  let best = null;
  keys.forEach(k => {
    const nut = libNut(k), spec = by[k];
    if(!nut || nut.limit || nut.info || !spec) return;
    let tot = 0, any = false;
    entries.forEach(e => {
      const v = k === 'protein' ? (e.protein != null ? Number(e.protein) : undefined) : microValue(spec, e);
      if(v !== undefined && v !== null && isFinite(v)){ any = true; tot += Number(v); }
    });
    const t = libTarget(k).t;
    if(!any || !(t > 0)) return;
    const pct = tot / t * 100;
    if(!best || pct < best.pct) best = {k, pct, tot, t};
  });
  if(best && best.pct < 100) return Object.assign(best, {mode: ds === today ? 'short' : 'shortThen'});
  // Nothing measured yet (or all covered): one nutrient a day, the same all day.
  const pool = libNuts().filter(n => !n.limit && !n.info && n.kind !== 'macro' && n.sys.length);
  const dayN = Math.floor(parseYMD(ds).getTime() / 864e5);
  return {k: pool[dayN % pool.length].k, mode: best ? 'covered' : 'daily'};
}
function libSpotFoods(k){
  // Richest per portion, from the 60 richest per 100 g; one of each food.
  const rows = libRank(k).slice(0, 60).map(r => ({r, pv: r.v * libPortionOf(r.e.f) / 100}))
    .sort((a, b) => b.pv - a.pv);
  const out = [], seen = {};
  for(const x of rows){
    const n = (libNouns(x.r.e.f.name)[0] || libShort(x.r.e.f)).toLowerCase();
    if(seen[n]) continue; seen[n] = 1; out.push(x);
    if(out.length === 3) break;
  }
  return out;
}
let libSpotKey = '';
function libSpotRender(){
  const card = document.getElementById('lib-spot');
  if(!card) return;
  let pick; try{ pick = libSpotPick(); }catch(e){ return; }
  const key = pick.k + '|' + pick.mode + '|' + Math.round(pick.pct || 0) + '|' + ymd(currentDate);
  if(key === libSpotKey && card.childElementCount) return;
  libSpotKey = key;
  const n = libNut(pick.k);
  const foods = libSpotFoods(pick.k);
  const tf = libFmt(pick.t, n.u), have = libFmt(pick.tot, n.u);
  const head = pick.mode === 'short' ? 'Shortest on today' : pick.mode === 'shortThen' ? 'Shortest on that day'
             : pick.mode === 'covered' ? 'All covered \u00b7 nutrient of the day' : 'Nutrient of the day';
  const line = (pick.mode === 'short' || pick.mode === 'shortThen')
    ? have.n + ' ' + have.u + ' of your ' + tf.n + ' ' + tf.u + ' (' + Math.round(pick.pct) + '%). These give the most in a portion:'
    : esc((n.sys.length ? libSys(n.sys[0]).does[pick.k] : '') || '') ;
  card.className = 'lib-spot k-' + n.kind;
  card.innerHTML =
    '<div class="lib-spot-h">' + libTile(pick.k) + '<span><small>' + head + '</small><b>' + esc(n.n) + '</b></span>' +
      (pick.mode === 'short' || pick.mode === 'shortThen' ? '<i class="lib-spot-ring" style="--p:' + Math.max(3, Math.min(100, pick.pct)).toFixed(0) + '"></i>' : '') + '</div>' +
    '<p>' + line + '</p>' +
    '<div class="lib-spot-f">' + foods.map(x => {
      const v = libFmt(x.pv, n.u);
      return '<button data-libspotfood="' + libPool().indexOf(x.r.e) + '">' + libPhotoHTML(x.r.e.f.name, 'spot', x.r.e.cat) +
        '<span>' + esc(libShort(x.r.e.f) + (/ultraviolet|\bUV\b|vitamin d enhanced/i.test(x.r.e.f.name) ? ' (UV-grown)' : '')) + '</span><s>' + v.n + ' ' + v.u + '</s></button>';
    }).join('') + '</div>' +
    '<button class="lib-spot-go" data-libspotgo>Every food for ' + esc(n.kind === 'vitamin' ? n.n : n.n.toLowerCase()) + '<i class="ti ti-chevron-right" aria-hidden="true"></i></button>';
  libHydrate(card);
  card.querySelectorAll('[data-libspotfood]').forEach(b => b.onclick = ev => {
    ev.stopPropagation(); libSetAmount({mode: 'portion'}); openLibrary();
    setTimeout(() => { openLibNutrient(pick.k); openLibFood(Number(b.dataset.libspotfood)); }, 60);
  });
  card.querySelector('[data-libspotgo]').onclick = ev => { ev.stopPropagation(); libSetAmount({mode: 'portion'}); openLibrary(); setTimeout(() => openLibNutrient(pick.k), 60); };
}
function libHomeInit(){
  const h = document.getElementById('c2-sh-body');
  if(h && !h.querySelector('.c2-sha')){
    const a = document.createElement('button');
    a.className = 'c2-sha lib-sha'; a.id = 'lib-home-link'; a.type = 'button';
    a.innerHTML = '<i class="ti ti-book" aria-hidden="true"></i> Library';
    a.onclick = openLibrary;
    h.appendChild(a);
  }
  const bp = document.getElementById('body-panel');
  if(bp && !document.getElementById('lib-spot')){
    const c = document.createElement('div'); c.id = 'lib-spot'; c.className = 'lib-spot';
    bp.parentNode.insertBefore(c, bp.nextSibling);
    // The food pool is big: build it once the app has settled, then keep up with the day.
    const go = () => { try{ libSpotRender(); }catch(e){} };
    // Only when you scroll near it (it's at the foot of Today), so opening the app stays quick.
    if('IntersectionObserver' in window){
      const io = new IntersectionObserver(xs => { if(xs.some(x => x.isIntersecting)){ io.disconnect(); setTimeout(go, 30); } }, {rootMargin: '500px'});
      io.observe(c);
    } else setTimeout(go, 4000);
    try{ const _rd = renderDay; renderDay = function(){ const r = _rd.apply(this, arguments); if(libPoolCache) go(); return r; }; }catch(e){}
  }
}
if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { libInit(); libHomeInit(); });
else { libInit(); libHomeInit(); }
