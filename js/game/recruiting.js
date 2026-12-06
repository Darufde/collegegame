// Recruiting: which schools want you, for which sport, and when they offer.
// Only schools that actually sponsor a sport for your gender (EADA data) can recruit you for it.
window.CG = window.CG || {};

CG.Recruiting = (function () {
  const R = () => Math.random();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function team(school, sport, gender) {
    return (school.teams && school.teams[gender] && school.teams[gender][sport]) || null;
  }
  function sponsors(school, sport, gender) { return !!team(school, sport, gender); }
  function strength(school, sport, gender) { const t = team(school, sport, gender); return t ? t[0] : 0; }

  // The rating a program needs to offer you. Top budgets want 80+, the smallest D1 programs ~40,
  // D2 programs (strength 5-40 on the same scale) about 33-50, D3 programs (3-30) about 31-45.
  function need(school, sport, gender) { return 30 + 0.5 * strength(school, sport, gender); }
  const division = (school) => CG.divisionOf(school);

  function effRating(career, sport) {
    return CG.sportRating(career.player.attrs, sport) + CG.Season.production(career, sport);
  }
  function fit(career, school, sport) {
    return effRating(career, sport) - need(school, sport, career.player.gender);
  }

  const isIvy = (s) => s.confShort === "Ivy";
  const isAcademy = (s) => ["2005", "349", "2426"].includes(s.id);

  // Schools with high admissions standards can only recruit athletes who clear an academic bar.
  function academicFloor(school) {
    if (isIvy(school)) return { gpa: 3.5, sat: 1350, why: "Ivy League academic index" };
    const ar = school.admitRate == null ? 1 : school.admitRate;
    if (isAcademy(school)) return { gpa: 3.3, sat: 1200, why: "service academy admission" };
    if (ar < 0.15) return { gpa: 3.4, sat: 1250, why: "elite admissions" };
    if (ar < 0.35) return { gpa: 3.0, sat: 1100, why: "selective admissions" };
    // Everyone else will recruit a great athlete with bad grades and hope they qualify (grades are checked at signing).
    return { gpa: 0, sat: 0, why: "" };
  }
  function meetsFloor(career, school) {
    const f = academicFloor(school);
    const sat = career.satBest || CG.Academics.projectedSAT(career);
    return career.gpa >= f.gpa && sat >= f.sat;
  }

  function proximity(career, school) {
    const p = career.player;
    let b = 0;
    if (school.state === p.hsState) b += 10;
    else if (CG.regionOf(school.state) === CG.regionOf(p.hsState)) b += 4;
    if (school.state === p.parent1State || school.state === p.parent2State) b += 4;
    if (p.legacy === school.id) b += 6;
    // D2 programs have small travel budgets and recruit mostly in their own region; D3 staffs even more so.
    const near = CG.regionOf(school.state) === CG.regionOf(p.hsState), div = division(school);
    if (div === "D2") b = b * 1.5 - (near ? 0 : 6);
    if (div === "D3") b = b * 1.7 - (near ? 0 : 9);
    return b;
  }

  // How badly a program needs your position in this recruiting class (0.4 = they're set, 1.6 = top need).
  // Rolled once per school and sport, so it stays the same all career.
  function rosterNeed(career, sport, id) {
    const n = ((career.needs ||= {})[sport] ||= {});
    if (n[id] == null) n[id] = Math.round((0.4 + 1.2 * R()) * 10) / 10;
    return n[id];
  }
  function needLabel(v) { return v >= 1.25 ? "High" : v >= 0.8 ? "Medium" : "Low"; }

  // How fast a program warms up to you. Programs at or a bit below your level get excited fastest;
  // ones far below like you just as much but know they're unlikely to land you.
  function fitFactor(f) {
    if (f > 16) return Math.max(0.5, 1.1 - (f - 16) / 20);
    if (f > 8) return 1.6 - (f - 8) / 16;
    if (f >= 0) return 1.6;
    if (f >= -6) return 0.6 + (f + 6) / 10;
    if (f >= -12) return 0.1;
    return -0.5;
  }

  // Starting interest at the beginning of junior year.
  function init(career) {
    career.interest = {};
    for (const s of career.player.sports) {
      const map = (career.interest[s.sport] = {});
      for (const school of window.SCHOOLS) {
        if (!sponsors(school, s.sport, career.player.gender)) continue;
        const f = fit(career, school, s.sport);
        map[school.id] = Math.round(clamp(12 + f * 1.5 + proximity(career, school) + R() * 8, 0, 45));
      }
    }
  }

  // Best sport (by interest) a school has in you.
  function bestSport(career, schoolId) {
    let best = null;
    for (const sport in career.interest) {
      const v = career.interest[sport][schoolId];
      if (v != null && (!best || v > best.interest)) best = { sport, interest: v };
    }
    return best;
  }

  function offersFrom(career, schoolId) {
    return career.offers.filter((o) => o.schoolId === schoolId && o.status === "active");
  }

  // Head-count sports give full rides; the rest split an "equivalency" budget into partial scholarships.
  // In D1 that's FBS football, basketball, and women's volleyball, gymnastics and tennis. Every D2 sport is
  // equivalency. D3 gives no athletic scholarships at all.
  function headcount(school, sport, gender) {
    if (division(school) !== "D1") return false;
    if (sport === "football") return school.footballLevel === "FBS";
    if (sport === "basketball") return true;
    return gender === "F" && ["volleyball", "gymnastics", "tennis"].includes(sport);
  }

  function scholarshipLabel(pct) { return pct >= 1 ? "Full scholarship" : `${Math.round(pct * 100)}% scholarship`; }

  function offerKind(career, school, sport, f) {
    if (isIvy(school)) return { kind: "support", label: "Admissions support (Ivies don't give athletic scholarships)", pct: 0 };
    if (isAcademy(school)) return { kind: "appointment", label: "Appointment support (tuition-free + service commitment)", pct: 1 };
    // Division III: no athletic aid. The coach offers a roster spot and backs your application.
    if (division(school) === "D3") return { kind: "d3", label: "Roster spot + admissions support", pct: 0 };
    const g = career.player.gender;
    if (headcount(school, sport, g)) return { kind: "scholarship", label: "Full scholarship", pct: 1 };
    // Better fits and richer programs get more of the pie. D2 budgets are thin: full rides are rare.
    // Since the 2025 House settlement, schools that share revenue with athletes have roster limits instead
    // of scholarship limits, so big-conference programs can fund much more of an equivalency roster.
    const st = strength(school, sport, g), jitter = (R() - 0.5) * 0.1;
    const t = CG.Programs.tier(school, sport), settle = t === "Power" ? 0.15 : t === "G5" || t === "Mid" ? 0.05 : 0;
    const raw = division(school) === "D2"
      ? 0.12 + Math.max(0, f + 6) / 30 * 0.55 + st / 200 + jitter
      : 0.3 + Math.max(0, f + 6) / 24 * 0.6 + st / 400 + settle + jitter;
    const pct = clamp(Math.round(raw * 20) / 20, division(school) === "D2" ? 0.1 : 0.25, 1);
    return { kind: "scholarship", label: scholarshipLabel(pct), pct };
  }

  function isCommittedTo(career, o) {
    const c = career.committed;
    return !!c && c.schoolId === o.schoolId && c.sport === o.sport;
  }

  // Some offers come with strings attached: you can't commit until you've done what the staff asks.
  function offerCondition(career, school, sport, f, k) {
    const month = career.month, st = strength(school, sport, career.player.gender);
    const ar = school.admitRate == null ? 1 : school.admitRate;
    // Selective D3s and the Ivies want an early application they can push through admissions.
    if (k.kind === "d3" || k.kind === "support") {
      if (month > CG.KEY_DATES.earlyDeadline || (k.kind === "d3" && ar >= 0.5)) return null;
      return R() < (ar < 0.25 ? 0.85 : 0.5) ? { type: "early", plan: k.kind === "d3" ? "ED" : "early" } : null;
    }
    if (k.kind !== "scholarship") return null;
    // Academic schools: hit their test target before they'll take your commitment.
    const floor = academicFloor(school);
    if (floor.sat && month <= 16) {
      const target = Math.round((floor.sat + 60) / 10) * 10;
      if ((career.satBest || 0) < target && R() < 0.6) return { type: "sat", sat: target };
    }
    // Early offers from big programs to prospects they haven't seen in person.
    if (division(school) === "D1" && st >= 45 && month < 11 && f < 10 && R() < 0.4) return { type: "camp" };
    // Borderline prospects: "We want to see your senior season."
    if (month < 12 && f < 3 && R() < 0.3) return { type: "senior", f: Math.round(f * 10) / 10 };
    return null;
  }

  function makeOffer(career, school, sport, f, events, faceToFace) {
    const month = career.month;
    const k = offerKind(career, school, sport, f);
    const offer = { schoolId: school.id, sport, month, status: "active", f0: Math.round(f * 10) / 10, ...k };
    offer.nil = k.kind === "appointment" ? 0 : CG.Programs.nilValue(career, school, sport);
    const cond = faceToFace ? null : offerCondition(career, school, sport, f, k);
    if (cond) offer.cond = cond;
    // Programs with less pull often want an answer fast ("exploding" offers).
    const st = strength(school, sport, career.player.gender);
    if (k.kind === "scholarship" && !cond && R() < (st < 45 ? 0.2 : 0.06)) {
      offer.expires = Math.min(month + 2 + Math.floor(R() * 3), CG.KEY_DATES.nationalSigning);
    }
    career.offers.push(offer);
    events.push({ type: "offer", offer });
    const by = offer.expires != null ? ` They want an answer by ${CG.CALENDAR[offer.expires].month} ${CG.CALENDAR[offer.expires].year}.` : "";
    const strings = cond ? ` One catch: ${condText(career, offer).toLowerCase()} before they'll take your commitment.` : "";
    addInbox(career, { from: school.id, kind: "offer", title: `Offer from ${school.name}!`,
      body: k.kind === "d3"
        ? `${school.name} ${CG.SPORTS[sport].name} offered you a roster spot. Division III schools don't give athletic scholarships: the coach will support your application, and your aid comes from merit and need-based aid. Apply on the Counselor tab.${strings}`
        : `${school.name} ${CG.SPORTS[sport].name} has offered you: ${k.label}${offer.nil ? `, plus about ${CG.fmtMoney(offer.nil)}/yr in NIL` : ""}.${by}${strings}` });
    return offer;
  }
  // An offer made face to face (on a visit, by a coach you followed, by a collective): no strings.
  function offerNow(career, school, sport) {
    return makeOffer(career, school, sport, fit(career, school, sport), [], true);
  }

  // ---- Conditional offers ----
  const committable = (o) => !o.cond || !!o.cond.met;
  function earlyApp(career, o) {
    return career.apps.find((a) => a.schoolId === o.schoolId && a.status !== "withdrawn" && (o.cond.plan === "ED" ? a.plan === "ED" || a.origPlan === "ED" : ["ED", "EA"].includes(a.plan) || ["ED", "EA"].includes(a.origPlan)));
  }
  function condText(career, o) {
    const c = o.cond;
    if (!c) return "";
    if (c.type === "early") return c.plan === "ED" ? "Apply Early Decision so the coach can support you" : "Apply early (ED or EA) so the coach can support you";
    if (c.type === "sat") return `Score ${c.sat}+ on the SAT (your best: ${career.satBest || "none yet"})`;
    if (c.type === "camp") return "Come to their camp or take an official visit so the staff sees you in person";
    if (c.type === "senior") return "Show them your senior season first";
    return "";
  }
  // Check a condition. Returns "met", "pulled" or null (still waiting).
  function checkCond(career, o) {
    const c = o.cond, m = career.month, school = CG.UI.schoolById(o.schoolId);
    if (!c || c.met) return null;
    if (c.type === "early") {
      if (earlyApp(career, o)) return "met";
      // Missed the early round: the coach can still back you in Regular Decision, with less pull.
      if (m > CG.KEY_DATES.earlyDeadline) { c.late = true; return "met"; }
      return null;
    }
    if (c.type === "sat") {
      if ((career.satBest || 0) >= c.sat) return "met";
      return m > 16 ? "pulled" : null; // the last SAT date has passed
    }
    if (c.type === "camp") {
      if ((career.camps || []).includes(o.schoolId) || career.officialVisits.includes(o.schoolId)) return "met";
      // By senior fall they've seen your tape either way.
      if (m >= 14) return fit(career, school, o.sport) >= 0 ? "met" : "pulled";
      return null;
    }
    if (c.type === "senior") {
      if (m < 14) return null;
      return fit(career, school, o.sport) >= c.f - 1 ? "met" : "pulled";
    }
    return null;
  }

  // ---- Asking for more ----
  // You can ask once per offer: for a bigger scholarship if it's partial, or more NIL if it's a full ride.
  function canAsk(career, o) {
    if (career.signed || o.status !== "active" || o.asked != null || o.kind !== "scholarship") return null;
    if (o.pct < 1) return "money";
    if (CG.Programs.nilOf(career, o) > 0) return "nil";
    return null;
  }
  const round20 = (v) => Math.round(v * 20) / 20;
  function askMore(career, o) {
    const what = canAsk(career, o);
    if (!what) return null;
    o.asked = career.month;
    const s = CG.UI.schoolById(o.schoolId), g = career.player.gender, st = strength(s, o.sport, g);
    const map = career.interest[o.sport] || {}, interest = map[s.id] || 0, need = rosterNeed(career, o.sport, s.id);
    const value = (x) => (what === "money" ? x.pct : CG.Programs.nilOf(career, x));
    // Leverage: a better deal from a program at least close to this one's level.
    const peers = career.offers.filter((x) => x !== o && x.status === "active" && x.kind === "scholarship" && strength(CG.UI.schoolById(x.schoolId), x.sport, g) >= st - 10);
    const best = peers.sort((a, b) => value(b) - value(a))[0];
    const cur = value(o), lev = best && value(best) > cur ? best : null;
    // Equivalency budgets are tight, tighter at smaller programs: even a staff that loves you often can't move.
    const p = clamp(0.1 + (lev ? 0.25 : 0) + (interest - 70) / 120 + (need - 1) * 0.25 + Math.max(0, fit(career, s, o.sport)) / 80 - (1 - st / 100) * 0.2, 0.05, 0.75);
    const levName = lev ? CG.UI.schoolById(lev.schoolId).name : "";
    if (R() < p) {
      if (what === "money") {
        const was = o.pct;
        o.pct = clamp(round20(Math.max(o.pct + 0.05 + R() * 0.1, lev ? Math.min(lev.pct, o.pct + 0.25) : 0)), 0, 1);
        o.label = scholarshipLabel(o.pct);
        addInbox(career, { from: s.id, kind: "offer", title: `${s.name} raised your offer`, body: `${Math.round(was * 100)}% is now ${o.label.toLowerCase()}.` });
        return { ok: true, text: `${lev ? `You told them about ${levName}'s offer. ` : ""}Coach went to bat with the athletic director and called back the same night: ${Math.round(was * 100)}% becomes ${o.label.toLowerCase()}.` };
      }
      const was = cur;
      o.nil = CG.Programs.roundMoney(Math.min(cur * 1.6, Math.max(cur * (1.1 + R() * 0.1), lev ? value(lev) * (0.9 + R() * 0.1) : 0)));
      addInbox(career, { from: s.id, kind: "offer", title: `${s.name} raised its NIL number`, body: `About ${CG.fmtMoney(o.nil)} a year now, up from ${CG.fmtMoney(was)}.` });
      return { ok: true, text: `${lev ? `You showed them ${levName}'s number. ` : ""}The collective made some calls: about ${CG.fmtMoney(o.nil)} a year, up from ${CG.fmtMoney(was)}.` };
    }
    // No: most staffs hold firm; now and then one takes the ask badly.
    if (R() < (interest < 60 ? 0.4 : 0.15)) {
      map[s.id] = Math.max(0, interest - 6);
      return { ok: false, text: `"We think the offer speaks for itself." The staff wasn't thrilled you asked.`, cold: true };
    }
    return { ok: false, text: `"That's the best we can do${what === "money" ? " with our budget" : ""}." The offer stays where it is.` };
  }

  function addInbox(career, msg) {
    career.inbox.unshift(Object.assign({ month: career.month, read: false }, msg));
  }

  // exposure: {sport: number} broad visibility this month; boosts: {sport: {schoolId: amount}} targeted.
  function monthUpdate(career, exposure, boosts) {
    const events = [];
    const p = career.player;
    const month = career.month;
    let offersThisMonth = 0;
    const committedTo = career.committed && CG.UI.schoolById(career.committed.schoolId);
    for (const sport in career.interest) {
      // How many offers a prospect like you ends up with, roughly: 1-star ~3, 3-star ~14, 5-star ~40.
      // Once you're near that, fewer of the schools that like you pull the trigger.
      const stars = CG.Rankings.player(career, sport).stars;
      const target = [0, 3, 7, 14, 25, 40][stars];
      const got = career.offers.filter((o) => o.sport === sport && o.kind !== "walkon" && o.kind !== "d3").length;
      const room = clamp(1 - got / target, 0.004, 1);
      // D3 staffs recruit their own pool: plenty of roster spots for 1-3 star prospects, few for blue-chippers.
      const gotD3 = career.offers.filter((o) => o.sport === sport && o.kind === "d3").length;
      const roomD3 = clamp(1 - gotD3 / [1, 6, 8, 5, 2, 1][stars], 0.004, 1);
      const cap = 1 + Math.floor(stars / 2);
      const map = career.interest[sport];
      const ex = exposure[sport] || 0;
      const bs = (boosts[sport]) || {};
      // A fresh order every month, so the monthly cap doesn't always go to the same (alphabetically first) schools.
      const ids = Object.keys(map);
      for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
      for (const id of ids) {
        const school = CG.UI.schoolById(id);
        const f = fit(career, school, sport);
        let d = ex * 4 * fitFactor(f) + (bs[id] || 0) * (f > -12 ? 1 : 0.3);
        if (career.board.includes(id) && f > -8) d += 1;
        if (!ex && !bs[id]) d -= 0.6;
        d += (R() - 0.5) * 2;
        let v = clamp(map[id] + d, 0, 100);
        if (!meetsFloor(career, school)) v = Math.min(v, 45);
        map[id] = Math.round(v * 10) / 10;

        // Offers (none once you've signed, or in the last month before Decision Day).
        if (career.signed || month >= CG.KEY_DATES.decisionDay) continue;
        const already = career.offers.some((o) => o.schoolId === id && o.sport === sport);
        if (already || offersThisMonth >= cap) continue;
        // D1 staffs offer early; D2 staffs mostly wait to see who D1 passes on, then move the summer before senior year.
        // D3 staffs recruit around the application calendar: summer before senior year into the fall.
        const div = division(school);
        const open = div === "D3" ? month >= 10 || f >= 12 : div === "D2" ? month >= 9 || f >= 8 : month >= 4 || f >= 6;
        if (map[id] >= 72 && f >= -4 && open && meetsFloor(career, school)) {
          let prob = (0.25 + (map[id] - 72) / 60) * rosterNeed(career, sport, id) * (div === "D3" ? roomD3 : room);
          // Programs far below your level rarely spend an offer on someone they can't land.
          if (f > 12) prob *= Math.max(0.01, Math.exp(-(f - 12) / 4));
          if (committedTo) {
            // Programs at or below your commitment's level back off; bigger ones may try to flip you.
            if (strength(school, sport, p.gender) <= strength(committedTo, career.committed.sport, p.gender) + 5) continue;
            prob *= 0.4;
          }
          if (R() < prob) { makeOffer(career, school, sport, f, events); offersThisMonth++; }
        } else if (map[id] >= 65 && f >= -10 && f < -4 && month >= 9 && !committedTo && div !== "D3"
          // Roster limits since the House settlement squeezed walk-on spots at big-conference programs.
          && R() < 0.08 * rosterNeed(career, sport, id) * (CG.Programs.tier(school, sport) === "Power" ? 0.4 : 1)) {
          const d2 = div === "D2";
          const offer = { schoolId: id, sport, month, status: "active", kind: "walkon", label: d2 ? "Roster spot (no athletic aid)" : "Preferred walk-on spot", pct: 0 };
          career.offers.push(offer);
          offersThisMonth++;
          events.push({ type: "offer", offer });
          addInbox(career, { from: id, kind: "offer", title: `${school.name} wants you to walk on`,
            body: `${school.name} ${CG.SPORTS[sport].name} offered you a ${d2 ? "roster spot" : "preferred walk-on spot"}: a guaranteed place on the team, no scholarship.` });
        }
      }
    }

    // Offers with conditions: cleared, or pulled when you didn't meet them.
    if (!career.signed) {
      for (const o of career.offers) {
        if (o.status !== "active" || !o.cond || o.cond.met) continue;
        const res = checkCond(career, o), school = CG.UI.schoolById(o.schoolId);
        if (res === "met") {
          o.cond.met = month;
          events.push({ type: "cleared", offer: o });
          addInbox(career, { from: o.schoolId, kind: "offer", title: `${school.name}: you're committable`,
            body: o.cond.late ? `You didn't apply early, but Coach will still support your application in Regular Decision. It just carries less weight.` : `${school.name}'s staff cleared your offer. You can commit whenever you're ready.` });
        } else if (res === "pulled") {
          o.status = "pulled";
          if (isCommittedTo(career, o)) career.committed = null;
          events.push({ type: "pulled", offer: o });
          addInbox(career, { from: o.schoolId, kind: "bad", title: `${school.name} moved on`, body: `You didn't meet the condition on their offer (${condText(career, o).toLowerCase()}), so they gave the spot to someone else.` });
        }
      }
    }

    // Offers already out: deadlines, upgrades, and re-evaluations.
    if (!career.signed) {
      for (const o of career.offers) {
        if (o.status !== "active" || o.month === month) continue;
        const school = CG.UI.schoolById(o.schoolId);
        const mine = isCommittedTo(career, o);
        if (o.expires != null && !mine) {
          if (month >= o.expires) {
            o.status = "expired";
            events.push({ type: "expired", offer: o });
            addInbox(career, { from: o.schoolId, kind: "bad", title: `${school.name}'s offer expired`,
              body: `You didn't commit by their deadline, so ${school.name} moved on to other recruits.` });
            continue;
          }
          if (month + 1 === o.expires) addInbox(career, { from: o.schoolId, kind: "info", title: `${school.name} needs an answer`,
            body: `Their offer expires at the end of ${CG.CALENDAR[o.expires].month}. Commit on the Offers tab to keep it.` });
        }
        if (o.f0 == null) continue;
        const f = fit(career, school, o.sport);
        if (o.kind === "scholarship" && o.pct < 1 && f >= o.f0 + 4 && R() < 0.2) {
          // You got better: partial offers can grow.
          const was = o.pct;
          o.pct = Math.min(1, Math.round((o.pct + 0.1 + R() * 0.15) * 20) / 20);
          o.label = scholarshipLabel(o.pct);
          o.f0 = Math.round(f * 10) / 10;
          o.nil = Math.max(CG.Programs.nilOf(career, o), CG.Programs.nilValue(career, school, o.sport));
          events.push({ type: "upgrade", offer: o, was });
          addInbox(career, { from: o.schoolId, kind: "offer", title: `${school.name} upgraded your offer`,
            body: `After your recent play, ${school.name} raised its offer from ${Math.round(was * 100)}% to ${o.label.toLowerCase()}.` });
        } else if (f < o.f0 - 8 && R() < 0.15) {
          // You fell off: a staff can re-evaluate, even with a verbal commitment.
          o.status = "pulled";
          if (mine) career.committed = null;
          events.push({ type: "pulled", offer: o });
          addInbox(career, { from: o.schoolId, kind: "bad", title: `${school.name} re-evaluated`,
            body: `${school.name} pulled its offer after watching your recent tape.` });
        }
      }
    }

    // Senior year: schools fill rosters, so uncommitted offers can disappear.
    if (month >= 12 && !career.signed) {
      for (const o of career.offers) {
        if (o.status !== "active") continue;
        if (career.committed && career.committed.schoolId === o.schoolId && career.committed.sport === o.sport) continue;
        const school = CG.UI.schoolById(o.schoolId);
        if (month - o.month >= 4 && R() < 0.008 + strength(school, o.sport, p.gender) / 5000) {
          o.status = "pulled";
          events.push({ type: "pulled", offer: o });
          addInbox(career, { from: o.schoolId, kind: "bad", title: `${school.name} filled your spot`,
            body: `${school.name} got a commitment at your position and pulled its offer.` });
        }
      }
    }

    // Coach messages from schools on your board that are warming up.
    if (R() < 0.6) {
      const warm = career.board.map((id) => ({ id, b: bestSport(career, id) }))
        .filter((x) => x.b && x.b.interest >= 45 && !offersFrom(career, x.id).length);
      if (warm.length) {
        const pick = warm[Math.floor(R() * warm.length)];
        const school = CG.UI.schoolById(pick.id);
        const lines = ["Coach called to say they love your film.", "You got a handwritten letter from the head coach.",
          "An assistant coach came to watch you practice.", "The staff invited you to their junior day.",
          "The position coach followed you on social media.", "Coach says you're high on their board."];
        addInbox(career, { from: pick.id, kind: "coach", title: `${school.name} is interested`,
          body: lines[Math.floor(R() * lines.length)] });
      }
    }
    return events;
  }

  // NCAA core-GPA minimums: 2.3 to compete as a D1 freshman, 2.2 in D2. Under 2.0 is a non-qualifier in both.
  // Division III has no NCAA minimum: getting admitted is what counts.
  function minGPA(school) { const d = division(school); return d === "D3" ? 0 : d === "D2" ? 2.2 : 2.3; }

  // Grades can cost you offers before signing.
  function gradeCheck(career) {
    if (career.signed) return [];
    const out = [];
    for (const o of career.offers) {
      const school = CG.UI.schoolById(o.schoolId);
      const min = minGPA(school);
      if (!min || career.gpa >= min || o.status !== "active" || o.kind === "walkon") continue;
      if (R() < (career.gpa < 2.0 ? 0.55 : 0.2)) {
        o.status = "pulled";
        if (isCommittedTo(career, o)) career.committed = null;
        out.push(o);
        addInbox(career, { from: o.schoolId, kind: "bad", title: `${school.name} pulled your offer`,
          body: `Your GPA (${career.gpa.toFixed(2)}) is below the NCAA's ${min.toFixed(1)} ${division(school)} minimum.` });
      }
    }
    return out;
  }

  function commit(career, offer) {
    if (!committable(offer)) return false;
    career.committed = { schoolId: offer.schoolId, sport: offer.sport, month: career.month };
    delete offer.expires; // a commitment answers the deadline
    addInbox(career, { from: offer.schoolId, kind: "commit", title: `You committed to ${CG.UI.schoolById(offer.schoolId).name}!`,
      body: offer.kind === "d3" ? "Your commitment is public. In Division III you still have to apply and get in: the coach will back your application." : "Your verbal commitment is public. It's not binding until you sign." });
    return true;
  }

  function decommit(career) {
    const c = career.committed;
    if (!c) return;
    career.interest[c.sport][c.schoolId] = Math.max(0, career.interest[c.sport][c.schoolId] - 30);
    addInbox(career, { from: c.schoolId, kind: "bad", title: `You decommitted from ${CG.UI.schoolById(c.schoolId).name}`, body: "The staff is disappointed." });
    career.committed = null;
  }

  function signingMonths(sport) {
    return sport === "football" ? [CG.KEY_DATES.earlySigningFootball, CG.KEY_DATES.nationalSigning]
      : [CG.KEY_DATES.earlySigning, CG.KEY_DATES.nationalSigning];
  }

  // After National Signing Day the regular signing period stays open through April.
  const lateSigning = (month) => month > CG.KEY_DATES.nationalSigning && month <= CG.KEY_DATES.decisionDay;

  const admitted = (career, id) => career.apps.some((a) => a.schoolId === id && a.status === "accepted");
  // Is this a month where you can sign? Returns the signable offers. Letters of intent and aid agreements
  // go in the signing periods; a D3 commitment form can be signed any time once you're admitted.
  function signable(career) {
    if (career.signed) return [];
    return career.offers.filter((o) => o.status === "active" && o.kind !== "walkon" && committable(o)
      && (o.kind === "d3" ? admitted(career, o.schoolId) && career.month <= CG.KEY_DATES.decisionDay
        : signingMonths(o.sport).includes(career.month) || lateSigning(career.month)));
  }

  function sign(career, offer) {
    career.signed = { schoolId: offer.schoolId, sport: offer.sport, month: career.month, label: offer.label, pct: offer.pct, kind: offer.kind, nil: CG.Programs.nilOf(career, offer) };
    career.committed = { schoolId: offer.schoolId, sport: offer.sport, month: career.month };
    for (const o of career.offers) if (o !== offer && o.status === "active") o.status = "declined";
    offer.status = "signed";
    addInbox(career, { from: offer.schoolId, kind: "commit", title: `Signed with ${CG.UI.schoolById(offer.schoolId).name}!`, body: "It's official. Welcome to the family." });
  }

  // Your starting Top 25.
  function defaultBoard(career) {
    const p = career.player;
    let scored;
    if (p.sports.length) {
      const primary = (p.sports.find((s) => s.primary) || p.sports[0]).sport;
      scored = Object.keys(career.interest[primary] || {}).map((id) => {
        const school = CG.UI.schoolById(id);
        const f = fit(career, school, primary);
        return { id, score: career.interest[primary][id] - Math.abs(f + 2) * 0.8 + proximity(career, school) };
      });
    } else {
      scored = window.SCHOOLS.map((s) => {
        const chance = CG.Academics.chance(career, s, { plan: "RD", major: p.major });
        return { id: s.id, score: 40 - Math.abs(chance - 0.55) * 60 + proximity(career, s) * 1.5 + (1 - (s.admitRate || 1)) * 10 };
      });
    }
    return scored.sort((a, b) => b.score - a.score).slice(0, 25).map((x) => x.id);
  }

  return { team, sponsors, strength, need, fit, effRating, init, monthUpdate, bestSport, offersFrom, commit, decommit,
    signable, sign, signingMonths, lateSigning, offerNow, defaultBoard, academicFloor, meetsFloor, gradeCheck, addInbox, isIvy, isAcademy, proximity,
    headcount, rosterNeed, needLabel, minGPA, division, committable, condText, canAsk, askMore, admitted };
})();
