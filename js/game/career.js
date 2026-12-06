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
        if (showing > 0.33) CG.Rankings.addBuzz(c, sp, showing > 0.66 ? 1.2 : 0.5); // the scouts were there too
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
        (c.camps ||= []).includes(id) || c.camps.push(id); // a "come to camp" offer condition counts this
        (ctx.boosts[sp] ||= {})[id] = (ctx.boosts[sp][id] || 0) + (great ? 22 : 10);
        if (great) CG.Rankings.addBuzz(c, sp, 0.4);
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
        for (const sp in c.interest) if (c.interest[sp][id] != null) (ctx.boosts[sp] ||= {})[id] = (ctx.boosts[sp][id] || 0) + 10;
        c.energy -= 8;
        // The weekend itself plays out as a story after the recap.
        const b = CG.Recruiting.bestSport(c, id);
        if (b) CG.Stories.queueVisit(c, id, b.sport);
        return `Official visit to ${s.name}: a whole weekend on campus (your choices come after this recap).${visitBacklash(c, id, ctx)}`;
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

  // Taking an official visit somewhere else while you're committed: your school finds out. Most staffs
  // just get nervous; some treat it as a decommitment and move on. Returns text for the recap.
  function visitBacklash(c, id, ctx) {
    const cm = c.committed;
    if (!cm || cm.schoolId === id || c.signed) return "";
    const home = CG.UI.schoolById(cm.schoolId), map = c.interest[cm.sport];
    if (map && map[home.id] != null) map[home.id] = Math.max(0, map[home.id] - 8);
    const o = c.offers.find((x) => x.schoolId === home.id && x.sport === cm.sport && x.status === "active");
    const st = CG.Recruiting.strength(home, cm.sport, c.player.gender);
    const odds = CG.divisionOf(home) === "D3" ? 0.02 : 0.04 + st / 500;
    if (o && R() < odds) {
      o.status = "pulled";
      c.committed = null;
      ctx.pulled.push(o);
      CG.Recruiting.addInbox(c, { from: home.id, kind: "bad", title: `${home.name} moved on`, body: `${home.name}'s staff heard about your visit to ${CG.UI.schoolById(id).name} and pulled your offer. "We need guys who are all in."` });
      return ` ${home.name} found out and pulled your offer.`;
    }
    CG.Recruiting.addInbox(c, { from: home.id, kind: "bad", title: `${home.name} heard about your visit`, body: `Coach called: "Saw you were at ${CG.UI.schoolById(id).name} this weekend. Are we still good?"` });
    return ` ${home.name}'s staff noticed, and they're nervous.`;
  }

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

  // Coaching changes at programs that have offered you (at most one a month). New staffs re-evaluate:
  // a plain offer may be pulled; if it's your commitment, you decide what to do in a story.
  function coachingCarousel(c, recap) {
    if (c.signed) return;
    const seen = new Set(), list = [];
    for (const o of c.offers) {
      const k = o.schoolId + ":" + o.sport;
      if (o.status !== "active" || o.kind === "walkon" || seen.has(k)) continue;
      seen.add(k); list.push(o);
    }
    for (const o of list) {
      const s = CG.UI.schoolById(o.schoolId);
      if (R() >= CG.Programs.changeOdds(c, s, o.sport)) continue;
      const rec = CG.Programs.changeCoach(c, s, o.sport);
      const to = rec.to ? CG.UI.schoolById(rec.to) : null;
      const what = rec.reason === "fired" ? `fired Coach ${rec.prev}` : rec.reason === "left" && to ? `lost Coach ${rec.prev} to ${to.name}` : `saw Coach ${rec.prev} retire`;
      recap.lines.push({ icon: "🔁", text: `Coaching change: ${s.name} ${what}. ${rec.name} is the new head coach.` });
      CG.Recruiting.addInbox(c, { from: s.id, kind: "bad", title: `Coaching change at ${s.name}`, body: `${s.name} ${what}. ${rec.name} takes over.` });
      // The new staff doesn't know you like the old one did.
      const map = c.interest[o.sport];
      if (map && map[s.id] != null) map[s.id] = Math.round(map[s.id] * 0.8 * 10) / 10;
      if (c.committed && c.committed.schoolId === s.id && c.committed.sport === o.sport) {
        CG.Stories.queue(c, { type: "coach", schoolId: s.id, sport: o.sport });
      } else {
        const f = CG.Recruiting.fit(c, s, o.sport), need = CG.Recruiting.rosterNeed(c, o.sport, s.id);
        if (R() > clamp(0.5 + f * 0.03 + (need - 1) * 0.25, 0.2, 0.9)) {
          o.status = "pulled";
          recap.pulled.push(o);
          CG.Recruiting.addInbox(c, { from: s.id, kind: "bad", title: `${s.name}'s new staff pulled your offer`, body: `Coach ${rec.name} is going a different direction at your position.` });
        }
      }
      return;
    }
  }

  // Now and then a bigger program's NIL collective tries to flip a committed recruit.
  function nilPush(c) {
    const cm = c.committed;
    if (!cm || c.signed || c.month < 11 || c.month > 17 || R() > 0.07) return;
    if ((c.stories || []).some((st) => st.type === "collective")) return;
    const stars = CG.Rankings.player(c, cm.sport).stars;
    if (stars < 3) return;
    const g = c.player.gender, mine = CG.UI.schoolById(cm.schoolId), myStr = CG.Recruiting.strength(mine, cm.sport, g);
    const map = c.interest[cm.sport] || {};
    const rivals = Object.keys(map).map((id) => CG.UI.schoolById(id)).filter((s) => s.id !== mine.id && map[s.id] >= 50
      && CG.Recruiting.strength(s, cm.sport, g) > myStr + 6 && CG.Recruiting.meetsFloor(c, s) && CG.Recruiting.fit(c, s, cm.sport) >= -8
      && CG.Programs.nilValue(c, s, cm.sport) > 0);
    if (!rivals.length) return;
    const rival = rivals[Math.floor(R() * rivals.length)];
    const mo = c.offers.find((o) => o.schoolId === mine.id && o.sport === cm.sport && o.status === "active");
    const amount = CG.Programs.roundMoney(Math.max(CG.Programs.nilValue(c, rival, cm.sport) * 1.3, (mo ? CG.Programs.nilOf(c, mo) : 0) * 1.5, 2000));
    CG.Stories.queue(c, { type: "collective", schoolId: rival.id, sport: cm.sport, data: { amount } });
  }

  // Simulate the current month. Returns a recap for the UI.
  function advance(c) {
    const ctx = { exposure: {}, boosts: {}, pulled: [] };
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
    recap.pulled.push(...ctx.pulled);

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

    // 4. Recruiting. Highly ranked prospects get noticed whether they do anything or not.
    if (isAthlete(c)) {
      for (const s of c.player.sports) ctx.exposure[s.sport] = (ctx.exposure[s.sport] || 0) + CG.Rankings.buzzExposure(c, s.sport);
      const ev = CG.Recruiting.monthUpdate(c, ctx.exposure, ctx.boosts);
      for (const e of ev) {
        if (e.type === "offer") recap.offers.push(e.offer);
        else if (e.type === "upgrade") (recap.upgrades ||= []).push(e.offer);
        else if (e.type === "expired") (recap.expired ||= []).push(e.offer);
        else if (e.type === "cleared") (recap.cleared ||= []).push(e.offer);
        else recap.pulled.push(e.offer);
      }
      coachingCarousel(c, recap);
      nilPush(c);
      const news = CG.Rankings.monthly(c);
      for (const n of news) {
        recap.lines.push({ icon: n.up ? "📈" : "📉", text: n.text });
        CG.Recruiting.addInbox(c, { kind: n.up ? "offer" : "bad", title: "Recruiting rankings update", body: n.text });
        // A bump in the rankings is a bump in what you're worth.
        if (n.up && !c.signed) for (const o of c.offers) if (o.status === "active" && o.kind === "scholarship") o.nil = Math.max(CG.Programs.nilOf(c, o), CG.Programs.nilValue(c, CG.UI.schoolById(o.schoolId), o.sport));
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

    // 7. Signing day? Letters of intent go in the signing periods. After Signing Day, only a new offer
    // brings the signing screen back (you can also sign from the Offers tab). A D3 commitment form comes
    // up the month you're admitted.
    const signable = CG.Recruiting.signable(c);
    if (signable.length) {
      const national = c.month === CG.KEY_DATES.nationalSigning, late = CG.Recruiting.lateSigning(c.month);
      const admittedNow = new Set(recap.decisions.filter((d) => d.result === "accepted").map((d) => d.app.schoolId));
      const fresh = signable.some((o) => (o.kind === "d3" ? admittedNow.has(o.schoolId) : late && o.month === c.month));
      if ((!late && signable.some((o) => o.kind !== "d3")) || fresh) c.pending = { type: "signing", month: c.month, national, late };
    }

    // 8. Reminders for next month.
    const next = c.month + 1;
    if (next === CG.KEY_DATES.counselor) CG.Recruiting.addInbox(c, { kind: "info", title: "Your counselor wants to meet", body: "Senior year is here. Open the Counselor tab to build your college list." });
    if (next === CG.KEY_DATES.earlyDeadline) CG.Recruiting.addInbox(c, { kind: "info", title: "Early deadlines: November 1", body: "ED and EA applications on your list go out at the end of October." });
    if (next === CG.KEY_DATES.regularDeadline) CG.Recruiting.addInbox(c, { kind: "info", title: "Regular deadlines: January 1", body: "Every application still on your list goes out at the end of December." });
    // One reminder, even if two of your sports share the signing month.
    const signNext = c.player.sports.some((s) => CG.Recruiting.signingMonths(s.sport).includes(next));
    if (signNext && !c.signed && c.offers.some((o) => o.status === "active" && o.kind !== "walkon" && o.kind !== "d3"))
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
