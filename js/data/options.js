// Static game data: states, majors, sports, positions and attributes.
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

// rigor: 1 = light, 2 = moderate, 3 = demanding (warns you if academics are weak)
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

// genders: which genders can choose the sport. weights: how much each athletic attribute matters.
CG.SPORTS = {
  football:   { name: "Football", icon: "🏈", genders: ["M"], positions: ["QB", "RB", "WR", "TE", "OL", "DL", "LB", "CB", "S", "K", "P"], weights: { spd: 3, str: 3, agi: 2, end: 1, exp: 2, crd: 2 } },
  basketball: { name: "Basketball", icon: "🏀", genders: ["M", "F"], positions: ["PG", "SG", "SF", "PF", "C"], weights: { spd: 2, str: 1, agi: 3, end: 2, exp: 3, crd: 3 } },
  baseball:   { name: "Baseball", icon: "⚾", genders: ["M"], positions: ["P", "C", "1B", "2B", "SS", "3B", "OF"], weights: { spd: 1, str: 2, agi: 2, end: 1, exp: 2, crd: 4 } },
  softball:   { name: "Softball", icon: "🥎", genders: ["F"], positions: ["P", "C", "1B", "2B", "SS", "3B", "OF"], weights: { spd: 1, str: 2, agi: 2, end: 1, exp: 2, crd: 4 } },
  soccer:     { name: "Soccer", icon: "⚽", genders: ["M", "F"], positions: ["GK", "DEF", "MID", "FWD"], weights: { spd: 3, str: 1, agi: 3, end: 3, exp: 1, crd: 2 } },
  volleyball: { name: "Volleyball", icon: "🏐", genders: ["M", "F"], positions: ["OH", "MB", "OPP", "S", "L/DS"], weights: { spd: 1, str: 1, agi: 2, end: 1, exp: 4, crd: 3 } },
  track:      { name: "Track & Field", icon: "🏃", genders: ["M", "F"], positions: ["Sprints", "Hurdles", "Middle Distance", "Distance", "Jumps", "Throws"], weights: { spd: 4, str: 1, agi: 1, end: 2, exp: 3, crd: 1 } },
  xc:         { name: "Cross Country", icon: "👟", genders: ["M", "F"], positions: ["Distance"], weights: { spd: 2, str: 0, agi: 0, end: 5, exp: 0, crd: 0 } },
  wrestling:  { name: "Wrestling", icon: "🤼", genders: ["M"], positions: ["Lightweight (125–149)", "Middleweight (157–184)", "Heavyweight (197–285)"], weights: { spd: 1, str: 4, agi: 2, end: 3, exp: 1, crd: 1 } },
  swimming:   { name: "Swimming & Diving", icon: "🏊", genders: ["M", "F"], positions: ["Freestyle", "Backstroke", "Breaststroke", "Butterfly", "IM", "Diving"], weights: { spd: 1, str: 2, agi: 0, end: 4, exp: 1, crd: 2 } },
  tennis:     { name: "Tennis", icon: "🎾", genders: ["M", "F"], positions: ["Singles", "Doubles"], weights: { spd: 2, str: 0, agi: 3, end: 2, exp: 1, crd: 4 } },
  golf:       { name: "Golf", icon: "⛳", genders: ["M", "F"], positions: ["Golfer"], weights: { spd: 0, str: 1, agi: 0, end: 1, exp: 0, crd: 5 } },
  lacrosse:   { name: "Lacrosse", icon: "🥍", genders: ["M", "F"], positions: ["Attack", "Midfield", "Defense", "Goalie"], weights: { spd: 3, str: 1, agi: 2, end: 2, exp: 1, crd: 3 } },
  hockey:     { name: "Ice Hockey", icon: "🏒", genders: ["M", "F"], positions: ["C", "W", "D", "G"], weights: { spd: 3, str: 2, agi: 2, end: 2, exp: 1, crd: 2 } },
  gymnastics: { name: "Gymnastics", icon: "🤸", genders: ["M", "F"], positions: ["All-Around", "Vault", "Bars", "Beam", "Floor"], weights: { spd: 0, str: 2, agi: 4, end: 1, exp: 3, crd: 3 } },
  rowing:     { name: "Rowing", icon: "🚣", genders: ["F"], positions: ["Rower", "Coxswain"], weights: { spd: 0, str: 3, agi: 0, end: 4, exp: 1, crd: 1 } }
};
CG.MAX_SPORTS = 3;

CG.CLASS_YEARS = [2027, 2028, 2029];

// Conference tiers used for early recruiting interest.
CG.POWER_CONFS = ["SEC", "Big Ten", "Big 12", "ACC"];
CG.HIGH_MAJOR_CONFS = ["Big East", "American", "Mountain West", "A-10", "WCC", "Pac-12"];
CG.ACADEMIC_CONFS = ["Ivy"];
