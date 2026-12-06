// High school season simulation: game results and stat lines for every sport and position.
window.CG = window.CG || {};

CG.Season = (function () {
  const R = () => Math.random();
  const rint = (lo, hi) => Math.floor(lo + R() * (hi - lo + 1));
  // Roughly normal noise.
  const noise = (sd) => (R() + R() + R() - 1.5) * sd * 1.15;
  const pois = (mean) => {
    // Poisson-ish counts for small means.
    if (mean <= 0) return 0;
    let L = Math.exp(-Math.min(mean, 30)), k = 0, p = 1;
    do { k++; p *= R(); } while (p > L);
    return k - 1 + (mean > 30 ? Math.round(mean - 30) : 0);
  };

  // q: game quality, ~1.0 is a good varsity performance, 1.4+ is dominant, under 0.6 is rough.
  // Each generator returns one game's stats. Time and distance stats are "best" marks.
  const GEN = {
    football(pos, q) {
      if (pos === "QB") { const att = rint(18, 32); const cmp = Math.round(att * Math.min(0.78, 0.42 + 0.2 * q)); return { CMP: cmp, ATT: att, YDS: Math.round(cmp * (8 + 4 * q)), TD: pois(1.4 * q), INT: pois(0.65 / Math.max(0.5, q)) }; }
      if (pos === "RB") { const car = rint(12, 24); return { CAR: car, YDS: Math.round(car * (3 + 3 * q + noise(1))), TD: pois(1.1 * q) }; }
      if (pos === "WR" || pos === "TE") { const rec = pois(pos === "WR" ? 4.5 * q : 3 * q); return { REC: rec, YDS: Math.round(rec * (10 + 6 * q + noise(3))), TD: pois(0.7 * q) }; }
      if (pos === "OL") return { PANCAKES: pois(3 * q), SACKS_ALLOWED: pois(0.7 / Math.max(0.5, q)) };
      if (pos === "DL") return { TKL: pois(4 * q), TFL: pois(1.2 * q), SACKS: pois(0.7 * q) };
      if (pos === "LB") return { TKL: pois(7 * q), TFL: pois(1.1 * q), SACKS: pois(0.4 * q) };
      if (pos === "CB" || pos === "S") return { TKL: pois(4 * q), PBU: pois(1.2 * q), INT: pois(0.25 * q) };
      if (pos === "K") { const fga = rint(0, 3); return { FGM: Math.min(fga, Math.round(fga * Math.min(1, 0.5 + 0.3 * q))), FGA: fga, XP: rint(2, 5) }; }
      return { PUNTS: rint(3, 7), "PUNT AVG*": +(32 + 8 * q + noise(2)).toFixed(1) };
    },
    basketball(pos, q) {
      const big = pos === "C" || pos === "PF", guard = pos === "PG" || pos === "SG";
      return { PTS: Math.max(0, Math.round(8 + 10 * q + noise(5))), REB: pois((big ? 7 : guard ? 3 : 5) * q), AST: pois((pos === "PG" ? 6 : guard ? 3 : 1.8) * q), STL: pois(1.4 * q), BLK: pois((big ? 1.8 : 0.4) * q) };
    },
    baseball(pos, q) {
      if (pos === "P") { const ip = rint(4, 7); return { IP: ip, K: pois(ip * (0.8 + 0.6 * q)), ER: pois(ip * 0.45 / Math.max(0.5, q)), BB: pois(ip * 0.35) }; }
      const ab = rint(3, 4); const h = Math.min(ab, pois(ab * (0.18 + 0.17 * q)));
      return { AB: ab, H: h, HR: Math.min(h, pois(0.12 * q * (pos === "1B" || pos === "3B" || pos === "OF" ? 1.5 : 0.8))), RBI: pois(0.7 * q), SB: pois(0.3 * q) };
    },
    softball(pos, q) { return GEN.baseball(pos, q); },
    soccer(pos, q) {
      if (pos === "GK") { const sv = pois(4 * q + 1); return { SAVES: sv, GA: pois(1.3 / Math.max(0.5, q)) }; }
      const g = pos === "FWD" ? 0.8 : pos === "MID" ? 0.4 : 0.1;
      return { G: pois(g * q), A: pois((pos === "MID" ? 0.5 : 0.25) * q) };
    },
    volleyball(pos, q) {
      if (pos === "S") return { AST: pois(30 * q), ACES: pois(1 * q), DIGS: pois(6 * q) };
      if (pos === "L/DS") return { DIGS: pois(15 * q), ACES: pois(0.8 * q), RECV: pois(12 * q) };
      return { KILLS: pois((pos === "OH" ? 11 : pos === "OPP" ? 9 : 6) * q), BLK: pois((pos === "MB" ? 2.5 : 0.8) * q), ACES: pois(0.8 * q), DIGS: pois((pos === "OH" ? 7 : 2) * q) };
    },
    track(pos, q, g) {
      const f = g === "F";
      const marks = {
        "Sprints": ["100M", (f ? 13.4 : 12.0) - 1.6 * Math.min(q, 1.5), "s"],
        "Hurdles": [f ? "100MH" : "110MH", (f ? 17.8 : 17.6) - 3.2 * Math.min(q, 1.5), "s"],
        "Middle Distance": ["800M", (f ? 160 : 136) - 26 * Math.min(q, 1.5), "t"],
        "Distance": ["1600M", (f ? 385 : 335) - 50 * Math.min(q, 1.5), "t"],
        "Jumps": ["LJ", (f ? 14.5 : 17.5) + 5.2 * Math.min(q, 1.5), "ft"],
        "Throws": ["SP", (f ? 28 : 38) + 18 * Math.min(q, 1.5), "ft"]
      }[pos];
      return { mark: [marks[0], +(marks[1] + noise(marks[2] === "s" ? 0.15 : marks[2] === "t" ? 3 : 0.6)).toFixed(2), marks[2]], PLACE: Math.max(1, Math.round(6 - 3.5 * q + noise(1.5))) };
    },
    xc(pos, q, g) { return { mark: ["5K", +((g === "F" ? 1320 : 1140) - 190 * Math.min(q, 1.5) + noise(12)).toFixed(0), "t"], PLACE: Math.max(1, Math.round(25 - 18 * q + noise(5))) }; },
    wrestling(pos, q) { const win = R() < 0.25 + 0.5 * Math.min(q, 1.4); return { W: win ? 1 : 0, L: win ? 0 : 1, PINS: win && R() < 0.25 + 0.3 * q ? 1 : 0 }; },
    swimming(pos, q, g) {
      if (pos === "Diving") return { mark: ["1M DIVE", +(180 + 160 * Math.min(q, 1.5) + noise(10)).toFixed(1), "pts"], PLACE: Math.max(1, Math.round(5 - 3 * q + noise(1.2))) };
      const base = { Freestyle: [f100 => f100, "100 FR"], Backstroke: [x => x + 6, "100 BK"], Breaststroke: [x => x + 11, "100 BR"], Butterfly: [x => x + 4, "100 FLY"], IM: [x => x * 2.2, "200 IM"] }[pos];
      const fr = (g === "F" ? 64 : 58) - 9 * Math.min(q, 1.5);
      return { mark: [base[1], +(base[0](fr) + noise(0.6)).toFixed(2), "t"], PLACE: Math.max(1, Math.round(5 - 3 * q + noise(1.2))) };
    },
    tennis(pos, q) { const win = R() < 0.2 + 0.55 * Math.min(q, 1.4); return { W: win ? 1 : 0, L: win ? 0 : 1 }; },
    golf(pos, q) { return { ROUNDS: 1, STROKES: Math.round(86 - 14 * Math.min(q, 1.5) + noise(3)) }; },
    lacrosse(pos, q) {
      if (pos === "Goalie") return { SAVES: pois(9 * q + 2), GA: pois(7 / Math.max(0.5, q)) };
      return { G: pois((pos === "Attack" ? 2.2 : pos === "Midfield" ? 1.2 : 0.2) * q), A: pois((pos === "Attack" ? 1.5 : 0.8) * q), GB: pois((pos === "Defense" ? 4 : 2.5) * q) };
    },
    hockey(pos, q) {
      if (pos === "G") { const sa = rint(18, 34); const ga = pois(3.2 / Math.max(0.5, q)); return { SA: sa, GA: Math.min(ga, sa) }; }
      return { G: pois((pos === "D" ? 0.15 : 0.6) * q), A: pois((pos === "D" ? 0.5 : 0.6) * q), "+/-": Math.round(noise(1.2) + (q - 0.8) * 2) };
    },
    fieldhockey(pos, q) {
      if (pos === "Goalie") return { SAVES: pois(5 * q + 1), GA: pois(1.6 / Math.max(0.5, q)) };
      return { G: pois((pos === "Forward" ? 0.8 : pos === "Midfield" ? 0.35 : 0.08) * q), A: pois(0.35 * q) };
    },
    gymnastics(pos, q) {
      if (pos === "All-Around") return { mark: ["AA", +(30 + 7.5 * Math.min(q, 1.4) + noise(0.4)).toFixed(3), "pts"], PLACE: Math.max(1, Math.round(6 - 4 * q + noise(1.2))) };
      return { mark: [pos.toUpperCase(), +(7.6 + 1.85 * Math.min(q, 1.4) + noise(0.12)).toFixed(3), "pts"], PLACE: Math.max(1, Math.round(6 - 4 * q + noise(1.2))) };
    },
    rowing(pos, q, g) {
      if (pos === "Coxswain") return { RACES: 1, WINS: R() < 0.2 + 0.5 * Math.min(q, 1.4) ? 1 : 0 };
      return { mark: ["2K ERG", +((g === "F" ? 525 : 445) - 55 * Math.min(q, 1.5) + noise(3)).toFixed(1), "t"], RACES: 1, WINS: R() < 0.2 + 0.5 * Math.min(q, 1.4) ? 1 : 0 };
    }
  };

  const higherIsBetter = (unit) => unit === "ft" || unit === "pts";

  function fmtMark(val, unit) {
    // Round first, then split, so 119.96 s shows as 2:00.0 (not 1:60.0) and 17.97 ft as 18' 0".
    if (unit === "t") {
      if (val < 60) return val.toFixed(2);
      const dp = val >= 600 ? 0 : 1, k = Math.pow(10, dp), r = Math.round(val * k) / k;
      const m = Math.floor(r / 60), s = r - m * 60;
      return `${m}:${s.toFixed(dp).padStart(dp ? 4 : 2, "0")}`;
    }
    if (unit === "ft") { const inches = Math.round(val * 12); return `${Math.floor(inches / 12)}' ${inches % 12}"`; }
    if (unit === "s") return val.toFixed(2);
    return String(val);
  }

  // Adds one game's stats into the season totals.
  function accumulate(totals, game) {
    for (const k in game) {
      if (k === "mark") {
        const [ev, v, unit] = game.mark;
        const cur = totals.mark;
        if (!cur || (higherIsBetter(unit) ? v > cur[1] : v < cur[1])) totals.mark = [ev, v, unit];
      } else if (k.endsWith("*")) {
        totals[k] = totals[k] == null ? game[k] : +(((totals[k] * (totals._n || 0)) + game[k]) / ((totals._n || 0) + 1)).toFixed(1);
      } else {
        totals[k] = (totals[k] || 0) + game[k];
      }
    }
    totals._n = (totals._n || 0) + 1;
  }

  // Human-readable season line.
  function summary(sport, pos, t) {
    if (!t || !t._n) return "No games yet";
    const n = t._n;
    const parts = [];
    if (t.mark) parts.push(`PR ${t.mark[0]} ${fmtMark(t.mark[1], t.mark[2])}`);
    if (sport === "basketball") return `${(t.PTS / n).toFixed(1)} PPG · ${(t.REB / n).toFixed(1)} RPG · ${(t.AST / n).toFixed(1)} APG · ${(t.STL / n).toFixed(1)} SPG`;
    if ((sport === "baseball" || sport === "softball") && pos !== "P") return `${t.AB ? (t.H / t.AB).toFixed(3).replace(/^0/, "") : ".000"} AVG · ${t.HR} HR · ${t.RBI} RBI · ${t.SB} SB`;
    if ((sport === "baseball" || sport === "softball") && pos === "P") return `${t.IP} IP · ${(t.ER * 7 / Math.max(1, t.IP)).toFixed(2)} ERA · ${t.K} K · ${t.BB} BB`;
    if (sport === "football" && pos === "QB") return `${t.CMP}/${t.ATT} · ${t.YDS.toLocaleString()} YDS · ${t.TD} TD · ${t.INT} INT`;
    if (sport === "golf") return `${(t.STROKES / t.ROUNDS).toFixed(1)} stroke avg · ${t.ROUNDS} rounds`;
    if (sport === "hockey" && pos === "G") return `${((t.SA - t.GA) / Math.max(1, t.SA)).toFixed(3).replace(/^0/, "")} SV% · ${(t.GA / n).toFixed(2)} GAA`;
    if (t.W != null && t.L != null) parts.push(`${t.W}-${t.L}`);
    for (const k in t) {
      if (k === "mark" || k.startsWith("_") || k === "W" || k === "L" || k === "PLACE" || k === "ROUNDS" || k === "RACES") continue;
      parts.push(`${typeof t[k] === "number" ? t[k].toLocaleString() : t[k]} ${k.replace("*", "").replace("_", " ")}`);
    }
    if (t.PLACE != null) parts.push(`avg place ${(t.PLACE / n).toFixed(1)}`);
    return parts.join(" · ");
  }

  // Simulate one month of a sport. Returns { games: [...], q: average quality, injured }.
  function simMonth(career, sportEntry, monthIdx) {
    const p = career.player;
    const sport = sportEntry.sport;
    const rating = CG.sportRating(p.attrs, sport);
    const season = career.seasons[`${sport}:${CG.CALENDAR[monthIdx].grade}`] ||= { sport, pos: sportEntry.position, totals: {}, w: 0, l: 0, games: [], teamStrength: 0.4 + R() * 0.3 };
    const energyF = 0.75 + 0.25 * (career.energy / 100);
    const nGames = CG.GAMES_PER_MONTH[sport] || 4;
    const out = [];
    let qSum = 0;
    for (let i = 0; i < nGames; i++) {
      if (career.injury > 0) break;
      // A 60-rated player has an average game around q = 0.8, a 85-rated player around q = 1.25.
      const q = Math.max(0.15, ((rating - 20) / 52) * energyF + noise(0.22));
      const stats = GEN[sport](sportEntry.position, q, p.gender);
      accumulate(season.totals, stats);
      const winP = Math.min(0.92, Math.max(0.08, season.teamStrength + (q - 0.9) * 0.25));
      const win = R() < winP;
      if (win) season.w++; else season.l++;
      const opp = opponent(p.hsState);
      const game = { month: monthIdx, opp, win, q: +q.toFixed(2), stats, score: scoreLine(sport, win) };
      season.games.push(game);
      out.push(game);
      qSum += q;
      // Injury risk grows when you're worn down.
      if (R() < 0.008 + Math.max(0, (40 - career.energy)) * 0.0015) {
        career.injury = rint(1, 2);
        game.injured = true;
      }
    }
    return { sport, season, games: out, q: out.length ? qSum / out.length : 0 };
  }

  function scoreLine(sport, win) {
    const pair = {
      football: () => [rint(14, 45), rint(0, 35)], basketball: () => [rint(48, 82), rint(40, 75)],
      baseball: () => [rint(2, 11), rint(0, 8)], softball: () => [rint(2, 10), rint(0, 7)],
      soccer: () => [rint(1, 4), rint(0, 2)], fieldhockey: () => [rint(1, 4), rint(0, 2)],
      lacrosse: () => [rint(8, 17), rint(3, 12)], hockey: () => [rint(2, 6), rint(0, 4)],
      volleyball: () => [3, rint(0, 2)]
    }[sport];
    if (!pair) return win ? "W" : "L";
    let [a, b] = pair();
    if (a <= b) [a, b] = [b + (sport === "volleyball" ? 0 : 1), a];
    if (sport === "volleyball") b = Math.min(b, 2);
    return win ? `W ${a}-${b}` : `L ${b}-${a}`;
  }

  const MASCOTS = ["Eagles", "Tigers", "Panthers", "Wildcats", "Bulldogs", "Lions", "Warriors", "Knights", "Falcons", "Mustangs", "Rams", "Hornets", "Cougars", "Spartans", "Trojans", "Vikings", "Patriots", "Raiders", "Bears", "Hawks"];
  function opponent(state) {
    const cities = (window.CITIES[state] || ["Central"]);
    const c = cities[rint(0, cities.length - 1)];
    return `${c} ${MASCOTS[rint(0, MASCOTS.length - 1)]}`;
  }

  // Production bonus for recruiting: how much better (or worse) your season looks than your ratings.
  function production(career, sport) {
    let total = 0, n = 0;
    for (const key in career.seasons) {
      const s = career.seasons[key];
      if (s.sport !== sport) continue;
      for (const g of s.games) { total += g.q; n++; }
    }
    if (!n) return 0;
    const rating = CG.sportRating(career.player.attrs, sport);
    const expected = (rating - 20) / 52;
    return Math.max(-5, Math.min(6, ((total / n) - expected) * 25 + Math.min(3, n / 12)));
  }

  return { simMonth, summary, fmtMark, opponent, production };
})();
