"""Merge a chain's own published menu figures into LOCAL_FOODS.json + LABEL_DB.json.
Rows: [name, section, kcal, protein, carbs, fat, sugars, saturates, fibre, salt, abv]  (per item as served)
Usage: python3 merge_chain.py <rows.json> "<Brand prefix>" [--dry]
Rules: never invent. A row whose kcal doesn't match its own macros (4/4/9, alcohol allowed) is dropped.
Existing items with the same name get the chain's current figures; new items are added as per-item foods."""
import json, sys, re, os
HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', '..', 'data')
src, brand = sys.argv[1], sys.argv[2]; dry = '--dry' in sys.argv
rows = json.load(open(src))['rows']
foods = json.load(open(os.path.join(DATA, 'LOCAL_FOODS.json'))); label = json.load(open(os.path.join(DATA, 'LABEL_DB.json')))
idx = {r[0]: i for i, r in enumerate(foods)}
STOP = {'the', 'with', 'and', 'of', 'a', 'mcdonalds', 'piece', 'pc', 'regular'}
def key(n):
    n = n.lower().replace("'", '').replace('’', '').replace('®', '').replace('™', '')
    return ' '.join(sorted(w for w in re.findall(r'[a-z0-9]+', n) if w not in STOP))
bkey = {}
for i, r in enumerate(foods):
    if r[0].startswith(brand): bkey.setdefault(key(r[0][len(brand):]), i)
UNIT = [(r'drink|juice|milk|tea|coffee|latte|cappuccino|espresso|americano|cola|coke|fanta|sprite|pepsi|lemonade|water|shake|smoothie|frappe|frappuccino|bru|kombucha|cider|ale|beer|lager|pils|ipa|wine|gin|vodka|rum|whisky|cocktail|mimosa|crush|bloody|soda|tango|7up|squash|cordial|chocolate$', 'drink'),
        (r'burger|whopper|big mac', 'burger'), (r'wrap', 'wrap'), (r'pitta|pita', 'pitta'), (r'sandwich|sub\b|baguette|panini|toastie', 'sandwich'),
        (r'pizza', 'pizza'), (r'roll\b', 'roll'), (r'bowl|salad', 'bowl'), (r'sauce|mayo|perinaise|dip|jam|ketchup|dressing|drizzle|honey|syrup|marmite|gravy', 'pot'),
        (r'cake|brownie|cookie|muffin|doughnut|donut|nata|croissant|pastry|twist|cheesecake|pie\b', 'item')]
def unit_for(name, sec):
    s = (name + ' ' + sec).lower()
    for pat, u in UNIT:
        if re.search(pat, s): return u
    return 'portion'
added = updated = dropped = 0; bad = []; out_names = []
last_wine = None
for r in rows:
    name, sec, kcal, p, c, f, sug, sat, fib, salt, abv = (r + [0]*11)[:11]
    grams = r[11] if len(r) > 11 else None; per100 = r[12] if len(r) > 12 else None
    if kcal is None or p is None or c is None or f is None: bad.append((name, 'missing')); continue
    if re.fullmatch(r'\d+ml|Bottle|Glass|Half Pint|Pint', name.strip()):
        if not last_wine: continue
        name = last_wine[0] + ', ' + name.strip(); abv = abv or last_wine[1]
    elif abv and abv > 0: last_wine = (name, abv)
    else: last_wine = None
    name = re.sub(r'#\d+$', '', name); name = re.sub(r'<[^>]+>', '', name.split('\n')[0]); name = re.sub(r'\s*\((New|New & Improved Recipe|New Recipe)\)', '', name).replace('®', '').replace('™', '').strip()
    if 'large' in sec.lower() and 'large' not in name.lower(): name += ' (Large)'
    if 'kids' in sec.lower() or 'nandino' in sec.lower():
        full = brand + ' ' + name
        if full in idx and 'Nandino' not in name and not name.endswith('(Kids)'): name += ' (Kids)'
    macro = 4*p + 4*c + 9*f
    if kcal > 25 or macro > 25:
        ok = abs(kcal - macro) <= max(20, 0.15*kcal) or (abv and abv > 0 and kcal >= macro - 20)
        if not ok: bad.append((name, kcal, round(macro))); dropped += 1; continue
    if sug is not None and c is not None and sug > c + 1 and c > 0: bad.append((name, 'sugar>carbs')); dropped += 1; continue
    full = name if name.startswith(brand) else brand + ' ' + name
    if full not in idx and key(name) in bkey: full = foods[bkey[key(name)]][0]   # same item, other spelling
    if grams and per100 and per100[0]:
        k1, p1, c1, f1, s1, sa1, fi1, sl1 = per100
        row = [full, k1, p1, c1, f1, unit_for(name, sec), grams]
        lab = [s1, sa1, fi1, round(sl1*400) if sl1 is not None else None]
        if full in idx:
            old = foods[idx[full]]
            if old[1:5] != row[1:5]: updated += 1
            foods[idx[full]] = [full, k1, p1, c1, f1, old[5] if len(old) > 5 else row[5], grams]
        else:
            foods.append(row); idx[full] = len(foods) - 1; bkey.setdefault(key(name), idx[full]); added += 1
        label[full] = lab; out_names.append(full); continue
    row = [full, kcal, p, c, f, unit_for(name, sec), 100, 1]
    lab = [sug, sat, fib, round(salt*400) if salt is not None else None]
    if full in idx:
        old = foods[idx[full]]
        if len(old) == 8 and old[7] == 1:
            if old[1:5] != row[1:5]: updated += 1
            foods[idx[full]] = [full, kcal, p, c, f, old[5], 100, 1]
        else:
            continue   # a per-100 g entry from another source: leave it alone
    else:
        foods.append(row); idx[full] = len(foods) - 1; added += 1
    label[full] = lab; out_names.append(full)
print(f'{brand}: {added} added, {updated} updated, {dropped} dropped')
for b in bad: print('  drop:', b)
if not dry:
    json.dump(foods, open(os.path.join(DATA, 'LOCAL_FOODS.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(label, open(os.path.join(DATA, 'LABEL_DB.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
