# Recruited: The College Recruiting Game

A browser game where you go from a high school junior to a college signee. Every NCAA Division I and Division II school (645 in all) can recruit you, but only for sports it actually sponsors.

## Play

Open `index.html` in a browser. There's no build step and no server needed.
Careers are saved in your browser (localStorage).

## How a career works

1. **Build your player.** Name, your look (skin tone, hairstyle, hair and eye color), high school (pick from the 25 biggest cities in your state), where your parents are from, intended major, and stats from one shared point pool for athletic and academic attributes.
2. **Choose a route.** Play up to 3 sports (one is your main sport), or go academic-only and get in on grades.
3. **Sim month by month** from August of junior year.
   - Each month you pick actions: train, study, SAT prep, take the SAT, camps, showcases, highlight film, unofficial and official visits.
   - Then you sim the month. Your seasons play out with game logs and stat lines, your grades update, and coaches react.
4. **Top 25 board.** Track the schools that matter to you. Interest depends on your sport rating, stats, location, family ties, legacy and grades.
5. **Offers.** Real offers only come from schools that sponsor your sport for your gender, so Xavier never offers you a football scholarship. You can commit and decommit.
   - How many offers you get depends on your star rating. A 2★ gets around 10, a 5★ around 40.
   - Head-count sports (FBS football, D1 basketball, and D1 women's volleyball, gymnastics and tennis) give full rides. Everything else is an equivalency sport, where aid is split into partial scholarships. D2 offers are usually smaller partials.
   - Coaches offer where they have a need at your position. Some offers explode: commit by the deadline or the spot goes to someone else.
   - Keep improving and a partial offer can grow. Slip and a school may re-evaluate and pull it.
   - You need a 2.3 GPA for D1 and 2.2 for D2 by signing time.
6. **Counselor.** Build a college list with your counselor (reaches, targets and safeties) and apply Early Decision, Early Action or Regular Decision. Admissions use real admit rates and test scores.
7. **Signing Day.** The early signing period (November, or December for football) or National Signing Day (February) is staged as a live TV broadcast. The signing period stays open through April, so you can also sign later from the Offers tab:
   - a cap fake-out;
   - the right cap on your head;
   - the letter signed in a close-up;
   - a final "OFFICIAL" graphic.

   You, and your parents beside you, are drawn from the look you picked.
8. **Decision Day.** Compare everywhere you can go on what you'd pay (sticker price minus athletic and merit aid), pick your school and major, and see where your career ended up. A scholarship offer you never signed is still on the table here.

## Files

```
index.html                  all screens
css/style.css               shared styles, menu, builder, directory
css/game.css                career screens (status bar, tabs, month sim, board, offers, counselor)
css/ceremony.css            signing day picker, decision day, final screen
css/signing-day.css         the signing day broadcast
js/data/schools.js          generated: every D1 school with sports, academics and costs
js/data/schools-d2.js       generated: every D2 school, same fields
js/data/cities.js           generated: 25 most populous cities per state
js/data/options.js          states, majors, sports, positions, attributes, calendar, looks
js/ratings.js               point costs, GPA/SAT, star ratings
js/storage.js               save/load
js/ui.js                    screen switching, logos, player card
js/menu.js                  main menu and load screen
js/builder.js               character builder
js/directory.js             college directory
js/game/career.js           career state, monthly actions, the month simulation
js/game/season.js           high school seasons: results and stat lines per sport/position
js/game/recruiting.js       interest, offers, commitments, signing
js/game/academics.js        grades, SAT, admissions, cost of attendance
js/screens/game.js          career controller: status bar, tabs, sim flow
js/screens/home.js          "This Month" tab
js/screens/board.js         "Top 25" tab
js/screens/offers.js        "Offers" tab
js/screens/counselor.js     "Counselor" tab
js/screens/stats.js         "Stats" tab
js/screens/ceremony.js      signing day, decision day, final screen
js/screens/signing-day.js   the signing day broadcast (SVG scene, camera, IK arms, graphics) and player portraits
js/main.js                  startup
tools/build_schools.py      rebuilds schools.js and downloads the logos
tools/build_d2.py           rebuilds schools-d2.js and the D2 logos
tools/rasterize_logos.js    turns the NCAA's SVG logos into PNGs (uses Playwright)
tools/build_cities.py       rebuilds cities.js
tools/school_ids.json       ESPN team ID → federal institution ID (checked by hand)
assets/logos/               team logos (plus dark/ variants for dark backgrounds); D2 logos in assets/logos/d2/
```

## Rebuilding the data

```bash
pip install pandas openpyxl
```

```bash
python3 tools/build_schools.py
```

```bash
python3 tools/build_cities.py
```

```bash
python3 tools/build_d2.py
```

`build_d2.py` needs Node.js with Playwright to turn the logos into PNGs. Run it after `build_schools.py`, because it skips schools already in the D1 list.

Sources:
- **ESPN's public team API**: the D1 list (men's college basketball covers every D1 school), conferences, cities, colors and logos (200×200 PNG).
- **NCAA.com school directory**: the D2 schools' conferences, nicknames, colors and logos (SVG).
- **U.S. Dept. of Education, Equity in Athletics (EADA) 2024–25**: which sports each school sponsors for men and women, roster sizes and budgets (used for program strength). Also the list of D2 schools.
- **U.S. Dept. of Education, College Scorecard**: admission rate, SAT/ACT, enrollment, tuition, graduation rate and earnings.
- **U.S. Census Bureau**: city population estimates (Vintage 2024).

Downloads are cached in `tools/.cache/` (ignored by git).

## Note on logos

School logos are trademarks of their universities. They are here for personal, non-commercial use. Remove `assets/logos/` before publishing or selling the game. The game falls back to colored initial badges when a logo is missing.
