// Recruiting-service rankings for the player: stars, national, position and state rank, and how they move.
// Your ranking is your rating plus what scouts have seen (production, standout camps and showcases)
// plus the programs that have offered you.
window.CG = window.CG || {};

CG.Rankings = (function () {
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Share of the country's prospects at each football position; other sports split evenly.
  const POS_SHARE = { QB: 0.06, RB: 0.08, WR: 0.14, TE: 0.05, OL: 0.17, DL: 0.13, LB: 0.1, CB: 0.1, S: 0.08, K: 0.015, P: 0.01 };
  // Rough share of the country's prospects from each state (about population).
  const STATE_SHARE = { CA: 11.9, TX: 8.8, FL: 6.5, NY: 6.1, PA: 3.9, IL: 3.8, OH: 3.6, GA: 3.3, NC: 3.2, MI: 3.0, NJ: 2.8, VA: 2.6, WA: 2.3, AZ: 2.2,
    MA: 2.1, TN: 2.1, IN: 2.0, MD: 1.9, MO: 1.9, WI: 1.8, CO: 1.7, MN: 1.7, SC: 1.6, AL: 1.5, LA: 1.4, KY: 1.4, OR: 1.3, OK: 1.2, CT: 1.1,
    UT: 1.0, IA: 1.0, NV: 0.9, AR: 0.9, MS: 0.9, KS: 0.9, NM: 0.6, NE: 0.6, ID: 0.6, WV: 0.5, HI: 0.4, NH: 0.4, ME: 0.4, RI: 0.3, MT: 0.3,
    DE: 0.3, SD: 0.3, ND: 0.2, AK: 0.2, DC: 0.2, VT: 0.2, WY: 0.2 };

  function posShare(sport, pos) {
    if (sport === "football") return POS_SHARE[pos] || 0.08;
    return 1 / Math.max(1, CG.SPORTS[sport].positions.length);
  }

  // Offers from big programs tell the services you're for real (up to +3).
  function offerBump(c, sport) {
    let best = 0;
    for (const o of c.offers) {
      if (o.sport !== sport || o.kind === "walkon" || (o.status !== "active" && o.status !== "signed")) continue;
      best = Math.max(best, CG.Recruiting.strength(CG.UI.schoolById(o.schoolId), sport, c.player.gender));
    }
    return clamp((best - 50) / 12, 0, 3);
  }

  function player(c, sport) {
    const entry = c.player.sports.find((s) => s.sport === sport) || {};
    const buzz = ((c.buzz || {})[sport]) || 0;
    const rating = CG.Recruiting.effRating(c, sport) + offerBump(c, sport) + buzz;
    const natl = CG.nationalRank(rating);
    const share = (STATE_SHARE[c.player.hsState] || 0.5) / 100;
    return {
      sport, pos: entry.position || "", rating: Math.round(rating * 10) / 10, stars: CG.stars(rating), natl,
      posRank: Math.max(1, Math.round(natl * posShare(sport, entry.position))),
      stateRank: Math.max(1, Math.round(natl * share)),
    };
  }

  // Scouts remember a great camp or showcase for a while.
  function addBuzz(c, sport, amount) {
    const b = (c.buzz ||= {});
    b[sport] = clamp((b[sport] || 0) + amount, 0, 3);
  }

  // Called once a month after the games and recruiting. Records history and returns news worth telling you.
  function monthly(c) {
    const news = [];
    const hist = (c.rankHist ||= {});
    for (const s of c.player.sports) {
      if (c.buzz && c.buzz[s.sport]) c.buzz[s.sport] = Math.round(c.buzz[s.sport] * 0.88 * 100) / 100;
      const now = player(c, s.sport);
      const h = (hist[s.sport] ||= []);
      const last = h[h.length - 1];
      h.push({ m: c.month, natl: now.natl, stars: now.stars });
      if (!last) continue;
      const name = CG.SPORTS[s.sport].name;
      if (now.stars !== last.stars) {
        const up = now.stars > last.stars;
        news.push({ up, text: `${up ? "Bumped up" : "Dropped"} to a ${now.stars}-star ${name.toLowerCase()} prospect (No. ${now.natl} nationally, No. ${now.posRank} ${now.pos || "in your event"}).` });
        continue;
      }
      for (const t of [10, 25, 50, 100, 250, 500, 1000]) {
        if (now.natl <= t && last.natl > t) { news.push({ up: true, text: `Cracked the national top ${t} in ${name.toLowerCase()}: No. ${now.natl}.` }); break; }
        if (now.natl > t && last.natl <= t) { news.push({ up: false, text: `Slipped out of the national top ${t} in ${name.toLowerCase()} (now No. ${now.natl}).` }); break; }
      }
    }
    return news;
  }

  // How much broad attention your ranking brings each month on its own.
  function buzzExposure(c, sport) {
    const n = player(c, sport).natl;
    return n <= 100 ? 1 : n <= 300 ? 0.6 : n <= 1000 ? 0.25 : 0;
  }

  // Prospects ranked around you at your position (fictional, but they stay put month to month).
  function neighbors(c, sport) {
    const me = player(c, sport);
    const g = c.player.gender, firsts = CG.NAMES[g === "F" ? "F" : "M"];
    const states = Object.keys(STATE_SHARE);
    const pool = window.SCHOOLS.filter((s) => CG.Recruiting.sponsors(s, sport, g));
    const out = [];
    const start = Math.max(1, me.posRank - 4);
    for (let r = start; r < start + 10; r++) {
      if (r === me.posRank) {
        const mine = c.signed || c.committed;
        out.push({ rank: r, you: true, name: `${c.player.firstName} ${c.player.lastName}`, from: `${c.player.hsCity || ""}${c.player.hsCity ? ", " : ""}${c.player.hsState}`, stars: me.stars,
          school: mine && mine.sport === sport ? CG.UI.schoolById(mine.schoolId) : null, signed: !!(c.signed && c.signed.sport === sport) });
        continue;
      }
      const R = CG.seeded(`nb:${c.seed || ""}:${sport}:${me.pos}:${r}`);
      const st = states[Math.floor(R() * states.length)], cities = (window.CITIES || {})[st] || ["Central"];
      // Rank in the country for this position rank -> a rating -> stars and the kind of school they pick.
      const natl = r / posShare(sport, me.pos), rating = 50 - 9 * Math.log(natl / 2000);
      const stars = CG.stars(rating);
      const committed = R() < clamp(0.15 + c.month / 22, 0, 0.92);
      let school = null;
      if (committed) {
        const fits = pool.filter((s) => Math.abs(CG.Recruiting.need(s, sport, g) - rating) < 6);
        school = (fits.length ? fits : pool)[Math.floor(R() * (fits.length || pool.length))];
      }
      out.push({ rank: r, name: `${firsts[Math.floor(R() * firsts.length)]} ${CG.NAMES.last[Math.floor(R() * CG.NAMES.last.length)]}`,
        from: `${cities[Math.floor(R() * Math.min(12, cities.length))]}, ${st}`, stars, school, signed: committed && c.month >= CG.KEY_DATES.earlySigning && R() < 0.7 });
    }
    return out;
  }

  return { player, monthly, addBuzz, buzzExposure, neighbors, posShare };
})();
