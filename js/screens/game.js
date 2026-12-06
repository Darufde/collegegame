// Game controller: holds the active career, the status bar, tabs and the month-sim flow.
window.CG = window.CG || {};

CG.Game = (function () {
  let career = null;
  let tab = "home";
  const tabs = {};          // name -> render(pane, career)
  const $ = (id) => document.getElementById(id);
  const esc = (s) => CG.UI.esc(s);

  function get() { return career; }
  function save() { if (career) CG.Storage.save(career); }

  function start(c) {
    career = c;
    tab = "home";
    save();
    CG.UI.show("career");
  }

  // Load a saved career and take you to wherever you left off.
  function resume(c) {
    career = c;
    if (c.finished) return CG.UI.show("final");
    tab = "home";
    // Unfinished story (say, mid official visit)? Play it first, then carry on.
    if (CG.Stories.pending(c)) { CG.UI.show("career"); return CG.Stories.run(c, nextScreen); }
    if (c.pending && c.pending.type === "signing") return CG.UI.show("signing");
    if (c.pending && c.pending.type === "decision") return CG.UI.show("decision");
    CG.UI.show("career");
  }

  function registerTab(name, fn) { tabs[name] = fn; }

  function setTab(name) {
    tab = name;
    document.querySelectorAll("#c-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === name));
    document.querySelectorAll("#screen-career .tab-pane").forEach((p) => p.classList.toggle("on", p.dataset.pane === name));
    renderTab();
    window.scrollTo(0, 0);
  }

  function renderTab() {
    const pane = document.querySelector(`#screen-career .tab-pane[data-pane="${tab}"]`);
    if (tabs[tab]) tabs[tab](pane, career);
    if (tab === "inbox") { career.inbox.forEach((m) => (m.read = true)); save(); }
    renderStatus();
  }

  function renderStatus() {
    const c = career, d = CG.CALENDAR[c.month];
    $("c-month").textContent = `${d.month} ${d.year}`;
    $("c-grade").textContent = d.grade === "Summer" ? "Summer before senior year" : `${d.grade} year`;
    const chips = [];
    chips.push(`<span class="chip-stat ${c.gpa < 2.3 ? "bad" : ""}"><small>GPA</small><b>${c.gpa.toFixed(2)}</b></span>`);
    chips.push(`<span class="chip-stat"><small>SAT</small><b>${c.satBest || "—"}</b></span>`);
    chips.push(`<span class="chip-stat energy"><small>Energy</small><b>${Math.round(c.energy)}</b><i style="width:${c.energy}%"></i></span>`);
    if (CG.Career.isAthlete(c)) {
      const pr = CG.Career.primary(c);
      const rk = CG.Rankings.player(c, pr.sport);
      chips.push(`<span class="chip-stat"><small>${esc(pr.position)} · #${rk.natl} natl</small><b class="stars">${CG.starString(rk.stars)}</b></span>`);
      chips.push(`<span class="chip-stat"><small>Offers</small><b>${c.offers.filter((o) => o.status === "active" || o.status === "signed").length}</b></span>`);
    }
    if (c.signed) chips.push(`<span class="chip-stat commit"><small>Signed</small><b>${esc(CG.UI.schoolById(c.signed.schoolId).abbr)}</b></span>`);
    else if (c.committed) chips.push(`<span class="chip-stat commit"><small>Committed</small><b>${esc(CG.UI.schoolById(c.committed.schoolId).abbr)}</b></span>`);
    if (c.injury) chips.push(`<span class="chip-stat bad"><small>Injured</small><b>${c.injury} mo</b></span>`);
    $("c-status").innerHTML = chips.join("");

    const unread = c.inbox.filter((m) => !m.read).length;
    $("badge-inbox").textContent = unread || "";
    const active = c.offers.filter((o) => o.status === "active").length;
    $("badge-offers").textContent = active || "";
    $("badge-counselor").textContent = c.month >= CG.KEY_DATES.counselor && !c.apps.length && !c.signed ? "!" : "";
    document.querySelector('#c-tabs [data-tab="offers"]').hidden = !CG.Career.isAthlete(c);
    document.querySelector('#c-tabs [data-tab="rankings"]').hidden = !CG.Career.isAthlete(c);
  }

  // Add/remove a school on your Top 25.
  function toggleBoard(id) {
    const i = career.board.indexOf(id);
    if (i >= 0) career.board.splice(i, 1);
    else if (career.board.length < 25) career.board.push(id);
    else return false;
    save();
    return true;
  }

  function simMonth() {
    const recap = CG.Career.advance(career);
    save();
    showRecap(recap);
  }

  function gameLine(g, sport, pos) {
    const keys = Object.keys(g.stats).filter((k) => k !== "mark");
    const statStr = g.stats.mark ? `${g.stats.mark[0]} ${CG.Season.fmtMark(g.stats.mark[1], g.stats.mark[2])}${g.stats.PLACE ? ` (${ordinal(g.stats.PLACE)})` : ""}`
      : keys.map((k) => `${g.stats[k]} ${k.replace("*", "").replace("_", " ")}`).join(", ");
    return `<li class="${g.win ? "w" : "l"}"><span class="res">${esc(g.score)}</span><span class="opp">vs ${esc(g.opp)}</span><span class="line">${esc(statStr)}</span>${g.q >= 1.3 ? `<span class="tag hot">🔥</span>` : ""}</li>`;
  }
  function ordinal(n) { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }

  function showRecap(r) {
    const parts = [];
    parts.push(`<div class="recap-head"><div class="recap-kicker">${esc(r.grade === "Summer" ? "Summer" : r.grade + " year")}</div><h3>${esc(r.label)} recap</h3></div>`);
    for (const res of r.games) {
      const sp = CG.SPORTS[res.sport];
      const recM = `${res.games.filter((g) => g.win).length}-${res.games.filter((g) => !g.win).length}`;
      parts.push(`<div class="recap-block"><h4>${sp.icon} ${esc(sp.name)} <span class="muted">· ${recM} this month · ${res.season.w}-${res.season.l} season</span></h4>
        <ul class="game-list">${res.games.map((g) => gameLine(g, res.sport, res.season.pos)).join("")}</ul>
        <div class="season-line">Season: ${esc(CG.Season.summary(res.sport, res.season.pos, res.season.totals))}</div></div>`);
    }
    if (r.lines.length) parts.push(`<div class="recap-block"><h4>What you did</h4><ul class="plain">${r.lines.map((l) => `<li>${l.icon} ${esc(l.text)}</li>`).join("")}</ul></div>`);
    if (r.offers.length) {
      parts.push(`<div class="recap-block"><h4>🎉 New offers</h4><div class="offer-chips">${r.offers.map((o) => {
        const s = CG.UI.schoolById(o.schoolId);
        const nil = CG.Programs.nilOf(career, o);
        return `<div class="offer-chip" style="--team:${s.color}">${CG.UI.logoHTML(s, 40)}<div><b>${esc(s.name)}</b><small>${esc(CG.SPORTS[o.sport].name)} · ${esc(o.label)}${nil ? ` · NIL ${CG.fmtMoney(nil)}/yr` : ""}</small></div></div>`;
      }).join("")}</div></div>`);
    }
    if (r.upgrades && r.upgrades.length) parts.push(`<div class="recap-block"><h4>⬆️ Offers upgraded</h4><ul class="plain">${r.upgrades.map((o) => `<li>${esc(CG.UI.schoolById(o.schoolId).name)} (${esc(CG.SPORTS[o.sport].name)}): now ${esc(o.label.toLowerCase())}</li>`).join("")}</ul></div>`);
    if (r.cleared && r.cleared.length) parts.push(`<div class="recap-block"><h4>✅ Offers you can commit to now</h4><ul class="plain">${r.cleared.map((o) => `<li>${esc(CG.UI.schoolById(o.schoolId).name)} (${esc(CG.SPORTS[o.sport].name)}): ${o.cond && o.cond.late ? "coach will still back your regular application" : "you met their condition"}</li>`).join("")}</ul></div>`);
    if (r.expired && r.expired.length) parts.push(`<div class="recap-block bad"><h4>Offers expired</h4><ul class="plain">${r.expired.map((o) => `<li>⌛ ${esc(CG.UI.schoolById(o.schoolId).name)} (${esc(CG.SPORTS[o.sport].name)}): you missed their commit deadline</li>`).join("")}</ul></div>`);
    if (r.pulled.length) parts.push(`<div class="recap-block bad"><h4>Offers pulled</h4><ul class="plain">${r.pulled.map((o) => `<li>❌ ${esc(CG.UI.schoolById(o.schoolId).name)} (${esc(CG.SPORTS[o.sport].name)})</li>`).join("")}</ul></div>`);
    if (r.apps.length) parts.push(`<div class="recap-block"><h4>Applications</h4><ul class="plain">${r.apps.map((a) => `<li>📨 ${esc(a.text)}</li>`).join("")}</ul></div>`);
    if (r.decisions.length) {
      parts.push(`<div class="recap-block"><h4>Admissions decisions</h4><div class="decision-cards">${r.decisions.map((d, i) => {
        const s = CG.UI.schoolById(d.app.schoolId);
        return `<div class="flip" style="--d:${i * 0.35}s;--team:${s.color}"><div class="flip-inner"><div class="flip-front">${CG.UI.logoHTML(s, 44)}<b>${esc(s.name)}</b><small>Tap… or just wait</small></div>
          <div class="flip-back ${d.result}">${CG.UI.logoHTML(s, 44)}<b>${esc(s.name)}</b><span class="verdict">${verdict(d.result, d.waitlist)}</span></div></div></div>`;
      }).join("")}</div></div>`);
    }
    if (!r.games.length && !r.lines.length && !r.offers.length) parts.push(`<p class="muted">A quiet month.</p>`);
    parts.push(`<div class="recap-foot"><span class="muted">Energy ${Math.round(r.energy)} · GPA ${r.gpa.toFixed(2)}</span><button class="btn primary" data-close>Continue ▶</button></div>`);
    const box = CG.UI.modal(parts.join(""), { className: "recap" });
    box.querySelectorAll(".flip").forEach((f) => f.addEventListener("click", () => f.classList.add("open")));
    setTimeout(() => box.querySelectorAll(".flip").forEach((f) => f.classList.add("open")), 600);
    CG.UI.onModalClose(afterRecap);
  }

  function verdict(r, wl) {
    return { accepted: wl ? "Off the waitlist: Accepted! 🎉" : "Accepted! 🎉", denied: "Denied", waitlisted: "Waitlisted", deferred: "Deferred to Regular" }[r] || r;
  }

  function afterRecap() {
    CG.Stories.run(career, nextScreen);
  }
  function nextScreen() {
    if (career.pending && career.pending.type === "signing") return CG.UI.show("signing");
    if (career.pending && career.pending.type === "decision") return CG.UI.show("decision");
    if (CG.UI.currentScreen() !== "career") return CG.UI.show("career");
    renderTab();
  }

  function init() {
    $("c-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b && b.dataset.tab) setTab(b.dataset.tab);
    });
    CG.UI.onShow("career", () => setTab(tab));
    document.getElementById("modal").addEventListener("click", (e) => {
      if (e.target.id === "modal" && !e.currentTarget.dataset.locked) CG.UI.closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("modal").hidden && !document.getElementById("modal").dataset.locked) CG.UI.closeModal();
    });
  }

  return { get, save, start, resume, registerTab, setTab, renderTab, renderStatus, toggleBoard, simMonth, init };
})();
