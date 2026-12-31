/* ============================ Too little, too much (v256) ============================
   For every nutrient in every body system: what running short does to THAT part of you,
   and what too much does. [too little, too much]. Written per system, never one line reused
   for all, because sugar in the gut and sugar in the heart are different stories.
   Sources: NHS vitamins and minerals; EFSA reference values and safe upper levels;
   NIH Office of Dietary Supplements professional sheets; SACN reports (sugars, fibre, saturated
   fat, salt); WHO guidance (sugars, sodium, trans fat). Where the evidence is thin the line says so.
   A test fails if a nutrient is added to a system without its pair here.
==================================================================================== */
const SYS_EFFECT = {
 bones: {
  calcium: ['Your blood calcium has to stay level, so your body takes it out of your skeleton. Over years that leaves bone thinner and easier to break.', 'More doesn’t build more bone. Long-term intakes above 2,500 mg, nearly always from tablets, are linked to kidney stones and constipation.'],
  phosphorus: ['Bone mineral is half phosphate, so a real shortage softens bone. It’s rare: most protein foods are full of it.', 'A lot of phosphate with little calcium raises the hormone that pulls calcium out of bone. Cola and processed meat are the usual way to get there.'],
  magnesium: ['Bone crystals form badly, and vitamin D and the hormone that manages calcium stop working properly. Low intakes go with lower bone density.', 'From food, no known harm to bone. Your kidneys pass the extra.'],
  manganese: ['The enzymes that build cartilage and the bone framework need it. True shortage is very rare.', 'Food won’t get you to a harmful level. Very high intakes harm nerves long before bone.'],
  zinc: ['Bone-building cells slow down, and healing after a break is slower.', 'Above about 40 mg a day, usually tablets, it blocks copper, which bone needs to cross-link its collagen.'],
  protein: ['About half of bone’s volume is protein. Too little gives the minerals less to hold on to, and less muscle pulling on the bone to keep it strong.', 'The old worry that protein strips calcium from bone hasn’t held up. With enough calcium, higher protein goes with stronger bone.'],
  'vitamin-d': ['You absorb far less of the calcium you eat, so bone goes soft and aches. In children it causes rickets. It’s common in a UK winter.', 'Only possible with supplements. Far too much pushes blood calcium up by pulling it out of bone. Stay under 100 µg a day.'],
  'vitamin-k': ['The protein that locks calcium into bone isn’t switched on. Low intakes go with more hip fractures.', 'No harm known from food. If you take warfarin, keep your intake steady from week to week.']
 },
 muscle: {
  protein: ['Repair falls behind training. You recover slower and, when dieting, lose muscle along with the fat.', 'Past about 2.2 g per kg of body weight the extra adds little muscle. It’s safe for healthy kidneys, but it can crowd out the carbs you train on.'],
  leucine: ['Without enough in a meal, the signal to start building muscle stays weak, even if the total protein looks fine.', 'Above what a good protein meal gives (about 3 g), it does nothing more.'],
  lysine: ['Muscle can only be built as fast as its scarcest amino acid allows. Lysine is the one that’s short in bread and rice.', 'Not a worry from food.'],
  methionine: ['New muscle protein can’t be started without it. It’s the scarce one in beans and lentils, which grains make up for.', 'Not a worry from food.'],
  calcium: ['Cramps and twitches come with very low blood calcium. That’s rare, because your bones are drained first to protect your muscles.', 'Doesn’t make contractions stronger. High-dose tablets can get in the way of iron and zinc from the same meal.'],
  magnesium: ['Muscle has trouble letting go after it contracts: cramps, twitching, weakness and quicker tiring.', 'Not from food. Large supplement doses cause diarrhoea, and the fluid you lose hurts your training.'],
  potassium: ['Muscles fire weakly. Early signs are heaviness, weakness and cramp, more so after heavy sweating.', 'Healthy kidneys clear what food gives you. It’s only a risk with kidney disease or high-dose tablets.'],
  'vitamin-d': ['Weakness and aching, mostly in the thighs and hips, and slower recovery.', 'No extra strength past enough. Very high supplement doses raise blood calcium, which itself weakens muscle.']
 },
 blood: {
  iron: ['You make fewer, smaller red cells that carry less oxygen. You feel it as tiredness, breathlessness on stairs and a drop in endurance.', 'Your body has no way to get rid of extra iron, so it’s stored in the liver and heart. From food it’s only a concern with a condition called haemochromatosis.'],
  copper: ['Iron gets stuck in storage and can’t reach new red cells, so you can be anaemic with plenty of iron on board.', 'Past 5 mg a day over time, the liver struggles to clear it. Food rarely gets there, other than a lot of liver.'],
  'vitamin-b12': ['Red cells grow large and too few, and tiredness builds slowly. Your stores hide it for years, which matters most on a vegan diet.', 'No harmful level is known. You simply absorb less of it.'],
  'vitamin-b9': ['New red cells can’t divide, so they come out large and poor at their job.', 'Not from food. Folic acid tablets above 1,000 µg can hide a B12 shortage while it goes on harming nerves.'],
  'vitamin-b2': ['Iron is harder to release from storage, so your blood count can drop even when you eat enough iron.', 'Not harmful. The extra leaves in your urine and turns it bright yellow.'],
  'vitamin-b6': ['Your body can’t build the part of haemoglobin that holds iron, so red cells come out small and pale.', 'Doesn’t help your blood. Long-term high-dose tablets damage nerves, so stay under 12 mg a day.'],
  'vitamin-c': ['You take in much less iron from plants, and blood vessel walls weaken: easy bruising and bleeding gums.', 'Harmless to blood for most people. If you have haemochromatosis, high doses push iron absorption up.'],
  'vitamin-k': ['Blood takes longer to clot, so you bruise and bleed more easily.', 'Food doesn’t make blood clot too much. It does work against warfarin, so keep it steady if you take that.']
 },
 brain: {
  iron: ['Less oxygen and less dopamine: poor focus, low mood, feeling flat, sometimes restless legs at night.', 'Extra doesn’t sharpen you up. High-dose tablets mostly upset your stomach.'],
  magnesium: ['Nerves fire too easily. That can feel like being on edge, poor sleep or twitching eyelids.', 'Not from food. Very large doses are sedating, and only dangerous with weak kidneys.'],
  potassium: ['Nerves can’t reset between signals: weakness, tingling and foggy tiredness.', 'Healthy kidneys keep it in range. Only a risk with kidney disease or tablets.'],
  zinc: ['Attention and memory suffer, and taste and smell can fade.', 'Months above 40 mg a day can cause a copper shortage, which damages nerves: numb feet, unsteady walking.'],
  copper: ['The coating around nerves breaks down, giving numbness and poor balance. Rare, and usually caused by too much zinc.', 'Not a worry at food levels, unless you have Wilson’s disease.'],
  omega3: ['Brain cell walls are made with it. Low intakes go with poorer mood and memory, though the size of the effect is debated.', 'No harm to the brain from food.'],
  iodine: ['Thyroid hormone falls, and thinking slows with it. It matters most in pregnancy, when it shapes the baby’s brain.', 'It acts through the thyroid: too much can swing it either way, leaving you jittery or sluggish.'],
  choline: ['Less raw material for the messenger used in memory and attention. Most people eat less than the target.', 'Far above food levels (3,500 mg) it causes sweating, a fishy smell and low blood pressure.'],
  'vitamin-b1': ['The brain runs on glucose and can’t burn it without B1: irritability, poor memory and, in severe cases, lasting damage. Heavy drinking is the usual cause.', 'No harmful level is known from food or tablets.'],
  'vitamin-b2': ['Nerve cells make energy less well. Low levels are linked to migraine.', 'Not harmful. The extra leaves in your urine.'],
  'vitamin-pp': ['Low mood, poor memory and headaches. Severe shortage causes confusion, but it’s very rare here.', 'Not from food. High-dose tablets cause hot, itchy flushing, dizziness and headaches.'],
  'vitamin-b5': ['Tiredness, irritability and burning feet. Nearly unheard of, because it’s in almost everything.', 'No harmful level is known.'],
  'vitamin-b6': ['Less serotonin and GABA can be made: low mood, irritability and poor sleep.', 'The one B vitamin that harms nerves in excess. Months of high-dose tablets cause tingling, numb hands and feet. Stay under 12 mg.'],
  'vitamin-b7': ['Low mood, tiredness and tingling. Very rare, unless you eat raw egg white often.', 'No harm known, but high-dose tablets give false blood test results. Tell your doctor if you take them.'],
  'vitamin-b9': ['Linked to low mood and poor focus. In early pregnancy it’s critical for the baby’s spine and brain.', 'Not from food. High-dose folic acid can hide a B12 shortage while nerves are being damaged.'],
  'vitamin-b12': ['The coating around nerves wears away: pins and needles, poor balance, memory trouble. Left too long, some of it is permanent.', 'No harmful level is known.'],
  'vitamin-c': ['The brain uses it to make noradrenaline. Tiredness and low mood come before any other sign.', 'No extra benefit. Past 2,000 mg it’s your stomach that complains.']
 },
 immune: {
  zinc: ['White cells can’t multiply quickly, so infections come more often and last longer, and cuts heal slowly.', 'It turns on you. Months above 40 mg a day use up your copper and weaken the same white cells you were trying to help.'],
  selenium: ['White cells are less able to protect themselves while they attack, and viruses can hit harder.', 'No added defence above enough. Past 255 µg a day it becomes toxic: brittle nails, hair loss, garlic breath. A few Brazil nuts a day can do it.'],
  copper: ['The number of white cells called neutrophils drops, so bacteria are harder to fight off.', 'No immune benefit past enough, and the liver has to deal with the extra.'],
  iron: ['Fewer immune cells, and weaker ones.', 'Bacteria feed on iron too. That’s why your body locks it away when you’re ill, and why high-dose iron during an infection isn’t a good idea.'],
  'vitamin-a': ['The linings of your nose, lungs and gut dry out and crack, which lets germs in.', 'The animal form builds up in the liver. Regularly over 3,000 µg, mostly from liver or tablets, does harm and no extra good. Carrots can’t do this.'],
  'vitamin-c': ['White cells carry less of it and work less well, so colds tend to last longer.', 'Large doses don’t stop you catching colds. Past 2,000 mg a day expect an upset stomach and a higher chance of kidney stones.'],
  'vitamin-d': ['More chest infections. The benefit of topping up is clearest in people who start out low.', 'More isn’t stronger. Above 100 µg a day from supplements, blood calcium climbs.'],
  'vitamin-b6': ['Fewer white cells and antibodies are made.', 'No extra defence, and long-term high-dose tablets damage nerves.'],
  'vitamin-b9': ['Immune cells divide fast and need it to copy their DNA. Short supply means a slower response.', 'Not a worry from food.'],
  'vitamin-b12': ['Fewer new white cells, including the ones that hunt viruses.', 'No harmful level is known.']
 },
 heart: {
  potassium: ['Salt hits your blood pressure harder, because potassium is what helps you clear it. A severe drop upsets heart rhythm.', 'From food, healthy kidneys handle it. With kidney disease, or with some blood pressure tablets, high levels can disturb the heartbeat.'],
  omega3: ['Triglycerides, a type of blood fat, tend to run higher, and you lose some protection against heart disease.', 'From food, no problem. High-dose capsules slightly raise the chance of an irregular heartbeat.'],
  epadha: ['Higher blood fats, and more heart disease deaths in people who never eat fish.', 'Fish is fine. Several grams a day from capsules is linked to an irregular heartbeat, so that’s one to ask a doctor about.'],
  omega6: ['Cholesterol tends to run higher when this is replaced by saturated fat.', 'Not harmful in itself: the idea that it causes inflammation hasn’t held up in people. It’s often eaten as fried food, which is the real problem.'],
  monofat: ['Not a problem alone. It matters because of what replaces it: if that’s saturated fat, LDL cholesterol rises.', 'Good for your heart, but still 9 kcal a gram, so a heavy hand with oil adds up.'],
  polyfat: ['LDL cholesterol tends to be higher. Swapping some saturated fat for this is one of the best-proven food changes for the heart.', 'No known harm to the heart. It’s the calories to watch.'],
  fiber: ['Less cholesterol is carried out of your body, so more stays in your blood. Low intakes go with more heart disease and strokes.', 'Nothing bad for the heart. Your gut sets the limit, not your arteries.'],
  sodium: ['Hard to manage on normal food. After hours of heavy sweating, too little leaves you dizzy and crampy.', 'You hold on to water, so there’s more fluid pushing on artery walls. Blood pressure goes up, and over years that means more strokes and heart attacks.'],
  satfat: ['No minimum. Your body makes all it needs.', 'Your liver clears less LDL cholesterol from the blood. More of it ends up in artery walls, which narrows them over the years.'],
  transfat: ['Zero is ideal. Nothing in you needs it.', 'It raises LDL, the harmful cholesterol, and lowers HDL, the helpful one. Gram for gram it’s the worst fat for your heart.'],
  cholesterol: ['No minimum. Your liver makes what you need.', 'For most people it moves blood cholesterol only a little. Some respond more strongly, and it often comes along with saturated fat.'],
  'vitamin-b1': ['The heart never rests and needs B1 for its energy. Severe shortage can cause heart failure, though it’s rare here outside heavy drinking.', 'No harmful level is known.']
 },
 gut: {
  fiber: ['Slow, hard stools, and hungry gut bacteria. They make less butyrate, the fuel your gut lining lives on. Low intakes go with more bowel cancer.', 'Too much too fast gives you gas, bloating and cramps. Build up by about 5 g a week and drink more with it.'],
  freesugar: ['No minimum. Your gut has no need for it.', 'A big load pulls water into the gut, and what isn’t absorbed gets fermented: gas, bloating, loose stools. It also pushes out the fibre your good bacteria live on. Early research suggests it thins their variety.'],
  sugar: ['No minimum. Starchy foods and fruit cover it.', 'It depends on the source. Whole fruit brings fibre and is absorbed slowly. Juice, sweets and large amounts of fructose can outrun what your gut absorbs, which means bloating and loose stools.'],
  'vitamin-pp': ['The gut lining renews itself every few days and needs it. Severe shortage causes a sore mouth and diarrhoea.', 'Not from food. High-dose tablets can cause sickness and stomach pain.']
 },
 energy: {
  iron: ['Muscles get less oxygen, so the same session feels harder and you tire sooner. This can start before you’re anaemic.', 'Doesn’t give you extra energy if you’re not short. Tablets you don’t need mostly upset your stomach.'],
  magnesium: ['Your cells’ energy molecule only works when it’s paired with magnesium. Running low makes exercise cost more effort.', 'No extra energy above enough. Large supplement doses mean diarrhoea.'],
  copper: ['The last step that turns oxygen into energy slows, which shows as tiredness and weakness.', 'Doesn’t speed anything up. The extra is just more work for the liver.'],
  manganese: ['Carbs and fats are processed less well. Almost never seen in people who eat normally.', 'No extra energy. Food won’t take you to a harmful level.'],
  phosphorus: ['Energy is stored in phosphate bonds, so a true shortage means deep weakness. It’s rare outside illness.', 'No extra energy from more.'],
  iodine: ['Thyroid hormone drops and everything slows: tiredness, feeling cold, weight creeping up.', 'It can overexcite the thyroid or shut it down, so your energy swings instead of rising.'],
  chromium: ['Insulin may work less well, though the evidence is thin enough that Europe doesn’t set a target.', 'Not a worry from food. Supplements haven’t been shown to help with energy or fat loss.'],
  'vitamin-b1': ['Carbs can’t be turned into energy properly. The more carbs you eat, the more you need, so tiredness comes first.', 'No extra energy above enough, and no known harm.'],
  'vitamin-b2': ['The energy chain in your cells loses one of its carriers, so you tire more easily.', 'Not harmful. You pass it out.'],
  'vitamin-pp': ['Hundreds of energy reactions depend on it. Weakness and tiredness are the early signs.', 'High-dose tablets can work against you: they hold back fat burning during exercise and can raise blood sugar.'],
  'vitamin-b5': ['It’s part of the molecule that carries carbs and fat into the energy cycle. Shortage is extremely rare.', 'No known harm, and no boost.'],
  'vitamin-b6': ['It’s harder to release stored glycogen from muscle and to use protein for fuel.', 'No extra energy. Long-term high-dose tablets harm nerves.'],
  'vitamin-b7': ['Making glucose between meals gets harder. Shortage is very rare.', 'No known harm, and no boost.'],
  'vitamin-b12': ['Fewer healthy red cells and a jammed step in burning fat, so you feel worn out.', 'Extra doesn’t give you energy unless you were short to begin with.'],
  'vitamin-c': ['It’s needed to make carnitine, which carries fat in to be burned. Tiredness is the first sign, weeks before anything else.', 'No extra energy. Very large daily doses may even blunt some of the gains from endurance training.']
 },
 thyroid: {
  iodine: ['Your thyroid can’t make its hormone, so it swells trying (a goitre) and your metabolism slows: cold, tired, gaining weight.', 'A sudden excess can switch the thyroid off or push it too fast. Kelp and seaweed tablets are the usual culprit. Europe’s safe limit is 600 µg a day.'],
  selenium: ['Thyroid hormone stays in its inactive form, and the gland loses its protection from the by-products of making it.', 'No faster metabolism. Past 255 µg a day you risk selenium poisoning: hair loss and brittle nails.'],
  zinc: ['Testosterone falls when you’re truly short, and thyroid hormone works less well.', 'Going above enough doesn’t raise testosterone. Months over 40 mg cause a copper shortage.'],
  'vitamin-d': ['Low levels go with lower testosterone and poorer blood sugar control, though low vitamin D may be a sign of these as much as the cause.', 'Topping up past enough doesn’t lift hormones. Too much raises blood calcium.'],
  chromium: ['It may make insulin’s job harder. The evidence is weak, and shortage hasn’t been seen in people who eat normally.', 'Not a worry from food.']
 },
 skin: {
  zinc: ['Slow-healing cuts, rashes round the mouth and hands, thinning hair.', 'It causes a copper shortage, which can thin and lighten your hair: the opposite of what people take it for.'],
  selenium: ['Pale nail beds and thinner hair. Uncommon here, but UK soils are low in it.', 'Hair and nails show it first: brittle, ridged nails and hair falling out. The limit is 255 µg a day, about three to four Brazil nuts.'],
  copper: ['Skin and hair lose colour, and hair can turn wiry, because pigment and strong collagen both need it.', 'No better skin past enough.'],
  protein: ['Hair and nails are almost pure protein, and your body feeds muscles and organs first. Shedding shows up two to three months later.', 'No thicker hair from more. Whey may bring on spots in some people.'],
  'vitamin-a': ['Dry, rough, bumpy skin and dry eyes.', 'The animal form in excess dries and cracks skin and lips and makes hair fall out. Too many carrots only tint you orange, which is harmless.'],
  'vitamin-c': ['Collagen can’t be made properly: slow healing, easy bruising, bleeding gums, small corkscrew hairs.', 'Doesn’t make more collagen than you need.'],
  'vitamin-b2': ['Cracked corners of the mouth, sore lips, and flaky, greasy skin by the nose.', 'Not harmful.'],
  'vitamin-pp': ['Severe shortage gives a rough, dark rash where the sun hits. Very rare here.', 'High-dose tablets make skin flush red, hot and itchy. Food can’t.'],
  'vitamin-b7': ['Thinning hair and a scaly red rash. Very rare.', 'Hair supplements are full of it, but it only helps people who are short. High doses also upset blood tests.'],
  iodine: ['An underactive thyroid makes skin dry and hair coarse and thin.', 'Large amounts can trigger spots in some people.'],
  'vitamin-e': ['Skin’s oils have less protection from sun and pollution. True shortage is rare.', 'Not from food. High-dose tablets can thin the blood, so you bruise more easily.']
 },
 cells: {
  selenium: ['One of your main antioxidant enzymes is built around it. Short supply leaves cell walls open to damage.', 'It flips: in excess it causes the very damage it normally prevents.'],
  zinc: ['DNA repair slows and cell walls are less stable.', 'High doses push copper down, and that weakens an enzyme that needs both.'],
  copper: ['The enzyme that disarms the most common reactive by-product needs copper, so more of it gets through.', 'Loose copper creates reactive by-products of its own. Your liver normally stops that at food levels.'],
  manganese: ['It protects the parts of your cells that make energy. Shortage is very rare.', 'Food won’t get you there. Very high exposure, mostly at work, builds up in the brain.'],
  'vitamin-c': ['Less protection in the watery parts of your cells, and vitamin E can’t be recharged after use.', 'High-dose tablets around training may dampen the signals that make you fitter. Food doesn’t.'],
  'vitamin-e': ['Fats in cell walls go off more easily, and red blood cells break sooner. Rare, unless you have trouble absorbing fat.', 'More tablets don’t mean more protection: large trials found no benefit, and high doses raise the risk of bleeding.'],
  'vitamin-b2': ['The system that recycles your main antioxidant, glutathione, runs slower.', 'Not harmful.']
 },
 liver: {
  choline: ['The liver can’t ship fat out, so it builds up inside. This is one of the few shortages that directly causes a fatty liver.', 'Not at food levels. Gut bacteria turn the extra into TMAO, which is linked to heart disease, though whether it’s a cause is still debated.'],
  molybdenum: ['Sulphur from protein can’t be cleared. Practically never seen on a normal diet.', 'Not from food. Very high intakes can raise uric acid, which is what causes gout.'],
  'vitamin-b9': ['Homocysteine, a by-product of using protein, builds up in the blood. High levels go with heart disease.', 'Not from food. Large folic acid doses can overload what the liver converts, with no proven benefit.'],
  'vitamin-b12': ['Homocysteine builds up, and folate gets stuck in a form you can’t use.', 'No harmful level is known. The liver stores years’ worth.'],
  'vitamin-b6': ['Amino acids from your protein are handled less well, and homocysteine rises. The more protein you eat, the more you need.', 'No extra help for the liver, and long-term high-dose tablets damage nerves.'],
  'vitamin-b2': ['Iron is released and used less well, and B6 and folate can’t be switched on.', 'Not harmful. You pass it out.'],
  chromium: ['Blood sugar may be handled a little less well. The evidence is weak.', 'Not a worry from food. There are a few reports of liver harm from high-dose supplements.']
 }
};

/* The section itself, on every nutrient's page: which part of you, where you sit between too little
   and too much (your last 14 days, and today), then what each side does there. Tap another part of
   the body to see the same nutrient from its side. */
const EFF_DAYS = 14;
function effSystems(k){ return SYSTEMS.filter(s => s.does && s.does[k] && SYS_EFFECT[s.k] && SYS_EFFECT[s.k][k]); }
// Where you are. `avg` is the last 14 finished days (4 or more), or the days being reviewed.
function effWhere(spec, o){
  const T = Number(spec.target != null ? spec.target : (spec.rda && spec.rda.m)) || 0, ul = Number(spec.ul) || 0;
  let avg = null, n = 0;
  if(o.days > 1){ avg = o.any ? o.total : null; n = o.days; }
  else { try{ const t = ymd(currentDate), h = nutrientHistory(spec, EFF_DAYS + 1).filter(x => x.date !== t && x.date !== todayYMD()); if(h.length >= 4){ avg = h.reduce((a, x) => a + x.y, 0) / h.length; n = h.length; } }catch(e){} }
  const day = o.days > 1 || !o.any ? null : o.total, main = avg != null ? avg : day, W = o.days > 1 ? 'over these ' + n + ' days' : avg != null ? 'over your last ' + n + ' days' : 'today';
  const z = {T, ul, avg, day, n, on: null, tone: 'none', say: 'Nothing you’ve logged has a figure for this yet, so COACH can’t place you.'};
  if(!(T > 0) || main == null) return z;
  const p = main / T;
  if(spec.limit){
    if(p > 1){ z.on = 'high'; z.tone = 'bad'; z.say = 'Over the limit ' + W + '. This is the side to work on.'; }
    else if(day != null && day > T){ z.on = 'high'; z.tone = 'low'; z.say = 'Over the limit today. Your usual is within it, and that counts for more.'; }
    else { z.tone = 'ok'; z.say = 'Within the limit ' + W + '. Nothing to change.'; }
  }
  else if(ul && main > ul){ z.on = 'high'; z.tone = 'bad'; z.say = 'Above the safe upper level ' + W + '. Worth easing off.'; }
  else if(p < .55){ z.on = 'low'; z.tone = 'bad'; z.say = 'Well short ' + W + ': ' + Math.round(p * 100) + '% of your target.'; }
  else if(p < .85){ z.on = 'low'; z.tone = 'low'; z.say = 'A bit short ' + W + ': ' + Math.round(p * 100) + '% of your target.'; }
  else { z.tone = 'ok'; z.say = 'You get enough ' + W + '. Neither side applies to you.'; }
  if(avg == null && z.on === 'low') z.say = z.say.replace('today', 'so far today');
  return z;
}
// A value's place on the scale, 0 to 100. The target always sits at the same spot, so the scale reads the same for every nutrient.
function effAt(spec, z, v){
  if(spec.limit) return v <= z.T ? v / z.T * 58 : Math.min(97, 58 + (v / z.T - 1) * 26);
  if(v <= z.T) return Math.max(2, v / z.T * 40);
  return z.ul ? (v <= z.ul ? 40 + (v - z.T) / Math.max(1e-9, z.ul - z.T) * 40 : Math.min(97, 80 + (v / z.ul - 1) * 20)) : Math.min(97, 40 + (v / z.T - 1) * 25);
}
const EFF_I = {
  low: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
  high: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>'
};
function effHTML(spec, o){
  const S = effSystems(spec.k); if(!S.length) return '';
  const sys = S.filter(s => s.k === o.sys)[0] || S[0], E = SYS_EFFECT[sys.k][spec.k], z = effWhere(spec, o), unit = spec.u === 'ug' ? 'µg' : spec.u;
  const num = v => bdFmt(spec, v) + ' ' + unit, usual = z.avg != null, main = usual ? z.avg : z.day;
  let scale = '';
  if(z.T > 0){
    const zones = spec.limit ? [['ok', 58, 'Within the limit'], ['hi', 42, 'Too much']] : z.ul ? [['lo', 40, 'Too little'], ['ok', 40, 'Enough'], ['hi', 20, 'Too much']] : [['lo', 40, 'Too little'], ['ok', 60, 'Enough']];
    const at = main == null ? null : effAt(spec, z, main), d = usual && z.day != null ? effAt(spec, z, z.day) : null;
    scale = '<div class="eff-sc t-' + z.tone + '"><div class="eff-tr">' + zones.map(q => '<i class="' + q[0] + '" style="flex:' + q[1] + '"></i>').join('') +
      (d != null ? '<s style="left:' + d.toFixed(1) + '%"></s>' : '') + (at != null ? '<b style="left:' + at.toFixed(1) + '%"></b>' : '') + '</div>' +
      '<div class="eff-zn">' + zones.map(q => '<span style="flex:' + q[1] + '">' + q[2] + '</span>').join('') + '</div>' +
      (main != null ? '<div class="eff-key"><span><b></b>' + (o.days > 1 ? 'Daily average ' : usual ? 'Your usual ' : 'Today ') + '<em>' + num(main) + '</em></span>' + (d != null ? '<span><s></s>' + (ymd(currentDate) === todayYMD() ? 'Today' : 'That day') + ' <em>' + num(z.day) + '</em></span>' : '') + (z.ul && !spec.limit ? '<span>Upper level <em>' + num(z.ul) + '</em></span>' : '') + '</div>' : '') + '</div>';
  }
  const side = w => '<div class="eff-s ' + w + (z.on === w ? ' on t-' + z.tone : '') + '"><i>' + EFF_I[w] + '</i><div><b>' + (w === 'low' ? 'Too little' : 'Too much') + (z.on === w ? '<u>You</u>' : '') + '</b><p>' + esc(E[w === 'low' ? 0 : 1]) + '</p></div></div>';
  const order = z.on === 'high' || (spec.limit && !z.on) ? ['high', 'low'] : ['low', 'high'];
  return '<section class="eff" data-effk="' + esc(spec.k) + '" style="--sy:' + libSysTone(sys.k) + '">' +
    '<div class="eff-h"><span class="eff-art">' + libArt(sys.k, 100) + '</span><div><h4>' + esc(spec.n) + ' and your ' + esc(effName(sys)) + '</h4><p>' + esc(sys.does[spec.k]) + '</p></div></div>' +
    (S.length > 1 ? '<div class="eff-ch" role="tablist">' + S.map(s => '<button role="tab" data-effsys="' + s.k + '"' + (s === sys ? ' class="on" aria-selected="true"' : '') + '>' + esc(effShort(s)) + '</button>').join('') + '</div>' : '') +
    scale + '<p class="eff-say t-' + z.tone + '">' + esc(z.say) + '</p>' + order.map(side).join('') +
    (o.sys === sys.k && !o.moved ? '' : '<button class="eff-go" data-nisys="' + esc(sys.k) + '">Open ' + esc(sys.n) + '<span>›</span></button>') + '</section>';
}
const EFF_NAME = {bones: ['bones and teeth', 'Bones'], muscle: ['muscles', 'Muscle'], blood: ['blood', 'Blood'], brain: ['brain and nerves', 'Brain'], immune: ['immune system', 'Immune'], heart: ['heart and circulation', 'Heart'],
  gut: ['gut and digestion', 'Gut'], energy: ['energy', 'Energy'], thyroid: ['thyroid and hormones', 'Hormones'], skin: ['skin, hair and nails', 'Skin'], cells: ['cells', 'Cells'], liver: ['liver', 'Liver']};
function effName(s){ return (EFF_NAME[s.k] || [s.n.toLowerCase()])[0]; }
function effShort(s){ return (EFF_NAME[s.k] || [0, s.n])[1]; }
// Switching body part swaps only this section, so the page never jumps.
function effWire(root){
  const el = root && root.querySelector('.eff'); if(!el) return;
  const on = el.querySelector('.eff-ch .on'); if(on) on.parentNode.scrollLeft = Math.max(0, on.offsetLeft - 60);
  el.querySelectorAll('[data-effsys]').forEach(b => b.onclick = () => {
    if(!bdState || b.classList.contains('on')) return; try{ tick(); }catch(e){}
    const o = bdState.opts, days = o.days || (o.weekly ? 7 : 1), c = contributorsFor(bdState.entries, bdState.spec), keep = el.querySelector('.eff-ch').scrollLeft;
    el.outerHTML = effHTML(bdState.spec, {sys: b.dataset.effsys, moved: true, total: c.total / days, days: days, any: !!c.rows.length});
    const n = root.querySelector('.eff'); n.classList.add('sw'); effWire(root); n.querySelector('.eff-ch').scrollLeft = keep;
    n.querySelectorAll('[data-nisys]').forEach(q => q.onclick = () => { closeSheet('breakdown-backdrop'); setTimeout(() => { try{ openSystem(q.dataset.nisys, loadEntries(currentDate)); }catch(e){} }, HANDOFF); });
  });
}
