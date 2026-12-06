// College programs beyond the numbers in the school data: head coaches (and coaching changes), NIL money,
// depth charts with playing-time projections, and recruiting class rankings.
// Everything a program "is" comes from a seed (school + sport + this career), so it stays the same all game.
window.CG = window.CG || {};

// Seeded random numbers: the same string always gives the same sequence.
CG.seeded = function (str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

CG.NAMES = {
  M: ["Jaylen", "Marcus", "Tyler", "Caleb", "DeShawn", "Ethan", "Isaiah", "Jordan", "Malik", "Brady", "Cole", "Xavier", "Trey", "Mason", "Andre", "Dylan", "Kendrick", "Noah", "Elijah", "Bryce", "Carson", "Jalen", "Luke", "Darius", "Gavin", "Micah", "Tristan", "Josiah", "Owen", "Cameron", "Mateo", "Jackson", "Devin", "Hunter", "Zion", "Logan"],
  F: ["Aaliyah", "Madison", "Kayla", "Jasmine", "Emma", "Olivia", "Destiny", "Brooke", "Ava", "Taylor", "Sydney", "Mia", "Jada", "Riley", "Hannah", "Kennedy", "Paige", "Sofia", "Morgan", "Lauren", "Camila", "Avery", "Nia", "Peyton", "Grace", "Jordyn", "Maya", "Reese", "Skylar", "Alexis"],
  last: ["Williams", "Johnson", "Brown", "Davis", "Miller", "Wilson", "Moore", "Jackson", "Martin", "Thompson", "White", "Harris", "Robinson", "Walker", "Young", "Allen", "King", "Wright", "Scott", "Green", "Baker", "Adams", "Carter", "Mitchell", "Turner", "Parker", "Collins", "Edwards", "Stewart", "Morris", "Reed", "Brooks", "Hayes", "Price", "Bennett", "Garcia", "Martinez", "Lopez", "Nguyen", "Kim", "Patel", "Ramirez", "Sanders", "Foster", "Coleman", "Henderson", "Bryant", "Russell", "Griffin", "Diaz", "Hughes", "Fleming", "Okafor", "Fields"],
  coachFirst: ["Mike", "Steve", "Dave", "Brian", "Kevin", "Mark", "Tom", "Jim", "Chris", "Ryan", "Matt", "Greg", "Scott", "Jeff", "Dan", "Bill", "Tony", "Rick", "Jason", "Shawn", "Kirk", "Lane", "Dabo", "Curt"],
  coachFirstF: ["Lisa", "Karen", "Dawn", "Kim", "Tara", "Courtney", "Jen", "Amy", "Dana", "Shelly", "Teri", "Becky", "Kara", "Nikki", "Carla"],
};

CG.Programs = (function () {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const pick = (R, arr) => arr[Math.floor(R() * arr.length)];
  const key = (school, sport) => `${school.id}:${sport}`;
  // A career-wide seed so two careers don't see identical coaches and rosters.
  const cseed = (c) => (c.seed ||= String(Math.floor(Math.random() * 1e9)));

  // ---------------- Coaches ----------------
  const POWER = ["SEC", "Big Ten", "Big 12", "ACC"];
  function tier(school, sport) {
    const div = CG.divisionOf(school);
    if (div === "D2" || div === "D3") return div;
    if (CG.Recruiting.isAcademy(school)) return "Academy";
    if (CG.Recruiting.isIvy(school)) return "Ivy";
    if (POWER.includes(school.confShort) || school.id === "87") return "Power";
    if (school.confShort === "Big East") return sport === "basketball" ? "Power" : "Mid";
    if (sport === "football") return school.footballLevel === "FBS" ? "G5" : "FCS";
    if (["American", "Mountain West", "Sun Belt", "MAC", "CUSA", "Pac-12", "A-10", "WCC", "MVC"].includes(school.confShort)) return "Mid";
    return "Low";
  }

  // The head coach. A coaching change replaces the seeded coach with the new one.
  function coach(c, school, sport) {
    const ch = (c.coachChanges || {})[key(school, sport)];
    const R = CG.seeded(`coach:${cseed(c)}:${key(school, sport)}`);
    const female = c.player.gender === "F" && R() < 0.45;
    const base = { name: `${pick(R, female ? CG.NAMES.coachFirstF : CG.NAMES.coachFirst)} ${pick(R, CG.NAMES.last)}`, years: 1 + Math.floor(R() * 14), hot: R() < 0.16 };
    if (base.years <= 2) base.hot = false;
    if (!ch) return base;
    return { name: ch.name, years: 0, hot: false, isNew: true, since: ch.month, prev: ch.prev, reason: ch.reason, to: ch.to };
  }

  // Chance this month that a program you're dealing with changes coaches. Firings bunch up in the
  // football carousel (Nov-Dec) and after basketball season (Mar-Apr); coaches leave for better jobs any time.
  function changeOdds(c, school, sport) {
    const co = coach(c, school, sport);
    if (co.isNew) return 0;
    const m = c.month;
    let p = 0.004;
    if (sport === "football" && (m === 15 || m === 16)) p = 0.045;
    else if (sport === "basketball" && (m === 19 || m === 20)) p = 0.04;
    else if (m === 9 || m === 10) p = 0.008; // spring/early summer moves in other sports
    return co.hot ? p * 4 : p;
  }

  // Make the change: returns the record (saved on the career).
  function changeCoach(c, school, sport) {
    const old = coach(c, school, sport);
    const R = CG.seeded(`newcoach:${cseed(c)}:${key(school, sport)}:${c.month}`);
    const female = c.player.gender === "F" && R() < 0.45;
    let reason = old.hot || R() < 0.45 ? "fired" : "left", to = null;
    if (reason === "left") {
      // Moving up: a bigger program in the same sport hires him away.
      const g = c.player.gender, st = CG.Recruiting.strength(school, sport, g);
      // Coaches move up: D1 coaches to D1 jobs, D2 coaches within D2 or to D1, D3 coaches within D3 or to D2.
      const lvl = (x) => Number(CG.divisionOf(x).slice(1));
      const ok = (x) => lvl(x) <= lvl(school) && lvl(x) >= Math.max(1, lvl(school) - 1);
      const bigger = window.SCHOOLS.filter((x) => x.id !== school.id && ok(x) && CG.Recruiting.sponsors(x, sport, g) && CG.Recruiting.strength(x, sport, g) > st + 6);
      if (bigger.length) to = pick(R, bigger.sort((a, b) => CG.Recruiting.strength(a, sport, g) - CG.Recruiting.strength(b, sport, g)).slice(0, 40)).id;
      else reason = "retired";
    }
    const rec = { month: c.month, prev: old.name, name: `${pick(R, female ? CG.NAMES.coachFirstF : CG.NAMES.coachFirst)} ${pick(R, CG.NAMES.last)}`, reason, to };
    (c.coachChanges ||= {})[key(school, sport)] = rec;
    return rec;
  }

  // ---------------- NIL ----------------
  // Yearly NIL + revenue-share money a program can put together for a recruit like you.
  const TIER_NIL = { Power: 1, G5: 0.22, Mid: 0.2, FCS: 0.06, Low: 0.06, Ivy: 0.02, Academy: 0, D2: 0.02, D3: 0.004 };
  const STAR_NIL = [0, 1500, 7000, 28000, 100000, 320000];
  function sportNil(sport, g) {
    if (sport === "football") return 1;
    if (sport === "basketball") return g === "F" ? 0.4 : 1.1;
    return ({ volleyball: g === "F" ? 0.18 : 0.05, gymnastics: g === "F" ? 0.22 : 0.04, softball: 0.14, baseball: 0.18, hockey: 0.12,
      soccer: 0.07, lacrosse: 0.06, wrestling: 0.06, track: 0.05, xc: 0.04, swimming: 0.05, tennis: 0.04, golf: 0.05, fieldhockey: 0.03, rowing: 0.02 })[sport] || 0.04;
  }
  function roundMoney(v) {
    if (v < 600) return 0;
    if (v < 5000) return Math.round(v / 250) * 250;
    if (v < 50000) return Math.round(v / 1000) * 1000;
    return Math.round(v / 5000) * 5000;
  }
  function nilValue(c, school, sport) {
    const g = c.player.gender, stars = CG.Rankings.player(c, sport).stars;
    const R = CG.seeded(`nil:${cseed(c)}:${key(school, sport)}`);
    const st = CG.Recruiting.strength(school, sport, g);
    const v = STAR_NIL[stars] * TIER_NIL[tier(school, sport)] * sportNil(sport, g) * (0.75 + 0.5 * R()) * (0.6 + st / 160)
      * (0.8 + 0.25 * CG.Recruiting.rosterNeed(c, sport, school.id));
    return roundMoney(v);
  }
  // The NIL on an offer (older saves didn't have one: work it out once and keep it).
  function nilOf(c, o) {
    if (!o) return 0;
    if (o.nil == null) o.nil = o.kind === "walkon" || o.kind === "appointment" ? 0 : nilValue(c, CG.UI.schoolById(o.schoolId), o.sport);
    return o.nil;
  }

  // ---------------- Depth charts ----------------
  // [starters, roster size] at each position.
  const SLOTS = {
    football: { QB: [1, 4], RB: [1, 4], WR: [3, 8], TE: [1, 4], OL: [5, 14], DL: [4, 10], LB: [3, 8], CB: [2, 7], S: [2, 6], K: [1, 2], P: [1, 2] },
    basketball: { PG: [1, 3], SG: [1, 3], SF: [1, 3], PF: [1, 3], C: [1, 3] },
    baseball: { P: [5, 13], C: [1, 3], "1B": [1, 2], "2B": [1, 2], SS: [1, 2], "3B": [1, 2], OF: [3, 6] },
    soccer: { GK: [1, 3], DEF: [4, 8], MID: [4, 8], FWD: [2, 6] },
    volleyball: { OH: [2, 5], MB: [2, 4], OPP: [1, 2], S: [1, 2], "L/DS": [1, 4] },
    lacrosse: { Attack: [3, 6], Midfield: [6, 12], Defense: [3, 7], Goalie: [1, 3] },
    hockey: { C: [4, 6], W: [8, 12], D: [6, 8], G: [1, 3] },
    fieldhockey: { Forward: [3, 6], Midfield: [3, 6], Back: [4, 7], Goalie: [1, 2] },
    rowing: { Rower: [8, 24], Coxswain: [1, 3] },
  };
  const GROUP_SLOTS = { track: [3, 8], xc: [7, 14], wrestling: [1, 3], swimming: [4, 8], tennis: [6, 9], golf: [5, 9], gymnastics: [6, 12] };
  const ROLE_WORD = { track: "Scorer", xc: "Top 7", swimming: "Scorer", tennis: "Lineup", golf: "Travel squad", gymnastics: "Lineup", wrestling: "Starter" };
  function slotsFor(sport, pos) {
    if (sport === "softball") sport = "baseball";
    return (SLOTS[sport] && SLOTS[sport][pos]) || GROUP_SLOTS[sport] || [1, 4];
  }
  const CLS = ["Fr", "So", "Jr", "Sr"];
  const GROW = [0, 3.5, 6.5, 9]; // how much a player improves from freshman year

  // Who's on the depth chart at your position right now.
  function roster(c, school, sport, pos) {
    const g = c.player.gender, [starters, size] = slotsFor(sport, pos);
    const R = CG.seeded(`depth:${cseed(c)}:${key(school, sport)}:${pos}`);
    const level = CG.Recruiting.need(school, sport, g) + 2; // the kind of recruit they sign
    const firsts = CG.NAMES[g === "F" ? "F" : "M"];
    const players = [];
    for (let i = 0; i < size; i++) {
      const cls = i % 4 === 0 ? 3 : i % 4 === 1 ? 2 : i % 4 === 2 ? 1 : 0;
      players.push({ name: `${pick(R, firsts)} ${pick(R, CG.NAMES.last)}`, cls, base: level - 4 + (R() - 0.5) * 16 + (R() < 0.12 ? 8 : 0) });
    }
    return { starters, size, level, players };
  }

  // Where you'd fit each of your four years: rank on the depth chart, role and share of playing time.
  function projection(c, school, sport, pos) {
    const ros = roster(c, school, sport, pos), me = CG.Recruiting.effRating(c, sport);
    const R = CG.seeded(`recruits:${cseed(c)}:${key(school, sport)}:${pos}`);
    const perClass = Math.max(1, Math.round(ros.size / 4));
    const years = [];
    let incoming = [];
    for (let y = 0; y < 4; y++) {
      if (y > 0) for (let i = 0; i < perClass; i++) incoming.push({ year: y, base: ros.level - 4 + (R() - 0.5) * 14 });
      const field = ros.players.filter((p) => p.cls + y + 1 <= 3).map((p) => p.base + GROW[p.cls + y + 1])
        .concat(incoming.map((p) => p.base + GROW[y - p.year]));
      const mine = me + GROW[y] + 1.5;
      const slot = field.filter((v) => v > mine).length + 1;
      const rot = ros.starters + Math.max(1, Math.ceil(ros.starters * 0.6));
      let role, pt;
      if (slot <= ros.starters) { role = ROLE_WORD[sport] || "Starter"; pt = Math.round(clamp(100 - (slot - 1) * (25 / ros.starters), 70, 100)); }
      else if (slot <= rot) { role = "Rotation"; pt = Math.round(45 - (slot - ros.starters - 1) * 8); }
      else { role = y === 0 && sport === "football" ? "Redshirt" : "Reserve"; pt = y === 0 && sport === "football" ? 2 : 6; }
      years.push({ cls: CLS[y], slot, of: field.length + 1, role, pt: clamp(pt, 0, 100) });
    }
    const first = years.findIndex((y) => y.role !== "Rotation" && y.role !== "Reserve" && y.role !== "Redshirt");
    const summary = first === 0 ? "Day-one starter" : first === 1 ? "Starter by sophomore year" : first === 2 ? "Starter by junior year" : first === 3 ? "Starter as a senior" : "Depth player all four years";
    const now = ros.players.map((p) => ({ name: p.name, cls: CLS[p.cls], rating: Math.round(p.base + GROW[p.cls]) })).sort((a, b) => b.rating - a.rating);
    const todaySlot = now.filter((p) => p.rating > me).length + 1;
    return { years, summary, roster: now, starters: ros.starters, me: Math.round(me), todaySlot, pos };
  }

  // ---------------- Recruiting class rankings ----------------
  // Every program's recruiting class for this cycle fills up as the year goes on; your commitment counts too.
  const MY_POINTS = [0, 2, 5, 10, 18, 30];
  function classBoard(c, sport, division) {
    const g = c.player.gender, prog = 0.3 + 0.7 * Math.min(1, c.month / 18);
    const mine = c.signed || c.committed;
    const myStars = CG.Rankings.player(c, sport).stars;
    const rows = [];
    for (const s of window.SCHOOLS) {
      if (CG.divisionOf(s) !== division || !CG.Recruiting.sponsors(s, sport, g)) continue;
      const R = CG.seeded(`class:${cseed(c)}:${key(s, sport)}`);
      const st = CG.Recruiting.strength(s, sport, g);
      let score = (st * 1.3 + (R() - 0.5) * 22 + (tier(s, sport) === "Power" ? 10 : 0)) * prog;
      const you = !!mine && mine.schoolId === s.id && mine.sport === sport;
      if (you) score += MY_POINTS[myStars];
      const commits = Math.max(1, Math.round((sport === "football" ? 22 : 3 + R() * 5) * prog)) + (you ? 1 : 0);
      rows.push({ s, score, commits, you });
    }
    rows.sort((a, b) => b.score - a.score);
    rows.forEach((r, i) => (r.rank = i + 1));
    return rows;
  }
  function classRank(c, school, sport) {
    const rows = classBoard(c, sport, CG.divisionOf(school));
    const r = rows.find((x) => x.s.id === school.id);
    return r ? { rank: r.rank, of: rows.length } : null;
  }

  return { tier, coach, changeOdds, changeCoach, nilValue, nilOf, roundMoney, slotsFor, roster, projection, classBoard, classRank, key };
})();
