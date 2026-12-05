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
  // Curves: all-20s is a ~1.2 GPA / ~400 SAT, mid-60s is ~3.1 / ~1150, all-99s is 4.0 / 1600.
  const gpa = Math.min(4.0, 1.2 + 2.8 * Math.pow(norm(gpaScore), 0.7));
  const sat = Math.round((400 + 1200 * Math.pow(norm(satScore), 0.8)) / 10) * 10;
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

// Recruiting-service style national ranking for a sport rating (lower is better).
CG.nationalRank = function (rating) {
  return Math.max(1, Math.round(2000 * Math.exp(-(rating - 50) / 9)));
};

CG.fmtMoney = function (n) {
  if (n == null) return "—";
  return "$" + Math.round(n).toLocaleString();
};
