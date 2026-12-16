# Chain menus (v155)
Each `<chain>.json` is the chain's own published figures, saved from its website in the browser on the date of the commit.
Rows: `[name, section, kcal, protein, carbs, fat, sugars, saturates, fibre, salt, abv, grams?, per100?]` (per item as served; `grams` + `per100` when the chain gives per-100 g figures).
`python3 merge_chain.py <file> "<Brand>"` adds new items and refreshes items already in `LOCAL_FOODS.json` (rows whose kcal don't match their own macros are dropped).
Sources: Nando's menu page data, McDonald's UK dnaapp, KFC UK nutrition page, Greggs articles API, Starbucks UK products API, Pret product data, Taco Bell UK (Nutritionix, linked from tacobell.co.uk), Caffè Nero UK product pages.
v167 (23 Nov 2026): Subway UK PDF, Five Guys IRE/NIR guide, Krispy Kreme UK book, Wendy's UK PDF, LEON Foodie Fact Sheet, itsu product pages, PizzaExpress nutrition PDF, wagamama UK tenkites guide. Each file's `src` says exactly where.

v211 (16 Dec 2026): Fuel Juice Bars (fueljuicebars.com drink pages, small 450 ml / large 700 ml per their booklet; Green Machine dropped, its own figures don't add up) and Boost Juice UK (boostjuicebars.co.uk drink pages, regular 18 oz / small 12 oz; Watermelon Crush and Wild Berry Juice dropped for the same reason). Joe & The Juice UK publishes calories only, so skipped. Pizza Hut's Nov 2026 delivery sheet was read but its product labels can't be tied to rows reliably across page breaks, so not refreshed yet.
