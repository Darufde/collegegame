# Recruited: The College Recruiting Game

A browser game where every NCAA Division I school tries to recruit you.

## Play

Open `index.html` in a browser. There's no build step and no server needed.
Careers are saved in your browser (localStorage).

## What's in it

- **Main menu**: New Career, Continue, Load Career, College Directory, How to Play.
- **Character builder** (6 steps):
  1. Identity: name, gender, class year, jersey number, nickname
  2. Roots: high school name/city/state, where each parent is from (U.S. state or another country), legacy school
  3. Academics: intended and backup major
  4. Sports: up to 3 sports with a position each, one starred as your main sport
  5. Attributes: **one shared point pool** for 6 athletic and 6 academic attributes. GPA, SAT/ACT and star ratings come from these numbers.
  6. Review
- **Recruiting board**: the schools showing early interest, based on your star rating, home state, family ties, legacy and grades.
- **College directory**: all 365 D1 schools with logo, conference, location and colors.

## Files

```
index.html               all screens
css/style.css            styles
js/data/schools.js       generated list of all D1 schools
js/data/options.js       states, majors, sports, positions, attributes
js/ratings.js            point costs, GPA/SAT, star ratings, recruiting interest
js/storage.js            save/load
js/ui.js                 screen switching, logos, player card
js/menu.js               main menu and load screen
js/builder.js            character builder
js/hub.js                recruiting board
js/directory.js          college directory
js/main.js               startup
tools/build_schools.py   rebuilds schools.js and downloads the logos
assets/logos/            team logos (plus dark/ variants for dark backgrounds)
```

## Updating the school list and logos

```bash
python3 tools/build_schools.py
```

This pulls the D1 list (from ESPN's men's college basketball teams, which covers every D1 school) with conferences, cities, states and colors, and downloads each logo as a 200×200 PNG.

## Note on logos

School logos are trademarks of their universities. They are here for personal, non-commercial use. Remove `assets/logos/` before publishing or selling the game. The game falls back to colored initial badges when a logo is missing.
