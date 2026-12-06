// "Counselor" tab: work with your school counselor to build a college list and apply.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);
  const K = () => CG.KEY_DATES;
  const PLAN_NAMES = { ED: "Early Decision (binding)", EA: "Early Action", RD: "Regular Decision", Athletic: "Athletic admission" };

  function counselorName(c) {
    const names = ["Ms. Rivera", "Mr. Thompson", "Mrs. Okafor", "Mr. Nguyen", "Ms. Patel", "Coach-turned-counselor Mr. Davis"];
    return names[(c.player.firstName.length + c.player.lastName.length) % names.length];
  }

  function advice(c) {
    const tips = [];
    const sat = c.satBest;
    const listOpen = c.month <= K().regularDeadline && !c.signed; // still building a list
    if (!sat) tips.push(c.month <= 16 ? "You haven't taken the SAT. Many schools are test-optional, but a good score helps a lot, especially for merit aid." : "You're applying test-optional. That's fine for most schools.");
    else if (sat >= 1450) tips.push(`A ${sat} SAT puts the most selective schools in play.`);
    else if (sat < 1000) tips.push(`Your ${sat} SAT is on the low side. Lean on schools where it's in their middle range, or go test-optional.`);
    if (c.gpa >= 3.8) tips.push(`A ${c.gpa.toFixed(2)} GPA is excellent. Don't be afraid of reach schools.`);
    else if (c.gpa < 2.5) tips.push(`With a ${c.gpa.toFixed(2)} GPA, make sure you have several real safeties. Open-admission and high-acceptance schools are your friends.`);
    if (listOpen && c.essay < 0.3) tips.push("Your essay needs work. Spend a month or two on it before deadlines.");
    if (listOpen && c.activities < 0.3) tips.push("Clubs and volunteering would strengthen your application.");
    const cats = c.apps.filter((a) => a.status !== "withdrawn").map((a) => CG.Academics.category(a.chance || 0).key);
    if (listOpen && c.apps.length && !cats.includes("safety")) tips.push("You have no safety schools on your list. Add at least two.");
    if (listOpen && c.apps.length >= 3 && !cats.includes("reach") && !cats.includes("long")) tips.push("No reaches? Take a shot at one or two dream schools.");
    const walkons = c.offers.filter((o) => o.kind === "walkon" && o.status === "active" && !c.apps.some((a) => a.schoolId === o.schoolId));
    if (listOpen && walkons.length) tips.push(`${CG.UI.schoolById(walkons[0].schoolId).name} offered you a walk-on spot. You still have to apply and get in, so put it on your list.`);
    const d3 = c.offers.filter((o) => o.kind === "d3" && o.status === "active" && !c.apps.some((a) => a.schoolId === o.schoolId));
    if (listOpen && d3.length) tips.push(`${CG.UI.schoolById(d3[0].schoolId).name}'s coach will back your application${d3.length > 1 ? ` (so will ${d3.length - 1} other D3 coach${d3.length > 2 ? "es" : ""})` : ""}. D3 coaches can't admit you, so apply. Early Decision gets the biggest boost, but it's binding.`);
    const cm = c.committed && c.offers.find((o) => o.schoolId === c.committed.schoolId && o.sport === c.committed.sport && o.status === "active");
    const cmApp = cm && c.apps.find((a) => a.schoolId === cm.schoolId && a.status !== "withdrawn");
    if (c.committed && !c.signed) tips.push(cm && cm.kind === "d3"
      ? (cmApp && cmApp.status === "accepted" ? `You got into ${CG.UI.schoolById(c.committed.schoolId).name}! Sign your Division III commitment form on the Offers tab whenever you're ready.`
        : cmApp ? `Your ${CG.UI.schoolById(c.committed.schoolId).name} application has the coach's support. Keep a couple of other schools on your list until you're in.`
        : `You're committed to ${CG.UI.schoolById(c.committed.schoolId).name}, but in Division III you still have to apply and get in. Make sure it's on your list.`)
      : `You're committed to ${CG.UI.schoolById(c.committed.schoolId).name}. Once you sign, the athletic department handles your admission. Apply elsewhere too in case things change.`);
    if (listOpen) tips.push("A good list: 2–3 safeties, 3–5 targets, 2–4 reaches. Only one Early Decision, and it's binding.");
    else if (!c.signed) tips.push(!c.apps.length ? "Deadlines have passed. If nothing else works out, some schools near home still take rolling applications."
      : c.month <= K().regularDecisions ? "Your applications are in. Regular Decision results arrive at the end of March." : "Compare your offers and acceptances. Decision Day is May 1.");
    return tips;
  }

  function suggestions(c) {
    const used = new Set(c.apps.map((a) => a.schoolId));
    const scored = window.SCHOOLS.filter((s) => !used.has(s.id)).map((s) => {
      const p = CG.Academics.chance(c, s, { plan: "RD", major: c.player.major });
      const offered = c.offers.some((o) => o.schoolId === s.id && o.status === "active");
      return { s, p, score: (offered ? 60 : 0) + (c.board.includes(s.id) ? 30 : 0) + CG.Recruiting.proximity(c, s) * 1.5 + (1 - (s.admitRate || 1)) * 12 - Math.abs(p - 0.55) * 20 };
    }).sort((a, b) => b.score - a.score);
    const pick = (key, n) => scored.filter((x) => CG.Academics.category(x.p).key === key).slice(0, n);
    return [...pick("reach", 3), ...pick("target", 4), ...pick("safety", 3)];
  }

  function planOptions(c, app) {
    const early = c.month <= K().earlyDeadline;
    const hasED = c.apps.some((a) => a !== app && a.plan === "ED" && a.status !== "withdrawn");
    const opts = ["RD"];
    if (early) { opts.unshift("EA"); if (!hasED) opts.unshift("ED"); }
    return opts.map((p) => `<option value="${p}" ${p === app.plan ? "selected" : ""}>${PLAN_NAMES[p]}</option>`).join("");
  }

  function statusTag(a) {
    const map = { draft: ["Draft", ""], submitted: [a.deferred ? "Deferred · in review" : "Submitted", "ok"], accepted: ["Accepted", "good"], denied: ["Denied", "bad"], waitlisted: ["Waitlisted", "warn"], withdrawn: ["Withdrawn", ""] };
    const [t, cls] = map[a.status] || [a.status, ""];
    return `<span class="tag ${cls}">${t}</span>`;
  }

  function render(pane, c) {
    const open = c.month >= K().counselor;
    const canAdd = open && c.month <= K().regularDeadline && !c.signed && c.apps.length < CG.MAX_APPS;
    const who = counselorName(c);
    for (const a of c.apps) if (a.chance == null || a.status === "draft" || a.status === "submitted") a.chance = CG.Academics.chance(c, CG.UI.schoolById(a.schoolId), a);

    if (!open) {
      const prev = c.board.slice(0, 25).map((id) => {
        const s = CG.UI.schoolById(id);
        const p = CG.Academics.chance(c, s, { plan: "RD", major: c.player.major });
        const cat = CG.Academics.category(p);
        return `<li style="--team:${s.color}">${CG.UI.logoHTML(s, 26)}<span>${esc(s.name)}</span><span class="tag ${cat.key}">${cat.label} · ${Math.round(p * 100)}%</span></li>`;
      }).join("");
      pane.innerHTML = `<div class="counselor">
        <div class="speech"><div class="avatar">🧑‍🏫</div><div><b>${esc(who)}</b><p>Hi ${esc(c.player.firstName)}! Application season starts in <b>August of senior year</b>. Until then: keep your grades up (junior year counts the most), take the SAT, and build your Top 25. Here's how your board looks right now:</p></div></div>
        <section class="panel"><ul class="hot-list wide">${prev || `<li class="muted">Your Top 25 is empty.</li>`}</ul></section></div>`;
      return;
    }

    const sugg = canAdd ? suggestions(c) : [];
    pane.innerHTML = `<div class="counselor">
      <div class="speech"><div class="avatar">🧑‍🏫</div><div><b>${esc(who)}</b>
        ${c.signed ? `<p>Congrats on signing with <b>${esc(CG.UI.schoolById(c.signed.schoolId).name)}</b>! Your admission there is handled by the athletic department.</p>` : ""}
        <ul class="plain">${advice(c).map((t) => `<li>💬 ${esc(t)}</li>`).join("")}</ul>
        <p class="muted small">Deadlines: ED/EA go out end of ${esc(CG.CALENDAR[K().earlyDeadline].month)} · RD go out end of ${esc(CG.CALENDAR[K().regularDeadline].month)} · decisions in ${esc(CG.CALENDAR[K().earlyDecisions].month)} (early) and ${esc(CG.CALENDAR[K().regularDecisions].month)} (regular).</p></div></div>

      <section class="panel">
        <div class="panel-head"><h3>Your applications <span class="muted">${c.apps.length}/${CG.MAX_APPS}</span></h3></div>
        ${c.apps.length ? `<div class="app-list">${c.apps.map((a, i) => {
          const s = CG.UI.schoolById(a.schoolId);
          const cat = CG.Academics.category(a.chance || 0);
          const editable = a.status === "draft";
          return `<div class="app-row" style="--team:${s.color}">
            ${CG.UI.logoHTML(s, 40)}
            <div class="b-name"><b>${esc(s.name)}</b><small>${s.admitRate != null ? Math.round(s.admitRate * 100) + "% admit" : "Open admission"} · ${esc(s.city)}, ${esc(s.state)}</small></div>
            ${editable ? `<select data-plan="${i}">${planOptions(c, a)}</select>` : `<span class="plan">${PLAN_NAMES[a.origPlan] || a.plan}</span>`}
            ${editable ? `<select data-major="${i}">${CG.majorOptions(a.major)}</select>` : `<span class="plan">${esc(a.major)}</span>`}
            <span class="app-tags"><span class="tag ${cat.key}">${a.athletic ? "Athletic" : `${cat.label} · ${Math.round((a.chance || 0) * 100)}%`}</span>${!a.athletic && c.offers.some((o) => o.schoolId === a.schoolId && (o.status === "active" || o.status === "signed") && o.kind !== "walkon") ? `<span class="tag offer" title="The coach is backing your application">Coach support</span>` : ""}</span>
            ${statusTag(a)}
            ${editable ? `<button class="x-btn" data-del="${i}" title="Remove">✕</button>` : `<span></span>`}
          </div>`;
        }).join("")}</div>` : `<p class="empty">No applications yet. Add schools from the suggestions below or your Top 25.</p>`}
      </section>

      ${canAdd ? `<section class="panel">
        <div class="panel-head"><h3>${esc(who)} suggests</h3><span class="muted">Odds shown for Regular Decision</span></div>
        <div class="sugg-grid">${sugg.map(({ s, p }) => {
          const cat = CG.Academics.category(p);
          return `<div class="sugg" style="--team:${s.color}">${CG.UI.logoHTML(s, 40)}<div><b>${esc(s.name)}</b><small>${esc(s.city)}, ${esc(s.state)}${c.board.includes(s.id) ? " · on your Top 25" : ""}</small><span class="tag ${cat.key}">${cat.label} · ${Math.round(p * 100)}%</span></div>
            <button class="btn small primary" data-add="${s.id}">Add</button></div>`;
        }).join("")}</div>
        <div class="board-add"><input type="search" id="app-search" placeholder="Or apply anywhere: search all ${window.SCHOOLS.length} schools…"><div class="search-results" id="app-results"></div></div>
      </section>` : ""}
    </div>`;

    const rerender = () => { CG.Game.save(); render(pane, c); CG.Game.renderStatus(); };
    pane.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => addApp(c, b.dataset.add) && rerender()));
    pane.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => { c.apps.splice(Number(b.dataset.del), 1); rerender(); }));
    pane.querySelectorAll("[data-plan]").forEach((sel) => sel.addEventListener("change", () => {
      const a = c.apps[Number(sel.dataset.plan)]; a.plan = a.origPlan = sel.value; rerender();
    }));
    pane.querySelectorAll("[data-major]").forEach((sel) => sel.addEventListener("change", () => { c.apps[Number(sel.dataset.major)].major = sel.value; rerender(); }));
    const search = pane.querySelector("#app-search");
    if (search) search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      const box = pane.querySelector("#app-results");
      if (q.length < 2) { box.innerHTML = ""; return; }
      const used = new Set(c.apps.map((a) => a.schoolId));
      const hits = window.SCHOOLS.filter((s) => !used.has(s.id) && `${s.name} ${s.fullName || ""} ${s.city} ${s.state} ${CG.stateName(s.state)} ${s.confShort}`.toLowerCase().includes(q)).slice(0, 10);
      box.innerHTML = hits.map((s) => {
        const p = CG.Academics.chance(c, s, { plan: "RD", major: c.player.major });
        return `<div class="result" style="--team:${s.color}">${CG.UI.logoHTML(s, 28)}<span><b>${esc(s.name)}</b> <small>${esc(s.city)}, ${esc(s.state)} · ${CG.Academics.category(p).label} ${Math.round(p * 100)}%</small></span><button class="btn small primary" data-add2="${s.id}">Add</button></div>`;
      }).join("") || `<div class="result muted">No matches.</div>`;
      box.querySelectorAll("[data-add2]").forEach((b) => b.addEventListener("click", () => addApp(c, b.dataset.add2) && rerender()));
    });
  }

  function addApp(c, id) {
    if (c.apps.length >= CG.MAX_APPS) { alert(`Your counselor says ${CG.MAX_APPS} applications is plenty.`); return false; }
    if (c.apps.some((a) => a.schoolId === id)) return false;
    const plan = c.month <= CG.KEY_DATES.earlyDeadline ? "EA" : "RD";
    c.apps.push({ schoolId: id, plan, origPlan: plan, major: c.player.major, status: "draft" });
    return true;
  }

  CG.Game.registerTab("counselor", render);
})();
