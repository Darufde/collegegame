# Recruited: The College Recruiting Game

A browser game where you go from a high school junior to a college signee. Every NCAA Division I, II and III school (1,035 in all) can recruit you, but only for sports it actually sponsors.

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
   - **Roster limits.** Since the 2025 House settlement, schools that share revenue have roster limits instead of scholarship caps. Power-conference programs make bigger equivalency offers and have fewer walk-on spots.
   - **Division III** has no athletic scholarships. A D3 offer is a roster spot and the coach's support for your application. You still have to apply and get in, and Early Decision gets the biggest boost.
     - D3 coaches recruit closer to home and later in the process.
     - There's no NCAA GPA minimum for D3.
     - Once you're admitted, you sign a celebratory, non-binding D3 commitment form.
     - Your aid is merit and need-based, and private colleges give real merit aid when your grades and scores are above their average.
   - Coaches offer where they have a need at your position. Programs near your level are the most interested. Some offers explode: commit by the deadline or the spot goes to someone else.
   - **Conditional offers.** Some offers can't be committed to yet. A coach might want you to:
     - apply early;
     - hit an SAT score;
     - come to their camp;
     - prove it in your senior season.

     Meet the condition and the offer is yours. Miss it and it's gone.
   - **Ask for more.** Once per offer, you can ask for a bigger scholarship (or more NIL if you're already on a full ride). Offers from similar programs give you leverage. A staff that isn't sold on you may say no and cool off.
   - **Visit backlash.** Taking an official visit somewhere else while you're committed annoys your school, and it might pull your offer.
   - Keep improving and a partial offer can grow. Slip and a school may re-evaluate and pull it.
   - You need a 2.3 GPA for D1 and 2.2 for D2 by signing time.
   - **NIL.** Scholarship offers come with a yearly NIL and revenue-share estimate. It depends on your stars, the program's tier and budget, your sport and how badly they need you. It goes up when your ranking does.
   - **Depth chart.** Every offer shows where you'd slot in on that school's roster at your position, and projects your playing time from freshman to senior year.
   - **Compare.** Tick two or three offers to see them side by side: money after NIL, four-year cost, program strength, class rank, head coach, depth chart, playing time, distance, graduation rate, earnings and how your official visit went.
6. **Rankings.** A Rankings tab shows your stars and your national, position and state rank, with a history chart and what's driving the score (rating, production, camps and showcases, big offers). You can also see the prospects ranked around you and where they've committed, plus D1, D2 and D3 recruiting class rankings that fill in as the year goes on. Your commitment counts toward your school's class.
7. **Things happen.**
   - **Official visits** play out as a short story over a weekend. You choose Friday night, Saturday and the Sunday sit-down: ask where you stand, ask about playing time, push for more money, or commit on the spot. Each visit gets a grade that shows up in the comparison.
   - **Coaching carousel.** Head coaches on the hot seat get fired, and others leave for bigger jobs, mostly around the early signing period. If you're committed there you choose: stay and meet the new staff (they might not keep your offer), reopen your recruitment, or follow your old coach.
   - **NIL collectives.** A bigger program's collective can try to flip you after you commit. Flip, use it to get more from your school, or ignore it.
8. **Counselor.** Build a college list with your counselor (reaches, targets and safeties) and apply Early Decision, Early Action or Regular Decision. Admissions use real admit rates and test scores.
9. **Signing Day.** The early signing period (November, or December for football) or National Signing Day (February) is staged as a live TV broadcast. The signing period stays open through April, so you can also sign later from the Offers tab. A D3 commitment form gets its own "Commitment Day" broadcast once you're admitted. The broadcast has:
   - a cap fake-out;
   - the right cap on your head;
   - the letter signed in a close-up;
   - a final "OFFICIAL" graphic.

   You, and your parents beside you, are drawn from the look you picked. The faces are shaded and lit: eyes with lids and catchlights, a nose with nostrils, lips, ears, a jaw and neck. They blink, glance around, smile and react.
10. **Decision Day.** Compare everywhere you can go on what you'd pay (sticker price minus athletic and merit aid), pick your school and major, and see where your career ended up. A scholarship offer you never signed is still on the table here, and so is a D3 roster spot at a school that admitted you.

## Files

```
index.html                  all screens
css/style.css               shared styles, menu, builder, directory
css/game.css                career screens (status bar, tabs, month sim, board, offers, counselor)
css/ceremony.css            signing day picker, decision day, final screen
css/signing-day.css         the signing day broadcast
js/data/schools.js          generated: every D1 school with sports, academics and costs
js/data/schools-d2.js       generated: every D2 school, same fields
js/data/schools-d3.js       generated: every D3 school, same fields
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
js/game/academics.js        grades, SAT, admissions, cost of attendance (after NIL)
js/game/programs.js         program tiers, head coaches and the coaching carousel, NIL values, rosters and depth charts, class rankings
js/game/rankings.js         your star rating and national/position/state rank, buzz from camps, prospects around you
js/game/stories.js          story events with choices: official visits, coaching changes, NIL collective pushes
js/screens/game.js          career controller: status bar, tabs, sim flow
js/screens/home.js          "This Month" tab
js/screens/board.js         "Top 25" tab
js/screens/offers.js        "Offers" tab
js/screens/rankings.js      "Rankings" tab
js/screens/compare.js       side-by-side offer comparison and depth chart pop-ups
js/screens/counselor.js     "Counselor" tab
js/screens/stats.js         "Stats" tab
js/screens/ceremony.js      signing day, decision day, final screen
js/screens/signing-day.js   the signing day broadcast (SVG scene, camera, IK arms, graphics) and player portraits
js/main.js                  startup
tools/build_schools.py      rebuilds schools.js and downloads the logos
tools/build_d2.py           rebuilds schools-d2.js and the D2 logos (also the shared builder for D3)
tools/build_d3.py           rebuilds schools-d3.js and the D3 logos (D3 conference names and fixes)
tools/rasterize_logos.js    turns the NCAA's SVG logos into PNGs (uses Playwright)
tools/build_cities.py       rebuilds cities.js
tools/school_ids.json       ESPN team ID → federal institution ID (checked by hand)
assets/logos/               team logos (plus dark/ variants for dark backgrounds); D2 and D3 logos in assets/logos/d2/ and assets/logos/d3/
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

```bash
python3 tools/build_d3.py
```

`build_d2.py` and `build_d3.py` need Node.js with Playwright to turn the logos into PNGs. Run them in this order, because each one skips schools already in the lists before it.

Sources:
- **ESPN's public team API**: the D1 list (men's college basketball covers every D1 school), conferences, cities, colors and logos (200×200 PNG).
- **NCAA.com school directory**: the D2 and D3 schools' conferences, nicknames, colors and logos (SVG).
- **U.S. Dept. of Education, Equity in Athletics (EADA) 2024–25**: which sports each school sponsors for men and women, roster sizes and budgets (used for program strength). Also the lists of D2 and D3 schools.
- **U.S. Dept. of Education, College Scorecard**: admission rate, SAT/ACT, enrollment, tuition, graduation rate and earnings.
- **U.S. Census Bureau**: city population estimates (Vintage 2024).

Downloads are cached in `tools/.cache/` (ignored by git).

## Note on logos

School logos are trademarks of their universities. They are here for personal, non-commercial use. Remove `assets/logos/` before publishing or selling the game. The game falls back to colored initial badges when a logo is missing.
