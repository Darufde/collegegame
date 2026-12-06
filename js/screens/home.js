// "This Month" tab: pick your actions, see what's coming, then sim the month.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);

  function targetOptions(c, type, selected) {
    if (type === "athletic" || type === "academic") {
      return Object.entries(CG.ATTRS[type]).map(([k, [label]]) =>
        `<option value="${k}" ${k === selected ? "selected" : ""}>${label} (${c.player.attrs[k]})</option>`).join("");
    }
    const ids = CG.Career.targetsFor(c, type);
    if (!ids.length) return `<option value="">No eligible schools on your Top 25</option>`;
    return ids.map((id) => `<option value="${id}" ${id === selected ? "selected" : ""}>${esc(CG.UI.schoolById(id).name)}</option>`).join("");
  }

  function thisMonth(c) {
    const items = [];
    const d = CG.CALENDAR[c.month];
    for (const s of CG.Career.sportsInSeason(c)) {
      const sp = CG.SPORTS[s.sport];
      items.push(`<li>${sp.icon} <b>${esc(sp.name)} season</b>: about ${CG.GAMES_PER_MONTH[s.sport]} ${["track", "xc", "swimming", "golf", "gymnastics", "rowing"].includes(s.sport) ? "meets" : "games"} this month${c.injury ? " (you're injured)" : ""}.</li>`);
    }
    if (CG.Career.isAthlete(c) && !CG.Career.sportsInSeason(c).length) items.push(`<li>🗓️ Off-season: a good time for camps, showcases and training.</li>`);
    if (CG.SAT_MONTHS.includes(d.m) && c.month <= 16) items.push(`<li>✏️ The SAT is offered this month.</li>`);
    const K = CG.KEY_DATES;
    if (c.month === K.counselor) items.push(`<li>🧑‍🏫 Counselor meetings start. Build your application list in the <b>Counselor</b> tab.</li>`);
    if (c.month === K.earlyDeadline) items.push(`<li>📨 <b>Early Decision / Early Action</b> apps on your list go out at the end of this month.</li>`);
    if (c.month === K.regularDeadline) items.push(`<li>📨 <b>Regular Decision</b> apps go out at the end of this month. Early decisions arrive too.</li>`);
    if (c.month === K.regularDecisions) items.push(`<li>📬 Regular Decision results arrive at the end of this month.</li>`);
    if (c.month === K.decisionDay) items.push(`<li>🎓 Decision Day (May 1) comes right after this month.</li>`);
    for (const s of c.player.sports) {
      const sm = CG.Recruiting.signingMonths(s.sport);
      if (sm[0] === c.month) items.push(`<li>✍️ <b>Early signing period</b> for ${esc(CG.SPORTS[s.sport].name)}.</li>`);
      if (sm[1] === c.month) items.push(`<li>✍️ <b>National Signing Day</b> for ${esc(CG.SPORTS[s.sport].name)}.</li>`);
    }
    if (CG.Recruiting.lateSigning(c.month) && !c.signed && c.offers.some((o) => o.status === "active" && o.kind !== "walkon" && o.kind !== "d3"))
      items.push(`<li>✍️ The signing period is open through April. You can sign any offer from the <b>Offers</b> tab.</li>`);
    if (c.energy < 35) items.push(`<li class="warn">😮‍💨 You're running on empty. Low energy hurts games, grades and raises injury risk.</li>`);
    if (c.gpa < 2.3 && CG.Career.isAthlete(c)) items.push(`<li class="warn">📉 Your GPA is below ${c.gpa < 2.2 ? "the NCAA minimums (2.3 for D1, 2.2 for D2)" : "the NCAA's 2.3 D1 minimum (D2 needs 2.2)"}. Offers can get pulled at signing time. (Division III has no NCAA minimum: admissions decides.)</li>`);
    // Offers with strings attached that you haven't met yet.
    for (const o of c.offers) if (o.status === "active" && !CG.Recruiting.committable(o) && !c.signed)
      items.push(`<li>🔒 ${CG.UI.esc(CG.UI.schoolById(o.schoolId).name)}: ${CG.UI.esc(CG.Recruiting.condText(c, o))} before you can commit.</li>`);
    const due = c.offers.filter((o) => o.status === "active" && o.expires != null && !(c.committed && c.committed.schoolId === o.schoolId && c.committed.sport === o.sport));
    for (const o of due) items.push(`<li class="warn">⏳ ${CG.UI.esc(CG.UI.schoolById(o.schoolId).name)} wants an answer by ${CG.CALENDAR[o.expires].month} ${CG.CALENDAR[o.expires].year}.</li>`);
    return items.join("") || `<li class="muted">Nothing special on the calendar.</li>`;
  }

  function hotList(c) {
    let rows;
    if (CG.Career.isAthlete(c)) {
      rows = c.board.map((id) => ({ id, b: CG.Recruiting.bestSport(c, id), offer: CG.Recruiting.offersFrom(c, id).length }))
        .filter((r) => r.b).sort((a, b) => (b.offer - a.offer) || (b.b.interest - a.b.interest)).slice(0, 6)
        .map((r) => ({ id: r.id, right: r.offer ? "OFFER" : Math.round(r.b.interest), sub: "interest" }));
    } else {
      rows = c.board.map((id) => ({ id, p: CG.Academics.chance(c, CG.UI.schoolById(id), { plan: "RD", major: c.player.major }) }))
        .sort((a, b) => b.p - a.p).slice(0, 6).map((r) => ({ id: r.id, right: Math.round(r.p * 100) + "%", sub: "admit odds" }));
    }
    return rows.map((r) => {
      const s = CG.UI.schoolById(r.id);
      return `<li style="--team:${s.color}">${CG.UI.logoHTML(s, 30)}<span>${esc(s.name)}</span><b>${r.right}</b></li>`;
    }).join("") || `<li class="muted">Add schools in the Top 25 tab.</li>`;
  }

  function render(pane, c) {
    const n = CG.Career.slots(c);
    const avail = CG.Career.available(c);
    c.actions = c.actions.filter((a) => avail.some((x) => x.id === a.id)).slice(0, n);
    // A school you've since dropped from your board can't stay the target.
    for (const a of c.actions) {
      const t = CG.Career.ACTIONS[a.id].target;
      if (t && t !== "athletic" && t !== "academic" && !CG.Career.targetsFor(c, t).includes(a.target)) a.target = CG.Career.defaultTarget(c, t);
    }
    const slotsHtml = [];
    for (let i = 0; i < n; i++) {
      const a = c.actions[i];
      if (!a) { slotsHtml.push(`<div class="slot empty">Pick an action below</div>`); continue; }
      const def = CG.Career.ACTIONS[a.id];
      slotsHtml.push(`<div class="slot">
        <div class="slot-head"><span>${def.icon} ${esc(def.label)}</span><button class="x-btn" data-remove="${i}" title="Remove">✕</button></div>
        ${def.target ? `<select data-target="${i}">${targetOptions(c, def.target, a.target)}</select>` : `<small>${esc(def.desc)}</small>`}
      </div>`);
    }
    const full = c.actions.length >= n;
    pane.innerHTML = `
      <div class="home-grid">
        <div class="home-main">
          <section class="panel">
            <div class="panel-head"><h3>Plan your month</h3><span class="muted">${n} actions${n === 3 ? " (summer bonus)" : ""}</span></div>
            <div class="slots">${slotsHtml.join("")}</div>
            <div class="action-grid">
              ${avail.map((a) => `<button class="action-card" data-add="${a.id}" ${full || (a.once && c.actions.some((x) => x.id === a.id)) ? "disabled" : ""}>
                <span class="a-icon">${a.icon}</span><b>${esc(a.label)}</b><small>${esc(a.desc)}</small></button>`).join("")}
            </div>
          </section>
          <section class="panel">
            <div class="panel-head"><h3>On the calendar</h3></div>
            <ul class="calendar-list">${thisMonth(c)}</ul>
          </section>
          <button class="btn primary sim-btn" id="sim-btn">Sim ${esc(CG.CALENDAR[c.month].month)} ▶</button>
        </div>
        <aside class="home-side">
          <div class="player-card">${CG.UI.playerCard(c.player, c)}</div>
          <section class="panel">
            <div class="panel-head"><h3>${CG.Career.isAthlete(c) ? "Hottest on your board" : "Best odds on your board"}</h3></div>
            <ul class="hot-list">${hotList(c)}</ul>
          </section>
        </aside>
      </div>`;

    pane.querySelectorAll("[data-add]").forEach((b) => b.addEventListener("click", () => {
      const def = CG.Career.ACTIONS[b.dataset.add];
      c.actions.push({ id: b.dataset.add, target: def.target ? CG.Career.defaultTarget(c, def.target) : null });
      CG.Game.save(); render(pane, c);
    }));
    pane.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
      c.actions.splice(Number(b.dataset.remove), 1); CG.Game.save(); render(pane, c);
    }));
    pane.querySelectorAll("[data-target]").forEach((sel) => sel.addEventListener("change", () => {
      c.actions[Number(sel.dataset.target)].target = sel.value; CG.Game.save();
    }));
    pane.querySelector("#sim-btn").addEventListener("click", () => {
      const missing = c.actions.some((a) => CG.Career.ACTIONS[a.id].target && !a.target);
      if (missing) { alert("One of your actions needs a school. Add schools to your Top 25 first."); return; }
      if (c.actions.length < n && !confirm(`You've only planned ${c.actions.length} of ${n} actions. Sim anyway?`)) return;
      CG.Game.simMonth();
    });
  }

  CG.Game.registerTab("home", render);
})();
