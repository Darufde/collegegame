// Grades, the SAT, college admissions and cost of attendance.
window.CG = window.CG || {};

CG.Academics = (function () {
  const R = () => Math.random();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const noise = (sd) => (R() + R() + R() - 1.5) * sd * 1.15;
  const logit = (p) => Math.log(p / (1 - p));
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));

  function projectedSAT(career) { return CG.academics(career.player.attrs).sat; }

  function takeSAT(career) {
    const score = clamp(Math.round((projectedSAT(career) + noise(55)) / 10) * 10, 400, 1600);
    career.satScores.push({ month: career.month, score });
    career.satBest = Math.max(career.satBest || 0, score);
    return score;
  }

  // Semester grade from current academic attributes, how much you studied, and how worn down you are.
  function semester(career) {
    const base = CG.academics(career.player.attrs).gpa;
    const study = career.studyThisSemester || 0;
    const tired = career.energy < 35 ? -0.15 : 0;
    const g = clamp(base + study * 0.1 + tired + noise(0.15), 0, 4);
    career.gpa = Math.round(((career.gpa * career.semesters + g) / (career.semesters + 1)) * 100) / 100;
    career.semesters++;
    career.studyThisSemester = 0;
    return Math.round(g * 100) / 100;
  }

  function satMid(school) {
    if (school.sat25 && school.sat75) return (school.sat25 + school.sat75) / 2;
    if (school.satAvg) return school.satAvg;
    const ar = school.admitRate == null ? 0.95 : school.admitRate;
    return 960 + (1 - ar) * 520;
  }
  function gpaMid(school) {
    const ar = school.admitRate == null ? 0.95 : school.admitRate;
    return clamp(3.0 + (1 - ar) * 0.95, 3.0, 3.95);
  }

  function athleteHook(career, school) {
    if (!career.interest) return 0;
    let best = 0;
    for (const sport in career.interest) best = Math.max(best, career.interest[sport][school.id] || 0);
    const offered = career.offers.some((o) => o.schoolId === school.id && o.status === "active");
    if (offered) return 2.6;
    if (best >= 70) return 1.6;
    if (best >= 50) return 0.6;
    return 0;
  }

  // Probability of admission (0-1). app: {plan: "ED"|"EA"|"RD", major}.
  function chance(career, school, app) {
    const ar = school.admitRate == null ? 0.97 : clamp(school.admitRate, 0.03, 0.98);
    const sat = career.satBest || (projectedSAT(career) - 30); // no score yet: test-optional, slightly weaker
    let z = (sat - satMid(school)) / 110 + ((career.gpa - gpaMid(school)) / 0.25) * 0.8;
    z += (career.essay || 0) * 0.6 + (career.activities || 0) * 0.6;
    if (career.player.legacy === school.id) z += 0.8;
    if (school.public && school.state === career.player.hsState) z += 0.4;
    if (app.plan === "ED") z += 0.8;
    if (app.plan === "EA") z += 0.15;
    if (career.visited && career.visited.includes(school.id)) z += 0.2;
    if (CG.majorRigor(app.major) === 3 && ar < 0.4) z -= 0.35;
    z += athleteHook(career, school);
    let p = sigmoid(logit(ar) + 1.1 * z);
    if (career.gpa < 2.0) p *= 0.3;
    return clamp(p, 0.01, 0.99);
  }

  function category(p) {
    if (p >= 0.75) return { key: "safety", label: "Safety" };
    if (p >= 0.35) return { key: "target", label: "Target" };
    if (p >= 0.12) return { key: "reach", label: "Reach" };
    return { key: "long", label: "Long shot" };
  }

  function decide(career, app, round) {
    const school = CG.UI.schoolById(app.schoolId);
    const p = chance(career, school, app);
    const roll = R();
    if (roll < p) return "accepted";
    if (round === "early" && roll < p + (1 - p) * 0.35) return "deferred";
    if (round === "regular" && roll < p + (1 - p) * 0.15) return "waitlisted";
    return "denied";
  }

  // Yearly cost and aid. Returns {sticker, athletic, merit, net}.
  function cost(career, school) {
    const inState = school.state === career.player.hsState;
    const tuition = school.public ? (inState ? school.tuitionIn : school.tuitionOut) : (school.tuitionOut || school.tuitionIn);
    const room = 14000;
    const sticker = (tuition == null ? 30000 : tuition) + room;
    let athletic = 0;
    const signed = career.signed && career.signed.schoolId === school.id ? career.signed : null;
    const offer = signed || career.offers.find((o) => o.schoolId === school.id && o.status === "active" && o.kind !== "walkon");
    if (offer) athletic = Math.round(sticker * (offer.pct || 0));
    let merit = 0;
    const sat = career.satBest || 0;
    const ar = school.admitRate == null ? 1 : school.admitRate;
    if (ar > 0.3 && sat >= (school.sat75 || satMid(school) + 100) && career.gpa >= 3.6) merit = Math.round((tuition || 20000) * 0.5);
    else if (ar > 0.3 && sat >= satMid(school) + 40 && career.gpa >= 3.4) merit = Math.round((tuition || 20000) * 0.2);
    merit = Math.min(merit, sticker - athletic);
    // NIL and revenue sharing from the offer you'd sign (or did).
    const deal = career.offers.find((o) => o.schoolId === school.id && (o.status === "signed" || (!signed && o.status === "active" && o.kind !== "walkon")));
    const nil = signed && signed.nil != null ? signed.nil : deal ? CG.Programs.nilOf(career, deal) : 0;
    const net = Math.max(0, sticker - athletic - merit);
    return { sticker, athletic, merit, net, nil, afterNil: net - nil, inState };
  }

  // Handles the application calendar. Returns events for the month recap.
  function calendar(career) {
    const m = career.month, K = CG.KEY_DATES, events = [];
    const school = (a) => CG.UI.schoolById(a.schoolId);
    if (m === K.earlyDeadline) {
      for (const a of career.apps) if (a.status === "draft" && (a.plan === "ED" || a.plan === "EA")) {
        a.status = "submitted";
        events.push({ type: "app", text: `Submitted ${a.plan} application to ${school(a).name}` });
      }
    }
    if (m === K.earlyDecisions) {
      for (const a of career.apps) if (a.status === "submitted" && (a.plan === "ED" || a.plan === "EA")) {
        const d = decide(career, a, "early");
        if (d === "deferred") { a.status = "submitted"; a.deferred = true; a.plan = "RD"; }
        else a.status = d;
        events.push({ type: "decision", app: a, result: d });
      }
      const edYes = career.apps.find((a) => a.status === "accepted" && a.origPlan === "ED");
      if (edYes) {
        for (const a of career.apps) if (a !== edYes && ["draft", "submitted"].includes(a.status)) a.status = "withdrawn";
        events.push({ type: "app", text: `Early Decision is binding: your other applications were withdrawn.` });
      }
    }
    if (m === K.regularDeadline) {
      for (const a of career.apps) if (a.status === "draft") {
        a.status = "submitted";
        events.push({ type: "app", text: `Submitted application to ${school(a).name}` });
      }
    }
    if (m === K.regularDecisions) {
      for (const a of career.apps) if (a.status === "submitted") {
        a.status = decide(career, a, "regular");
        events.push({ type: "decision", app: a, result: a.status });
      }
    }
    if (m === K.decisionDay) {
      for (const a of career.apps) if (a.status === "waitlisted") {
        a.status = R() < 0.3 ? "accepted" : "denied";
        events.push({ type: "decision", app: a, result: a.status, waitlist: true });
      }
    }
    return events;
  }

  return { projectedSAT, takeSAT, semester, chance, category, decide, cost, calendar, satMid, gpaMid };
})();
