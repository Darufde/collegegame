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

  // The rating a program needs to offer you. Top budgets want 80+, the smallest D1 programs ~40.
  function need(school, sport, gender) { return 30 + 0.5 * strength(school, sport, gender); }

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
    return b;
  }

  function fitFactor(f) {
    if (f >= 0) return 1 + Math.min(f, 12) / 12;
    if (f >= -6) return 0.5;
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

  function offerKind(school, sport, f) {
    if (isIvy(school)) return { kind: "support", label: "Admissions support (Ivies don't give athletic scholarships)", pct: 0 };
    if (isAcademy(school)) return { kind: "appointment", label: "Appointment support (tuition-free + service commitment)", pct: 1 };
    const full = CG.SPORTS[sport].headcount;
    const pct = full ? 1 : clamp(Math.round((0.35 + (f + 6) / 24) * 20) / 20, 0.25, 1);
    return { kind: "scholarship", label: pct >= 1 ? "Full scholarship" : `${Math.round(pct * 100)}% scholarship`, pct };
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
    for (const sport in career.interest) {
      const map = career.interest[sport];
      const ex = exposure[sport] || 0;
      const bs = (boosts[sport]) || {};
      for (const id in map) {
        const school = CG.UI.schoolById(id);
        const f = fit(career, school, sport);
        let d = ex * 4 * fitFactor(f) + (bs[id] || 0) * (f > -12 ? 1 : 0.3);
        if (career.board.includes(id) && f > -8) d += 1;
        if (!ex && !bs[id]) d -= 0.6;
        d += (R() - 0.5) * 2;
        let v = clamp(map[id] + d, 0, 100);
        if (!meetsFloor(career, school)) v = Math.min(v, 45);
        map[id] = Math.round(v * 10) / 10;

        // Offers.
        if (career.signed) continue;
        const already = career.offers.some((o) => o.schoolId === id && o.sport === sport);
        if (already || offersThisMonth >= 3) continue;
        const early = month >= 4 || f >= 6;
        if (map[id] >= 72 && f >= -4 && early && meetsFloor(career, school)) {
          let prob = 0.25 + (map[id] - 72) / 60;
          if (career.committed) prob *= 0.3;
          if (R() < prob) {
            const k = offerKind(school, sport, f);
            const offer = { schoolId: id, sport, month, status: "active", ...k };
            career.offers.push(offer);
            offersThisMonth++;
            events.push({ type: "offer", offer });
            addInbox(career, { from: id, kind: "offer", title: `Offer from ${school.name}!`,
              body: `${school.name} ${CG.SPORTS[sport].name} has offered you: ${k.label}.` });
          }
        } else if (map[id] >= 65 && f >= -10 && f < -4 && month >= 9 && R() < 0.08) {
          const offer = { schoolId: id, sport, month, status: "active", kind: "walkon", label: "Preferred walk-on spot", pct: 0 };
          career.offers.push(offer);
          offersThisMonth++;
          events.push({ type: "offer", offer });
          addInbox(career, { from: id, kind: "offer", title: `${school.name} wants you to walk on`,
            body: `${school.name} ${CG.SPORTS[sport].name} offered you a preferred walk-on spot: a guaranteed roster spot, no scholarship.` });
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

  // Grades can cost you offers before signing. Under 2.0 is a non-qualifier; 2.0-2.3 is an academic redshirt risk.
  function gradeCheck(career) {
    if (career.gpa >= 2.3 || career.signed) return [];
    const risk = career.gpa < 2.0 ? 0.55 : 0.2;
    const out = [];
    for (const o of career.offers) {
      if (o.status === "active" && o.kind !== "walkon" && R() < risk) {
        o.status = "pulled";
        out.push(o);
        addInbox(career, { from: o.schoolId, kind: "bad", title: `${CG.UI.schoolById(o.schoolId).name} pulled your offer`,
          body: `Your GPA (${career.gpa.toFixed(2)}) is below the NCAA's 2.3 minimum.` });
      }
    }
    return out;
  }

  function commit(career, offer) {
    career.committed = { schoolId: offer.schoolId, sport: offer.sport, month: career.month };
    addInbox(career, { from: offer.schoolId, kind: "commit", title: `You committed to ${CG.UI.schoolById(offer.schoolId).name}!`,
      body: "Your verbal commitment is public. It's not binding until you sign." });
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

  // Is this a month where you can sign? Returns the signable offers.
  function signable(career) {
    if (career.signed) return [];
    return career.offers.filter((o) => o.status === "active" && o.kind !== "walkon" && signingMonths(o.sport).includes(career.month));
  }

  function sign(career, offer) {
    career.signed = { schoolId: offer.schoolId, sport: offer.sport, month: career.month, label: offer.label, pct: offer.pct, kind: offer.kind };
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
    signable, sign, signingMonths, defaultBoard, academicFloor, meetsFloor, gradeCheck, addInbox, isIvy, isAcademy, proximity };
})();
