// Point-buy costs, derived academics (GPA/SAT) and athletic ratings.
window.CG = window.CG || {};

// Cost to raise an attribute from value-1 to value. Points get pricier near the top.
CG.stepCost = function (value) {
  if (value <= 70) return 1;
  if (value <= 90) return 2;
  return 3;
};

// Total points spent to take one attribute from ATTR_MIN to value.
CG.costTo = function (value) {
  let total = 0;
  for (let v = CG.ATTR_MIN + 1; v <= value; v++) total += CG.stepCost(v);
  return total;
};

CG.allAttrKeys = function () {
  return [...Object.keys(CG.ATTRS.athletic), ...Object.keys(CG.ATTRS.academic)];
};

CG.defaultAttrs = function () {
  const a = {};
  CG.allAttrKeys().forEach((k) => (a[k] = CG.ATTR_MIN));
  return a;
};

CG.pointsSpent = function (attrs) {
  return CG.allAttrKeys().reduce((sum, k) => sum + CG.costTo(attrs[k]), 0);
};

CG.pointsLeft = function (attrs) {
  return CG.POINT_POOL - CG.pointsSpent(attrs);
};

const norm = (v) => (v - CG.ATTR_MIN) / (CG.ATTR_MAX - CG.ATTR_MIN); // 0..1

CG.academics = function (a) {
  const gpaScore = 0.35 * a.std + 0.25 * a.iq + 0.15 * a.wrt + 0.125 * a.mth + 0.125 * a.sci;
  const satScore = 0.35 * a.tst + 0.25 * a.mth + 0.2 * a.wrt + 0.2 * a.iq;
  const gpa = Math.min(4.0, 0.8 + 3.2 * norm(gpaScore));
  const sat = Math.round((400 + 1200 * norm(satScore)) / 10) * 10;
  const act = Math.max(1, Math.min(36, Math.round(1 + 35 * norm(satScore))));
  const overall = Math.round(Object.keys(CG.ATTRS.academic).reduce((s, k) => s + a[k], 0) / 6);
  let label;
  if (gpa < 2.3) label = "NCAA ineligible";
  else if (gpa < 2.8) label = "Qualifier";
  else if (gpa < 3.5) label = "Solid student";
  else if (gpa < 3.85) label = "Honor roll";
  else label = "Academic All-American";
  return { gpa: Math.round(gpa * 100) / 100, sat, act, overall, label, eligible: gpa >= 2.3 };
};

CG.athleticOverall = function (a) {
  return Math.round(Object.keys(CG.ATTRS.athletic).reduce((s, k) => s + a[k], 0) / 6);
};

// Weighted rating for one sport, 20–99.
CG.sportRating = function (a, sportKey) {
  const w = CG.SPORTS[sportKey].weights;
  let sum = 0, wt = 0;
  for (const k in w) { sum += a[k] * w[k]; wt += w[k]; }
  return Math.round(sum / wt);
};

CG.stars = function (rating) {
  if (rating >= 74) return 5;
  if (rating >= 62) return 4;
  if (rating >= 52) return 3;
  if (rating >= 40) return 2;
  return 1;
};

CG.starString = function (n) {
  return "★".repeat(n) + "☆".repeat(5 - n);
};

// Small deterministic hash so a player always gets the same "random" interest.
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967295;
}

CG.confTier = function (school) {
  if (CG.POWER_CONFS.includes(school.confShort)) return 4;
  if (CG.HIGH_MAJOR_CONFS.includes(school.confShort)) return 3;
  return 2;
};

// Early recruiting interest: who's watching you before your career starts.
CG.earlyInterest = function (p, limit) {
  const primary = p.sports.find((s) => s.primary) || p.sports[0];
  if (!primary) return [];
  const rating = CG.sportRating(p.attrs, primary.sport);
  const stars = CG.stars(rating);
  const acad = CG.academics(p.attrs);
  const needStars = { 4: 4, 3: 3, 2: 1 };

  return window.SCHOOLS.map((s) => {
    const tier = CG.confTier(s);
    let score = 45;
    const reasons = [];
    const short = needStars[tier] - stars;
    if (short > 0) score -= 22 * short;
    else score -= 4 * Math.max(0, -short - 1);
    if (s.state === p.hsState) { score += 18; reasons.push("In-state"); }
    if (s.state === p.parent1State || s.state === p.parent2State) { score += 8; reasons.push("Family ties"); }
    if (p.legacy && p.legacy === s.id) { score += 25; reasons.push("Legacy"); }
    if (CG.ACADEMIC_CONFS.includes(s.confShort)) {
      if (acad.gpa >= 3.6 && acad.sat >= 1400) { score += 15; reasons.push("Academic fit"); }
      else score -= 60;
    }
    if (!acad.eligible) score -= 25;
    score += hash(p.firstName + p.lastName + s.id) * 20;
    if (tier === 4 && stars >= 4) reasons.push("Power program");
    return { school: s, score: Math.max(0, Math.min(99, Math.round(score))), reasons, sport: primary.sport };
  })
    .sort((x, y) => y.score - x.score)
    .slice(0, limit || 8);
};
