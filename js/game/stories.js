// Story events with choices: official visit weekends, coaching changes at your school, and NIL pushes
// from boosters who want you to flip. Stories wait in career.stories and play after the month recap.
// Progress is saved after every choice, so a reload picks up where you left off.
window.CG = window.CG || {};

CG.Stories = (function () {
  const R = () => Math.random();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const esc = (s) => CG.UI.esc(s);
  const school = (st) => CG.UI.schoolById(st.schoolId);
  const money = (n) => CG.fmtMoney(n);
  const lastName = (n) => String(n).split(" ").slice(-1)[0];

  function queue(c, story) { (c.stories ||= []).push(Object.assign({ step: 0, data: {} }, story)); }

  // ---------- helpers that change the career ----------
  function interest(c, st) { return ((c.interest[st.sport] || {})[st.schoolId]) || 0; }
  function bump(c, st, d) {
    const map = (c.interest[st.sport] ||= {});
    map[st.schoolId] = clamp(Math.round(((map[st.schoolId] || 0) + d) * 10) / 10, 0, 100);
    return `${d >= 0 ? "+" : ""}${d} interest`;
  }
  const offerOf = (c, st) => c.offers.find((o) => o.schoolId === st.schoolId && o.sport === st.sport && o.status === "active");
  const committedTo = (c, st) => !!c.committed && c.committed.schoolId === st.schoolId && c.committed.sport === st.sport;
  function commitTo(c, offer) {
    // A staff that asks you face to face isn't waiting on a camp or a test score anymore.
    if (offer.cond && !offer.cond.met) offer.cond.met = c.month;
    if (c.committed && !(c.committed.schoolId === offer.schoolId && c.committed.sport === offer.sport)) CG.Recruiting.decommit(c);
    CG.Recruiting.commit(c, offer);
  }
  // Coaches who had backed off call again when you're back on the market.
  function backOnMarket(c, sport, except) {
    const map = c.interest[sport] || {};
    Object.keys(map).filter((id) => id !== except).sort((a, b) => map[b] - map[a]).slice(0, 15)
      .forEach((id) => (map[id] = clamp(map[id] + 7, 0, 100)));
  }
  function visitRec(c, st) {
    const v = ((c.visitLog ||= {})[st.schoolId] ||= { month: c.month, vibe: 0, notes: [] });
    return v;
  }
  function note(c, st, text) { const v = visitRec(c, st); if (!v.notes.includes(text)) v.notes.push(text); }
  function grade(vibe) { return vibe >= 10 ? "A+" : vibe >= 8 ? "A" : vibe >= 6 ? "A-" : vibe >= 5 ? "B+" : vibe >= 4 ? "B" : vibe >= 2 ? "B-" : vibe >= 0 ? "C+" : "C"; }

  // ---------- Official visit weekend ----------
  const VISIT = [
    {
      kicker: "Friday night",
      text: (c, st) => {
        const host = st.data.host;
        return `Your player host, ${host}, picks you up at the airport and shows you around ${school(st).city}. The weekend is yours to plan. Tonight?`;
      },
      choices: [
        { label: "Go out with the team", run(c, st) {
          const v = visitRec(c, st);
          if (R() < 0.8) { v.vibe += 3; return { text: "Tacos, then a team get-together. Your future teammates were loud, funny and all in on you. You fit right in.", fx: [bump(c, st, 3), "Great vibe with the team"] }; }
          v.vibe += 1; return { text: "The night got a little out of hand and word got back to the staff. Not your best look.", fx: [bump(c, st, -6)], bad: true };
        } },
        { label: "Dinner at the head coach's house", run(c, st) {
          const co = CG.Programs.coach(c, school(st), st.sport), v = visitRec(c, st);
          v.vibe += 1;
          let text = `Coach ${co.name} grilled steaks and introduced you to the family. ${co.isNew ? "Brand new on the job and selling a fresh start." : `${co.years} years in, and still talking about you like you're already on the roster.`}`;
          if (co.hot) { text += ` On the drive back, your host admits the fans are restless: Coach ${lastName(co.name)} might be on the hot seat.`; note(c, st, "Coach may be on the hot seat"); }
          return { text, fx: [bump(c, st, 5)] };
        } },
        { label: "Pizza and video games in the dorm", run(c, st) {
          visitRec(c, st).vibe += 4;
          return { text: "You stayed up way too late with the freshmen. Same music, same jokes. These could be your teammates.", fx: [bump(c, st, 2), "You clicked with the players"] };
        } },
      ],
    },
    {
      kicker: "Saturday",
      text: (c, st) => `Breakfast with the position coach, then a full day on campus. What do you want to see most?`,
      choices: [
        { label: "Facilities tour and a uniform photo shoot", run(c, st) {
          const s = school(st), strong = CG.Recruiting.strength(s, st.sport, c.player.gender) >= 70;
          visitRec(c, st).vibe += strong ? 2 : 1;
          note(c, st, strong ? "Elite facilities" : "Solid facilities");
          return { text: `${strong ? "The facilities are next level: a players' lounge, a cold tub the size of a pool, your name already on a locker." : "The facilities are solid, nothing flashy."} Then the photo shoot in full ${s.mascot} gear. Your phone will never be the same.`, fx: [bump(c, st, strong ? 4 : 2)] };
        } },
        { label: (c) => `Meet the academic advisors (${c.player.major})`, run(c, st) {
          const s = school(st);
          visitRec(c, st).vibe += 1;
          const gr = s.gradRate != null ? Math.round(s.gradRate * 100) : null;
          note(c, st, gr != null ? `${gr}% graduation rate` : "Met the academic staff");
          const extra = c.gpa < 2.6 ? " They walked you through tutoring and eligibility support." : s.earnings ? ` Graduates here earn about ${money(s.earnings)} a year ten years out.` : "";
          return { text: `The advisors mapped out how ${c.player.major} fits with practice and travel.${gr != null ? ` ${gr}% of students here graduate.` : ""}${extra}`, fx: [bump(c, st, 2)] };
        } },
        { label: "Sit down with the NIL collective", run(c, st) {
          const s = school(st), tier = CG.Programs.tier(s, st.sport);
          if (tier === "Academy") return { text: "Service academy athletes are on active duty, so there's no NIL money here. They talked about leadership and a guaranteed job after graduation instead.", fx: [bump(c, st, 1)] };
          if (tier === "D3") return { text: "There's no NIL collective at a Division III school. A booster did mention a summer internship at his company, and the alumni network here is tight.", fx: [bump(c, st, 1)] };
          const o = offerOf(c, st), base = o ? CG.Programs.nilOf(c, o) : CG.Programs.nilValue(c, s, st.sport);
          if (!base) return { text: "The collective is mostly focused on other sports. Maybe some local deals, but nothing guaranteed.", fx: [] };
          const stars = CG.Rankings.player(c, st.sport).stars;
          let amount = base;
          if (R() < 0.3 + stars * 0.1) amount = CG.Programs.roundMoney(base * (1.15 + R() * 0.3));
          if (o) o.nil = Math.max(o.nil || 0, amount); else st.data.nilPromise = amount;
          note(c, st, `NIL: about ${money(amount)}/yr`);
          return { text: `The collective's director laid it out: ${o ? "" : "if you sign, "}about ${money(amount)} a year between NIL deals and revenue sharing${amount > base ? `, more than they first planned` : ""}.`, fx: [o ? `NIL ${money(amount)}/yr` : `NIL if you sign: ${money(amount)}/yr`, bump(c, st, 2)] };
        } },
      ],
    },
    {
      kicker: "Sunday",
      text: (c, st) => `Before your flight, Coach ${lastName(CG.Programs.coach(c, school(st), st.sport).name)} wants to sit down one-on-one.`,
      choices: (c, st) => {
        const o = offerOf(c, st), out = [];
        if (!o) {
          out.push({ label: "Ask where you stand", run(c, st) {
            const s = school(st), f = CG.Recruiting.fit(c, s, st.sport);
            if (!c.signed && interest(c, st) >= 64 && f >= -6 && CG.Recruiting.meetsFloor(c, s)) {
              const offer = CG.Recruiting.offerNow(c, s, st.sport);
              if (st.data.nilPromise) offer.nil = Math.max(offer.nil || 0, st.data.nilPromise);
              visitRec(c, st).vibe += 2;
              return { text: `Coach slides a folder across the desk. "We want you here." ${s.name} offered: ${offer.label}${offer.nil ? `, plus about ${money(offer.nil)}/yr in NIL` : ""}.`, fx: ["New offer!"], good: true };
            }
            return { text: `"We love what we saw this weekend. Keep stacking good tape and we'll talk again." No offer yet.`, fx: [bump(c, st, 4)] };
          } });
          out.push({ label: "Tell them they're near the top of your list", run(c, st) {
            visitRec(c, st).vibe += 1;
            return { text: "Coach lit up. You'll be hearing from this staff a lot.", fx: [bump(c, st, 8)] };
          } });
        } else {
          out.push({ label: "Ask about playing time", run(c, st) {
            const pos = (c.player.sports.find((x) => x.sport === st.sport) || {}).position;
            const pj = CG.Programs.projection(c, school(st), st.sport, pos);
            note(c, st, `Projection: ${pj.summary}`);
            return { text: `Coach pulls up the depth chart${pos ? ` at ${pos}` : ""}. If you showed up today you'd be No. ${pj.todaySlot}. The honest projection: ${pj.summary.toLowerCase()}.`, fx: [bump(c, st, 2)] };
          } });
          if (o.kind === "scholarship" && o.pct < 1) {
            out.push({ label: "Push for more scholarship money", run(c, st) {
              const f = CG.Recruiting.fit(c, school(st), st.sport);
              if (interest(c, st) >= 75 && f >= 0 && R() < 0.65) {
                const was = o.pct;
                o.pct = Math.min(1, Math.round((o.pct + 0.1 + R() * 0.1) * 20) / 20);
                o.label = o.pct >= 1 ? "Full scholarship" : `${Math.round(o.pct * 100)}% scholarship`;
                return { text: `Coach steps out to call compliance and comes back smiling: ${Math.round(was * 100)}% becomes ${o.label.toLowerCase()}.`, fx: [`Offer: ${o.label}`], good: true };
              }
              return { text: `Coach didn't love the ask. "We made you a fair offer." The room got a little colder.`, fx: [bump(c, st, -4)], bad: true };
            } });
          }
          if (o.kind === "d3") {
            out.push({ label: "Ask for a financial aid pre-read", run(c, st) {
              const s = school(st), cost = CG.Academics.cost(c, s);
              note(c, st, `Aid pre-read: ${money(cost.net)}/yr`);
              return { text: `Coach walks your transcript over to the financial aid office. Their estimate: about ${money(cost.merit)} a year in merit aid, so you'd pay about ${money(cost.net)} a year${cost.merit ? "" : " (no merit money at your numbers)"}. "Need-based aid could bring that down once your family files the FAFSA."`, fx: [bump(c, st, 2)] };
            } });
          }
          if (!c.signed && !committedTo(c, st) && o.kind !== "walkon" && CG.Recruiting.committable(o)) {
            out.push({ label: "Commit on the spot!", run(c, st) {
              commitTo(c, o);
              visitRec(c, st).vibe += 2;
              return { text: `The whole staff piles into the office. Coach ${lastName(CG.Programs.coach(c, school(st), st.sport).name)} bear-hugs you and your host is already posting about it. You're committed to ${school(st).name}!`, fx: [bump(c, st, 10), "Verbally committed"], good: true };
            } });
          }
        }
        out.push({ label: "Thank them and head home", run() { return { text: "Handshakes, a team hoodie for the flight, and a lot to think about.", fx: [] }; } });
        return out;
      },
    },
  ];

  // ---------- Coaching change at the school you're committed to ----------
  function coachStory(c, st) {
    const s = school(st), rec = (c.coachChanges || {})[CG.Programs.key(s, st.sport)];
    const to = rec.to && CG.UI.schoolById(rec.to);
    const head = rec.reason === "fired" ? `${s.name} fires Coach ${lastName(rec.prev)}` : rec.reason === "left" && to ? `Coach ${lastName(rec.prev)} leaves ${s.name} for ${to.name}` : `Coach ${lastName(rec.prev)} retires at ${s.name}`;
    const choices = [
      { label: `Stay committed and meet Coach ${lastName(rec.name)}`, run(c, st) {
        const f = CG.Recruiting.fit(c, s, st.sport), need = CG.Recruiting.rosterNeed(c, st.sport, s.id);
        const keep = clamp(0.55 + f * 0.03 + (need - 1) * 0.25, 0.25, 0.95);
        const o = offerOf(c, st);
        if (o && R() < keep) return { text: `Coach ${rec.name} flew in to sit in your living room. "You're exactly who we want to build around." Your offer stands.`, fx: [bump(c, st, 6)], good: true };
        if (o) o.status = "pulled";
        c.committed = null;
        backOnMarket(c, st.sport, s.id);
        CG.Recruiting.addInbox(c, { from: s.id, kind: "bad", title: `${s.name}'s new staff moved on`, body: `Coach ${rec.name} is going a different direction at your position. Your offer was pulled.` });
        return { text: `Coach ${rec.name}'s staff called. They're "going a different direction" at your position. Your offer is gone, but other coaches are already calling.`, fx: ["Offer pulled", "Other schools' interest went up"], bad: true };
      } },
      { label: "Reopen your recruitment", run(c, st) {
        c.committed = null;
        backOnMarket(c, st.sport, s.id);
        CG.Recruiting.addInbox(c, { from: s.id, kind: "info", title: "You reopened your recruitment", body: `After the coaching change at ${s.name}, you're back on the market. Your offer there still stands for now.` });
        return { text: `You posted that you're reopening your recruitment. Nobody blames you after a coaching change, and your phone hasn't stopped buzzing since.`, fx: ["No longer committed", "Other schools' interest went up"] };
      } },
    ];
    if (to && CG.Recruiting.sponsors(to, st.sport, c.player.gender)) {
      choices.push({ label: `Follow Coach ${lastName(rec.prev)} to ${to.name}`, run(c, st) {
        const f = CG.Recruiting.fit(c, to, st.sport);
        if (f < -10 || !CG.Recruiting.meetsFloor(c, to)) return { text: `Coach ${lastName(rec.prev)} wanted to bring you, but ${to.name}'s admissions office and roster numbers say no. You're still committed to ${s.name} for now.`, fx: [], bad: true };
        let offer = c.offers.find((o) => o.schoolId === to.id && o.sport === st.sport && o.status === "active");
        if (!offer) offer = CG.Recruiting.offerNow(c, to, st.sport);
        commitTo(c, offer);
        return { text: `One phone call and it's done: ${to.name} offered (${offer.label}${offer.nil ? `, about ${money(offer.nil)}/yr NIL` : ""}) and you followed your coach there.`, fx: [`Committed to ${to.name}`], good: true };
      } });
    }
    return {
      kicker: "Breaking news", title: head,
      text: `${s.name} named ${rec.name} the new head coach. ${rec.reason === "left" && to ? `Coach ${lastName(rec.prev)}, the coach who recruited you, is headed to ${to.name}.` : ""} A verbal commitment isn't binding, and the new staff is re-evaluating every commit. What now?`,
      choices,
    };
  }

  // ---------- A rival collective tries to flip you ----------
  function collectiveStory(c, st) {
    const rival = school(st), mine = CG.UI.schoolById(c.committed.schoolId);
    const amount = st.data.amount;
    return {
      kicker: "NIL", title: `${rival.name}'s collective wants you to flip`,
      text: `A booster from ${rival.name}'s NIL collective slides into your DMs: about ${money(amount)} a year if you flip from ${mine.name}. ${rival.name} would put a scholarship offer on the table today.`,
      choices: [
        { label: `Flip to ${rival.name}`, run(c, st) {
          let offer = c.offers.find((o) => o.schoolId === rival.id && o.sport === st.sport && o.status === "active");
          if (!offer) offer = CG.Recruiting.offerNow(c, rival, st.sport);
          offer.nil = Math.max(offer.nil || 0, amount);
          commitTo(c, offer);
          return { text: `It's official on social media: you flipped to ${rival.name} (${offer.label}, about ${money(offer.nil)}/yr in NIL). ${mine.name}'s staff is not happy.`, fx: [`Committed to ${rival.name}`], good: true };
        } },
        { label: `Tell ${mine.name} about it`, run(c, st) {
          const mo = c.offers.find((o) => o.schoolId === mine.id && o.sport === c.committed.sport && o.status === "active");
          const mst = { schoolId: mine.id, sport: c.committed.sport };
          if (mo && R() < 0.55) {
            mo.nil = Math.max(CG.Programs.nilOf(c, mo), CG.Programs.roundMoney(amount * (0.8 + R() * 0.2)));
            return { text: `${mine.name}'s collective made some calls and came back with about ${money(mo.nil)} a year. Loyalty pays.`, fx: [`NIL ${money(mo.nil)}/yr`, bump(c, mst, 4)], good: true };
          }
          return { text: `${mine.name} can't match it, but the staff says loyalty matters and you'll be a priority.`, fx: [bump(c, mst, 4)] };
        } },
        { label: "Ignore it: you're committed", run(c, st) {
          const mst = { schoolId: mine.id, sport: c.committed.sport };
          return { text: `You left the message on read. Word gets around, and ${mine.name}'s coaches love it.`, fx: [bump(c, mst, 3)] };
        } },
      ],
    };
  }

  // ---------- building a step ----------
  function stepOf(c, st) {
    if (st.type === "visit") {
      const v = VISIT[st.step];
      if (!v) return null;
      return { kicker: `Official visit · ${v.kicker}`, title: school(st).name, text: v.text(c, st), choices: typeof v.choices === "function" ? v.choices(c, st) : v.choices };
    }
    if (st.step > 0) return null;
    if (st.type === "coach") return coachStory(c, st);
    if (st.type === "collective") return collectiveStory(c, st);
    return null;
  }

  // A story can go stale (an offer it needs was pulled, you signed somewhere): skip it.
  function stillValid(c, st) {
    if (st.type === "coach") return committedTo(c, st) && !c.signed && !!(c.coachChanges || {})[`${st.schoolId}:${st.sport}`];
    if (st.type === "collective") return !!c.committed && !c.signed && c.committed.schoolId !== st.schoolId;
    return true;
  }

  // ---------- presentation ----------
  function render(c, st, onDone) {
    const step = stepOf(c, st);
    if (!step) {
      if (st.type === "visit") showVisitSummary(c, st, onDone); else onDone();
      return;
    }
    const s = school(st);
    const box = CG.UI.modal(`<div class="story" style="--team:${s.color}">
      <div class="story-head">${CG.UI.logoHTML(s, 64)}<div><div class="story-kicker">${esc(step.kicker)}</div><h3>${esc(step.title)}</h3></div></div>
      <p class="story-text">${esc(step.text)}</p>
      <div class="story-choices">${step.choices.map((ch, i) => `<button class="btn story-choice" data-i="${i}">${esc(typeof ch.label === "function" ? ch.label(c, st) : ch.label)}</button>`).join("")}</div>
    </div>`, { className: "story-box", team: s.color, locked: true });
    box.querySelectorAll(".story-choice").forEach((b) => b.addEventListener("click", () => {
      const res = step.choices[Number(b.dataset.i)].run(c, st) || { text: "", fx: [] };
      st.step++;
      CG.Game.save();
      box.querySelector(".story-choices").outerHTML = `<div class="story-result ${res.good ? "good" : res.bad ? "bad" : ""}"><p>${esc(res.text)}</p>
        ${res.fx && res.fx.length ? `<ul class="story-fx">${res.fx.filter(Boolean).map((f) => `<li>${esc(f)}</li>`).join("")}</ul>` : ""}
        <button class="btn primary" id="story-next">Continue ▶</button></div>`;
      box.querySelector("#story-next").addEventListener("click", () => render(c, st, onDone));
    }));
  }

  function showVisitSummary(c, st, onDone) {
    const s = school(st), v = visitRec(c, st);
    v.grade = grade(v.vibe);
    CG.Game.save();
    const box = CG.UI.modal(`<div class="story" style="--team:${s.color}">
      <div class="story-head">${CG.UI.logoHTML(s, 64)}<div><div class="story-kicker">Official visit · Report card</div><h3>${esc(s.name)}</h3></div></div>
      <div class="visit-grade"><b>${esc(v.grade)}</b><span>Your visit grade</span></div>
      ${v.notes.length ? `<ul class="story-fx">${v.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      <p class="muted small">Interest now: ${Math.round(interest(c, st))}. Your visit notes show up when you compare offers.</p>
      <button class="btn primary" id="story-next">Done</button></div>`, { className: "story-box", team: s.color, locked: true });
    box.querySelector("#story-next").addEventListener("click", onDone);
  }

  // Play every queued story, then call done.
  function run(c, done) {
    const list = c.stories || [];
    while (list.length && !stillValid(c, list[0])) list.shift();
    if (!list.length) { CG.Game.save(); return done(); }
    const st = list[0];
    render(c, st, () => {
      list.shift();
      CG.Game.save();
      const m = document.getElementById("modal");
      m.hidden = true; m.dataset.locked = "";
      run(c, done);
    });
  }

  function hostName(c) {
    const R2 = CG.seeded(`host:${c.seed || ""}:${c.month}`);
    const firsts = CG.NAMES[c.player.gender === "F" ? "F" : "M"];
    return `${firsts[Math.floor(R2() * firsts.length)]} ${CG.NAMES.last[Math.floor(R2() * CG.NAMES.last.length)]}`;
  }
  function queueVisit(c, schoolId, sport) { queue(c, { type: "visit", schoolId, sport, data: { host: hostName(c) } }); }

  return { queue, queueVisit, run, pending: (c) => !!(c.stories && c.stories.length) };
})();
