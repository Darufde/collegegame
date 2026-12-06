// Static game data: states, majors, sports, positions, attributes, calendar.
window.CG = window.CG || {};

CG.STATES = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"],
  ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"],
  ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"],
  ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"],
  ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
  ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"],
  ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"],
  ["PA", "Pennsylvania"], ["RI", "Rhode Island"], ["SC", "South Carolina"], ["SD", "South Dakota"],
  ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"],
  ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"]
];
CG.OUTSIDE_US = "INTL"; // value used for "Outside the U.S." in parent location pickers

CG.stateName = function (code) {
  if (code === CG.OUTSIDE_US) return "Outside the U.S.";
  const s = CG.STATES.find(([c]) => c === code);
  return s ? s[1] : code;
};

// U.S. Census regions, used for "close to home".
CG.REGIONS = {
  Northeast: ["CT", "ME", "MA", "NH", "RI", "VT", "NJ", "NY", "PA"],
  Southeast: ["DE", "DC", "FL", "GA", "MD", "NC", "SC", "VA", "WV", "AL", "KY", "MS", "TN"],
  Midwest: ["IL", "IN", "MI", "OH", "WI", "IA", "KS", "MN", "MO", "NE", "ND", "SD"],
  South: ["AR", "LA", "OK", "TX"],
  Mountain: ["AZ", "CO", "ID", "MT", "NV", "NM", "UT", "WY"],
  Pacific: ["AK", "CA", "HI", "OR", "WA"]
};
CG.regionOf = function (state) {
  for (const r in CG.REGIONS) if (CG.REGIONS[r].includes(state)) return r;
  return null;
};

CG.COUNTRIES = [
  "Argentina", "Australia", "Bahamas", "Bangladesh", "Brazil", "Cameroon", "Canada", "Chile", "China", "Colombia",
  "Cuba", "Dominican Republic", "Ecuador", "Egypt", "El Salvador", "Ethiopia", "France", "Germany", "Ghana",
  "Greece", "Guatemala", "Haiti", "Honduras", "India", "Iran", "Ireland", "Israel", "Italy", "Jamaica", "Japan",
  "Kenya", "Lebanon", "Liberia", "Mexico", "Morocco", "Netherlands", "New Zealand", "Nicaragua", "Nigeria",
  "Pakistan", "Peru", "Philippines", "Poland", "Portugal", "Puerto Rico", "Russia", "Samoa", "Senegal",
  "Sierra Leone", "Somalia", "South Africa", "South Korea", "Spain", "Sweden", "Taiwan", "Tonga",
  "Trinidad and Tobago", "Turkey", "Ukraine", "United Kingdom", "Venezuela", "Vietnam", "Other"
];

// rigor: 1 = light, 2 = moderate, 3 = demanding (harder to get into at selective schools)
CG.MAJORS = [
  { group: "Undecided", items: [["Undecided", 1]] },
  { group: "Business", items: [["Business Administration", 2], ["Finance", 2], ["Accounting", 2], ["Marketing", 1], ["Economics", 2], ["Sports Management", 1], ["Hospitality Management", 1]] },
  { group: "Communication & Media", items: [["Communications", 1], ["Journalism", 1], ["Film & Media Studies", 1], ["Public Relations", 1]] },
  { group: "Health & Sports Science", items: [["Kinesiology / Exercise Science", 2], ["Nursing", 3], ["Pre-Med / Biology", 3], ["Athletic Training", 2], ["Nutrition", 2], ["Public Health", 2]] },
  { group: "Engineering & Tech", items: [["Computer Science", 3], ["Mechanical Engineering", 3], ["Electrical Engineering", 3], ["Civil Engineering", 3], ["Aerospace Engineering", 3], ["Information Technology", 2], ["Data Science", 3]] },
  { group: "Sciences & Math", items: [["Mathematics", 3], ["Physics", 3], ["Chemistry", 3], ["Environmental Science", 2]] },
  { group: "Social Sciences", items: [["Psychology", 2], ["Sociology", 1], ["Criminal Justice", 1], ["Political Science", 2], ["Pre-Law", 2]] },
  { group: "Humanities & Arts", items: [["English", 2], ["History", 2], ["Education", 1], ["Music", 2], ["Art & Design", 1], ["Architecture", 3]] },
  { group: "Other", items: [["Agriculture", 1], ["General Studies", 1]] }
];
CG.majorRigor = function (name) {
  for (const g of CG.MAJORS) for (const [n, r] of g.items) if (n === name) return r;
  return 1;
};
CG.majorOptions = function (selected) {
  return CG.MAJORS.map((g) =>
    `<optgroup label="${g.group}">${g.items.map(([n]) => `<option ${n === selected ? "selected" : ""}>${n}</option>`).join("")}</optgroup>`
  ).join("");
};

// Attributes share ONE point pool. key -> [label, short description]
CG.ATTRS = {
  athletic: {
    spd: ["Speed", "Top-end straight-line speed"],
    str: ["Strength", "Raw power in the weight room and on the field"],
    agi: ["Agility", "Change of direction, footwork, balance"],
    end: ["Endurance", "Stamina, conditioning, recovery"],
    exp: ["Explosiveness", "Vertical, first step, burst"],
    crd: ["Coordination", "Hands, hand-eye, touch, technique"]
  },
  academic: {
    iq: ["Intelligence", "How quickly you pick things up"],
    std: ["Study Habits", "Homework, focus, actually showing up to class"],
    tst: ["Test Taking", "Standardized tests (SAT/ACT)"],
    wrt: ["Writing", "Essays, English, communication"],
    mth: ["Math", "Algebra, calculus, numbers"],
    sci: ["Science", "Biology, chemistry, physics"]
  }
};
CG.ATTR_MIN = 20;
CG.ATTR_MAX = 99;
CG.POINT_POOL = 450;

// genders: who can play it. season: high school season. weights: how much each athletic attribute matters.
CG.SPORTS = {
  football:    { name: "Football", icon: "🏈", genders: ["M"], season: "fall", positions: ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K", "P"], weights: { spd: 3, str: 3, agi: 2, end: 1, exp: 2, crd: 2 } },
  basketball:  { name: "Basketball", icon: "🏀", genders: ["M", "F"], season: "winter", positions: ["PG", "SG", "SF", "PF", "C"], weights: { spd: 2, str: 1, agi: 3, end: 2, exp: 3, crd: 3 } },
  baseball:    { name: "Baseball", icon: "⚾", genders: ["M"], season: "spring", positions: ["P", "C", "1B", "2B", "SS", "3B", "OF"], weights: { spd: 1, str: 2, agi: 2, end: 1, exp: 2, crd: 4 } },
  softball:    { name: "Softball", icon: "🥎", genders: ["F"], season: "spring", positions: ["P", "C", "1B", "2B", "SS", "3B", "OF"], weights: { spd: 1, str: 2, agi: 2, end: 1, exp: 2, crd: 4 } },
  soccer:      { name: "Soccer", icon: "⚽", genders: ["M", "F"], season: "fall", positions: ["GK", "DEF", "MID", "FWD"], weights: { spd: 3, str: 1, agi: 3, end: 3, exp: 1, crd: 2 } },
  volleyball:  { name: "Volleyball", icon: "🏐", genders: ["M", "F"], season: "fall", positions: ["OH", "MB", "OPP", "S", "L/DS"], weights: { spd: 1, str: 1, agi: 2, end: 1, exp: 4, crd: 3 } },
  track:       { name: "Track & Field", icon: "🏃", genders: ["M", "F"], season: "spring", positions: ["Sprints", "Hurdles", "Middle Distance", "Distance", "Jumps", "Throws"], weights: { spd: 4, str: 1, agi: 1, end: 2, exp: 3, crd: 1 } },
  xc:          { name: "Cross Country", icon: "👟", genders: ["M", "F"], season: "fall", positions: ["Distance"], weights: { spd: 2, str: 0, agi: 0, end: 5, exp: 0, crd: 0 } },
  wrestling:   { name: "Wrestling", icon: "🤼", genders: ["M", "F"], season: "winter", positions: ["Lightweight (125–149)", "Middleweight (157–184)", "Heavyweight (197–285)"], weights: { spd: 1, str: 4, agi: 2, end: 3, exp: 1, crd: 1 } },
  swimming:    { name: "Swimming & Diving", icon: "🏊", genders: ["M", "F"], season: "winter", positions: ["Freestyle", "Backstroke", "Breaststroke", "Butterfly", "IM", "Diving"], weights: { spd: 1, str: 2, agi: 0, end: 4, exp: 1, crd: 2 } },
  tennis:      { name: "Tennis", icon: "🎾", genders: ["M", "F"], season: "spring", positions: ["Singles", "Doubles"], weights: { spd: 2, str: 0, agi: 3, end: 2, exp: 1, crd: 4 } },
  golf:        { name: "Golf", icon: "⛳", genders: ["M", "F"], season: "spring", positions: ["Golfer"], weights: { spd: 0, str: 1, agi: 0, end: 1, exp: 0, crd: 5 } },
  lacrosse:    { name: "Lacrosse", icon: "🥍", genders: ["M", "F"], season: "spring", positions: ["Attack", "Midfield", "Defense", "Goalie"], weights: { spd: 3, str: 1, agi: 2, end: 2, exp: 1, crd: 3 } },
  hockey:      { name: "Ice Hockey", icon: "🏒", genders: ["M", "F"], season: "winter", positions: ["C", "W", "D", "G"], weights: { spd: 3, str: 2, agi: 2, end: 2, exp: 1, crd: 2 } },
  fieldhockey: { name: "Field Hockey", icon: "🏑", genders: ["F"], season: "fall", positions: ["Forward", "Midfield", "Back", "Goalie"], weights: { spd: 3, str: 1, agi: 3, end: 3, exp: 1, crd: 3 } },
  gymnastics:  { name: "Gymnastics", icon: "🤸", genders: ["M", "F"], season: "winter", positions: ["All-Around", "Vault", "Bars", "Beam", "Floor"], weights: { spd: 0, str: 2, agi: 4, end: 1, exp: 3, crd: 3 } },
  rowing:      { name: "Rowing", icon: "🚣", genders: ["M", "F"], season: "spring", positions: ["Rower", "Coxswain"], weights: { spd: 0, str: 3, agi: 0, end: 4, exp: 1, crd: 1 } }
};
CG.MAX_SPORTS = 3;

// Every career starts the August before junior year.
CG.START_YEAR = 2026;
CG.CLASS_YEAR = 2028;

// The game calendar: one turn per month from junior August to senior April.
CG.CALENDAR = (function () {
  const names = ["August", "September", "October", "November", "December", "January", "February", "March", "April", "May", "June", "July"];
  const out = [];
  for (let i = 0; i < 21; i++) {
    const m = i % 12;
    const year = CG.START_YEAR + (m >= 5 ? 1 : 0) + (i >= 12 ? 1 : 0);
    let grade = i < 10 ? "Junior" : i < 12 ? "Summer" : "Senior";
    out.push({ idx: i, month: names[m], short: names[m].slice(0, 3), year, grade, m });
  }
  return out;
})();

// Month-of-year index (0 = Aug) -> season.
CG.SEASON_MONTHS = { fall: [0, 1, 2, 3], winter: [4, 5, 6], spring: [7, 8, 9] };
CG.GAMES_PER_MONTH = { football: 3, basketball: 5, baseball: 6, softball: 6, soccer: 4, volleyball: 5, track: 2, xc: 2,
  wrestling: 4, swimming: 2, tennis: 4, golf: 2, lacrosse: 4, hockey: 4, fieldhockey: 4, gymnastics: 2, rowing: 2 };

CG.SAT_MONTHS = [0, 2, 3, 4, 7, 9, 10];         // Aug, Oct, Nov, Dec, Mar, May, Jun
// NCAA division of a school record (D1 records predate the field).
CG.divisionOf = (school) => (school && school.division) || "D1";
CG.DIVISION_NAMES = { D1: "Division I", D2: "Division II", D3: "Division III" };
// The football level worth showing next to a school's name (D2 and D3 football is just the division).
CG.footballTag = (school) => (school && (school.footballLevel === "FBS" || school.footballLevel === "FCS") ? school.footballLevel : "");

// Appearance: drawn in the builder's portrait and the signing day broadcast.
// Each entry is [id, label, color]; hairstyles are [id, label].
CG.LOOK = {
  skin: [
    ["porcelain", "Porcelain", "#f0d2bd"], ["fair", "Fair", "#e6bc9c"], ["light", "Light", "#d6a37f"], ["olive", "Olive", "#c19066"],
    ["tan", "Tan", "#ad7a55"], ["brown", "Brown", "#9c6b4e"], ["dark", "Dark brown", "#7b4c34"], ["deep", "Deep", "#5b3626"],
  ],
  hair: [
    ["fade", "Fade"], ["buzz", "Buzz cut"], ["short", "Short"], ["curls", "Curls"], ["afro", "Afro"], ["locs", "Locs"],
    ["pony", "Ponytail"], ["bun", "Bun"], ["bob", "Bob"], ["long", "Long"], ["braids", "Braids"],
  ],
  hairColor: [
    ["black", "Black", "#17110e"], ["darkbrown", "Dark brown", "#33211a"], ["brown", "Brown", "#5a3a26"], ["auburn", "Auburn", "#7d3b1f"],
    ["red", "Red", "#a4532a"], ["blonde", "Blonde", "#c79d5e"], ["platinum", "Light blonde", "#dcc28e"],
  ],
  eyes: [
    ["brown", "Brown", "#3b2619"], ["darkbrown", "Dark brown", "#22150d"], ["hazel", "Hazel", "#6b5428"],
    ["green", "Green", "#4b6b3a"], ["blue", "Blue", "#3f6f9e"], ["gray", "Gray", "#6b7680"],
  ],
};
CG.defaultLook = (gender) => ({ skin: "brown", hair: gender === "F" ? "pony" : "fade", hairColor: "black", eyes: "brown" });
// A player's look, filling in anything missing (careers saved before the appearance step).
CG.lookOf = (p) => {
  const d = CG.defaultLook(p && p.gender), l = (p && p.look) || {};
  const pick = (list, v, fb) => (list.some((x) => x[0] === v) ? v : fb);
  return {
    skin: pick(CG.LOOK.skin, l.skin, d.skin), hair: pick(CG.LOOK.hair, l.hair, d.hair),
    hairColor: pick(CG.LOOK.hairColor, l.hairColor, d.hairColor), eyes: pick(CG.LOOK.eyes, l.eyes, d.eyes),
  };
};

CG.KEY_DATES = {
  counselor: 12,          // senior August: counselor meetings start, applications open
  earlyDeadline: 14,      // apps listed as ED/EA are sent at the end of October (Nov 1 deadline)
  earlySigning: 15,       // November: early signing period (all sports but football)
  earlySigningFootball: 16, // December: football's early signing period
  earlyDecisions: 16,     // ED/EA decisions arrive at the end of December
  regularDeadline: 16,    // RD apps are sent at the end of December (Jan 1 deadline)
  nationalSigning: 18,    // February: National Signing Day
  regularDecisions: 19,   // RD decisions arrive at the end of March
  decisionDay: 20         // after April: May 1 Decision Day
};
CG.MAX_APPS = 15;
CG.MAX_OFFICIAL_VISITS = 5;
