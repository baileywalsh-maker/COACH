# Chain menus (v155)
Each `<chain>.json` is the chain's own published figures, saved from its website in the browser on the date of the commit.
Rows: `[name, section, kcal, protein, carbs, fat, sugars, saturates, fibre, salt, abv, grams?, per100?]` (per item as served; `grams` + `per100` when the chain gives per-100 g figures).
`python3 merge_chain.py <file> "<Brand>"` adds new items and refreshes items already in `LOCAL_FOODS.json` (rows whose kcal don't match their own macros are dropped).
Sources: Nando's menu page data, McDonald's UK dnaapp, KFC UK nutrition page, Greggs articles API, Starbucks UK products API, Pret product data, Taco Bell UK (Nutritionix, linked from tacobell.co.uk), Caffè Nero UK product pages.
