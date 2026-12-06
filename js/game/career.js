// Career state, monthly actions and the month-by-month simulation.
window.CG = window.CG || {};

CG.Career = (function () {
  const R = () => Math.random();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const rint = (lo, hi) => Math.floor(lo + R() * (hi - lo + 1));

  function create(player) {
    const acad = CG.academics(player.attrs);
    const c = {
      version: 2,
      player,
      startAttrs: Object.assign({}, player.attrs),
      month: 0,
      energy: 85,
      injury: 0,
      gpa: acad.gpa,             // cumulative GPA through sophomore year
      semesters: 4,
      studyThisSemester: 0,
      satScores: [],
      satBest: null,
      essay: 0,
      activities: 0.1,
      interest: {},
      offers: [],
      committed: null,
      signed: null,
      board: [],
      inbox: [],
      seasons: {},
      visited: [],
      officialVisits: [],
      apps: [],
      history: [],
      actions: [],
      pending: null,
      finished: null
    };
    if (player.sports.length) CG.Recruiting.init(c);
    c.board = CG.Recruiting.defaultBoard(c);
    CG.Recruiting.addInbox(c, {
      kind: "info", title: "Welcome to junior year",
      body: player.sports.length
        ? "This is the year college coaches start paying attention. Play well, keep your grades up, and build your Top 25."
        : "Junior year grades matter most for admissions. Build your Top 25 and get ready to apply next fall."
    });
    return c;
  }

  const isAthlete = (c) => c.player.sports.length > 0;
  const primary = (c) => c.player.sports.find((s) => s.primary) || c.player.sports[0];
  const cal = (c) => CG.CALENDAR[c.month];

  function inSeason(sport, monthIdx) {
    const m = CG.CALENDAR[monthIdx].m;
    return CG.SEASON_MONTHS[CG.SPORTS[sport].season].includes(m);
  }
  function sportsInSeason(c) {
    return c.player.sports.filter((s) => inSeason(s.sport, c.month));
  }
  function slots(c) { return c.month === 10 || c.month === 11 ? 3 : 2; }

  function gain(v) {
    let g = 1 + (R() < 0.6 ? 1 : 0) + (R() < 0.3 ? 1 : 0);
    if (v >= 85) g = Math.max(1, g - 1);
    return Math.min(g, CG.ATTR_MAX - v);
  }

  // target types: "athletic" | "academic" | "school" | null
  const ACTIONS = {
    train: {
      label: "Train", icon: "🏋️", target: "athletic",
      desc: "Lift, run and work on your game. Raises one athletic attribute.",
      ok: () => true,
      run(c, t) { const g = gain(c.player.attrs[t]); c.player.attrs[t] += g; c.energy -= 12; return `Training paid off: ${CG.ATTRS.athletic[t][0]} +${g}.`; }
    },
    study: {
      label: "Study", icon: "📚", target: "academic",
      desc: "Hit the books. Raises one academic attribute and your semester grades.",
      ok: () => true,
      run(c, t) { const g = gain(c.player.attrs[t]); c.player.attrs[t] += g; c.studyThisSemester++; c.energy -= 6; return `Studying paid off: ${CG.ATTRS.academic[t][0]} +${g}.`; }
    },
    satprep: {
      label: "SAT prep", icon: "📝", target: null,
      desc: "Practice tests and tutoring. Raises Test Taking and Math or Writing.",
      ok: (c) => c.month <= 16,
      run(c) {
        const a = c.player.attrs; const g = gain(a.tst); a.tst += g;
        const k = R() < 0.5 ? "mth" : "wrt"; const g2 = Math.min(1, CG.ATTR_MAX - a[k]); a[k] += g2;
        c.energy -= 6; return `SAT prep: Test Taking +${g}${g2 ? `, ${CG.ATTRS.academic[k][0]} +${g2}` : ""}.`;
      }
    },
    sat: {
      label: "Take the SAT", icon: "✏️", target: null, once: true,
      desc: "Sit for the SAT this month. Colleges see your best score.",
      ok: (c) => CG.SAT_MONTHS.includes(cal(c).m) && c.month <= 16,
      run(c) { const s = CG.Academics.takeSAT(c); c.energy -= 4; return `SAT score: ${s}${s === c.satBest ? " (new best!)" : ` (best ${c.satBest})`}.`; }
    },
    film: {
      label: "Send highlight film", icon: "🎬", target: null, once: true,
      desc: "Cut a highlight tape and email it to every coach on your Top 25.",
      ok: (c) => isAthlete(c) && Object.values(c.seasons).some((s) => s.games.length),
      run(c, t, ctx) {
        const sp = primary(c).sport;
        ctx.exposure[sp] = (ctx.exposure[sp] || 0) + 0.6;
        for (const id of c.board) (ctx.boosts[sp] ||= {})[id] = ((ctx.boosts[sp] || {})[id] || 0) + 4;
        c.energy -= 2; return "Your highlight film went out to every coach on your board.";
      }
    },
    showcase: {
      label: "Showcase / club event", icon: "🏟️", target: null, once: true,
      desc: "Play in a showcase, combine, AAU or club tournament in front of lots of college coaches.",
      ok: (c) => isAthlete(c) && !inSeason(primary(c).sport, c.month) && c.month <= 15,
      run(c, t, ctx) {
        const sp = primary(c).sport;
        const showing = R();
        ctx.exposure[sp] = (ctx.exposure[sp] || 0) + 1.2 + showing * 1.6;
        c.energy -= 12;
        return showing > 0.66 ? "You stood out at the showcase. Coaches were taking notes." : showing > 0.33 ? "Solid showcase. A few coaches asked for your info." : "Quiet showcase. Not your best day.";
      }
    },
    camp: {
      label: "College camp", icon: "⛺", target: "school-sport",
      desc: "Work out in front of one school's coaching staff. Big boost with that school.",
      ok: (c) => isAthlete(c) && !inSeason(primary(c).sport, c.month) && c.month <= 15,
      run(c, id, ctx) {
        const sp = primary(c).sport; const s = CG.UI.schoolById(id);
        const great = R() < 0.25 + (CG.Recruiting.fit(c, s, sp) + 10) / 40;
        (ctx.boosts[sp] ||= {})[id] = (ctx.boosts[sp][id] || 0) + (great ? 22 : 10);
        c.energy -= 12;
        return great ? `You impressed at ${s.name}'s camp. The coaches want to stay in touch.` : `You camped at ${s.name}. They'll keep an eye on you.`;
      }
    },
    visit: {
      label: "Unofficial visit", icon: "🚗", target: "school",
      desc: "Visit a campus on your own dime. Shows interest to coaches and admissions.",
      ok: () => true,
      run(c, id, ctx) {
        const s = CG.UI.schoolById(id);
        if (!c.visited.includes(id)) c.visited.push(id);
        for (const sp in c.interest) if (c.interest[sp][id] != null) (ctx.boosts[sp] ||= {})[id] = (ctx.boosts[sp][id] || 0) + 6;
        c.energy -= 5;
        return `You toured ${s.name} in ${s.city}, ${s.state}.`;
      }
    },
    official: {
      label: "Official visit", icon: "✈️", target: "school-official",
      desc: `An expenses-paid recruiting visit. Allowed from June after junior year; max ${CG.MAX_OFFICIAL_VISITS}.`,
      ok: (c) => isAthlete(c) && c.month >= 10 && c.officialVisits.length < CG.MAX_OFFICIAL_VISITS && !c.signed,
      run(c, id, ctx) {
        const s = CG.UI.schoolById(id);
        c.officialVisits.push(id);
        if (!c.visited.includes(id)) c.visited.push(id);
        for (const sp in c.interest) if (c.interest[sp][id] != null) (ctx.boosts[sp] ||= {})[id] = (ctx.boosts[sp][id] || 0) + 16;
        c.energy -= 8;
        return `Official visit to ${s.name}: met the team, saw the facilities, ate very well.`;
      }
    },
    volunteer: {
      label: "Clubs & volunteering", icon: "🤝", target: null,
      desc: "Student government, clubs, community service. Strengthens college applications.",
      ok: () => true,
      run(c) { c.activities = clamp(c.activities + 0.09, 0, 1); c.energy -= 6; return "Your activities list is looking stronger."; }
    },
    essay: {
      label: "Work on college essay", icon: "✍️", target: null,
      desc: "Draft and revise your personal statement. Available from June before senior year.",
      ok: (c) => c.month >= 10 && c.month <= 16,
      run(c) { c.essay = clamp(c.essay + 0.15 + c.player.attrs.wrt / 450, 0, 1); c.energy -= 4; return `Essay quality: ${Math.round(c.essay * 100)}%.`; }
    },
    rest: {
      label: "Rest & hang out", icon: "🛋️", target: null,
      desc: "Sleep, friends, family. Restores energy so you play and study better.",
      ok: () => true,
      run(c) { c.energy += 30; return "You recharged."; }
    }
  };

  // Actions you can take this month. One that needs a school only shows if some school qualifies.
  function available(c) {
    const hasTarget = (a) => !a.target || a.target === "athletic" || a.target === "academic" || targetsFor(c, a.target).length > 0;
    return Object.entries(ACTIONS).filter(([, a]) => a.ok(c) && hasTarget(a)).map(([id, a]) => ({ id, ...a }));
  }

  // Schools you can pick as a target for an action.
  function targetsFor(c, type) {
    const sp = isAthlete(c) ? primary(c).sport : null;
    let ids = c.board.slice();
    if (type === "school-sport") ids = ids.filter((id) => CG.Recruiting.sponsors(CG.UI.schoolById(id), sp, c.player.gender));
    if (type === "school-official") {
      ids = ids.filter((id) => {
        const b = CG.Recruiting.bestSport(c, id);
        return !c.officialVisits.includes(id) && (CG.Recruiting.offersFrom(c, id).length || (b && b.interest >= 55));
      });
    }
    return ids;
  }

  function defaultTarget(c, type) {
    const a = c.player.attrs;
    if (type === "athletic") {
      const w = isAthlete(c) ? CG.SPORTS[primary(c).sport].weights : { spd: 1, str: 1, agi: 1, end: 1, exp: 1, crd: 1 };
      return Object.keys(CG.ATTRS.athletic).filter((k) => w[k] > 0).sort((x, y) => (a[x] - w[x] * 6) - (a[y] - w[y] * 6))[0];
    }
    if (type === "academic") return Object.keys(CG.ATTRS.academic).sort((x, y) => a[x] - a[y])[0];
    return targetsFor(c, type)[0] || null;
  }

  // Simulate the current month. Returns a recap for the UI.
  function advance(c) {
    const ctx = { exposure: {}, boosts: {} };
    const info = cal(c);
    const recap = { month: c.month, label: `${info.month} ${info.year}`, grade: info.grade, lines: [], games: [], offers: [], pulled: [], decisions: [], apps: [] };

    // 1. Your actions. Some only count once a month, and you can't take two official visits to one school.
    const done = new Set();
    for (const act of c.actions) {
      const a = ACTIONS[act.id];
      if (!a || !a.ok(c)) continue;
      if (a.once && done.has(act.id)) continue;
      if (act.id === "official" && c.officialVisits.includes(act.target)) continue;
      done.add(act.id);
      recap.lines.push({ icon: a.icon, text: a.run(c, act.target, ctx) });
    }
    c.player.attrs = Object.fromEntries(Object.entries(c.player.attrs).map(([k, v]) => [k, clamp(v, CG.ATTR_MIN, CG.ATTR_MAX)]));

    // 2. Games.
    const wasInjured = c.injury > 0;
    for (const s of sportsInSeason(c)) {
      if (c.injury > 0) { recap.lines.push({ icon: "🩼", text: `You sat out ${CG.SPORTS[s.sport].name} while injured.` }); continue; }
      const res = CG.Season.simMonth(c, s, c.month);
      ctx.exposure[s.sport] = (ctx.exposure[s.sport] || 0) + 0.6 + 2.2 * Math.max(0, res.q - 0.7);
      c.energy -= 10;
      recap.games.push(res);
      if (res.games.some((g) => g.injured)) recap.lines.push({ icon: "🚑", text: `You got hurt playing ${CG.SPORTS[s.sport].name}. Out about ${c.injury} month${c.injury > 1 ? "s" : ""}.` });
    }
    if (wasInjured) c.injury = Math.max(0, c.injury - 1);

    // 3. Natural growth: you're still getting bigger, faster, stronger.
    for (const k of Object.keys(CG.ATTRS.athletic)) if (R() < 0.12 && c.player.attrs[k] < 90) c.player.attrs[k]++;

    // 4. Recruiting.
    if (isAthlete(c)) {
      const ev = CG.Recruiting.monthUpdate(c, ctx.exposure, ctx.boosts);
      for (const e of ev) {
        if (e.type === "offer") recap.offers.push(e.offer);
        else if (e.type === "upgrade") (recap.upgrades ||= []).push(e.offer);
        else if (e.type === "expired") (recap.expired ||= []).push(e.offer);
        else recap.pulled.push(e.offer);
      }
    }

    // 5. Report cards.
    if ([4, 9, 16].includes(c.month)) {
      const g = CG.Academics.semester(c);
      recap.lines.push({ icon: "📄", text: `Report card: ${g.toFixed(2)} this semester. Cumulative GPA ${c.gpa.toFixed(2)}.` });
      if (c.month === 16 && isAthlete(c)) {
        for (const o of CG.Recruiting.gradeCheck(c)) recap.pulled.push(o);
      }
    }

    // 6. Applications calendar.
    for (const e of CG.Academics.calendar(c)) (e.type === "decision" ? recap.decisions : recap.apps).push(e);

    // 7. Signing day?
    const signable = CG.Recruiting.signable(c);
    if (signable.length) {
      const national = c.month === CG.KEY_DATES.nationalSigning, late = CG.Recruiting.lateSigning(c.month);
      // After Signing Day, only a new offer brings the signing screen back (you can also sign from the Offers tab).
      if (!late || signable.some((o) => o.month === c.month)) c.pending = { type: "signing", month: c.month, national, late };
    }

    // 8. Reminders for next month.
    const next = c.month + 1;
    if (next === CG.KEY_DATES.counselor) CG.Recruiting.addInbox(c, { kind: "info", title: "Your counselor wants to meet", body: "Senior year is here. Open the Counselor tab to build your college list." });
    if (next === CG.KEY_DATES.earlyDeadline) CG.Recruiting.addInbox(c, { kind: "info", title: "Early deadlines: November 1", body: "ED and EA applications on your list go out at the end of October." });
    if (next === CG.KEY_DATES.regularDeadline) CG.Recruiting.addInbox(c, { kind: "info", title: "Regular deadlines: January 1", body: "Every application still on your list goes out at the end of December." });
    // One reminder, even if two of your sports share the signing month.
    const signNext = c.player.sports.some((s) => CG.Recruiting.signingMonths(s.sport).includes(next));
    if (signNext && !c.signed && c.offers.some((o) => o.status === "active" && o.kind !== "walkon"))
      CG.Recruiting.addInbox(c, { kind: "info", title: next === CG.KEY_DATES.nationalSigning ? "National Signing Day is this month" : "Early signing period is this month", body: "If you're ready, you can sign with a school that offered you." });

    c.energy = clamp(c.energy + 18, 0, 100);
    c.actions = [];
    recap.energy = c.energy;
    recap.gpa = c.gpa;
    c.history.push({ month: recap.month, label: recap.label, lines: recap.lines.map((l) => l.text), offers: recap.offers.length });

    if (c.month >= CG.KEY_DATES.decisionDay) {
      c.pending = { type: "decision" };
    } else {
      c.month++;
    }
    return recap;
  }

  return { create, ACTIONS, available, targetsFor, defaultTarget, advance, slots, sportsInSeason, inSeason, isAthlete, primary, cal };
})();
