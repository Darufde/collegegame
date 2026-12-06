// College directory: browse every D1, D2 and D3 school, its sports and admissions numbers.
window.CG = window.CG || {};

CG.Directory = (function () {
  let built = false;
  let backTo = "menu";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => CG.UI.esc(s);

  function setupFilters() {
    // By full name: a few short names (MIAA, GNAC) belong to two different conferences.
    const confs = new Map();
    for (const s of window.SCHOOLS) if (!confs.has(s.conference)) confs.set(s.conference, { short: s.confShort, div: CG.divisionOf(s) });
    const list = [...confs.entries()].sort((a, b) => a[1].div.localeCompare(b[1].div) || a[1].short.localeCompare(b[1].short));
    $("dir-conf").innerHTML = `<option value="">All conferences</option>` + list.map(([full, x]) => `<option value="${esc(full)}">${esc(x.short)}${x.short === "Independent" ? "" : ` (${x.div})`}</option>`).join("");
    const states = [...new Set(window.SCHOOLS.map((s) => s.state))].sort();
    $("dir-state").innerHTML = `<option value="">All states</option>` + states.map((c) => `<option value="${c}">${esc(CG.stateName(c))}</option>`).join("");
    $("dir-sport").innerHTML = `<option value="">Any sport</option>` + Object.entries(CG.SPORTS).flatMap(([k, s]) =>
      s.genders.map((g) => `<option value="${k}:${g}">${g === "M" ? "Men's" : "Women's"} ${esc(s.name)}</option>`)).join("");
    $("dir-div").innerHTML = `<option value="">All divisions</option>` + Object.entries(CG.DIVISION_NAMES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
    ["dir-search", "dir-div", "dir-conf", "dir-state", "dir-sport"].forEach((id) => $(id).addEventListener("input", render));
  }

  function buildGrid() {
    const grid = $("dir-grid");
    window.SCHOOLS.forEach((s) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "dir-tile";
      tile.dataset.id = s.id;
      tile.style.setProperty("--team", s.color);
      tile.appendChild(CG.UI.logo(s, 88));
      tile.insertAdjacentHTML("beforeend", `<div class="dir-name">${esc(s.name)}</div><div class="dir-meta">${CG.divisionOf(s)} · ${esc(s.confShort)}${CG.footballTag(s) ? " · " + CG.footballTag(s) : ""}</div>`);
      tile._search = `${s.name} ${s.fullName || ""} ${s.mascot} ${s.city} ${s.abbr} ${s.conference} ${CG.stateName(s.state)}`.toLowerCase();
      grid.appendChild(tile);
    });
    grid.addEventListener("click", (e) => {
      const tile = e.target.closest(".dir-tile");
      if (tile) openSchool(CG.UI.schoolById(tile.dataset.id));
    });
  }

  function render() {
    const q = $("dir-search").value.trim().toLowerCase();
    const conf = $("dir-conf").value;
    const div = $("dir-div").value;
    const state = $("dir-state").value;
    const [sport, g] = ($("dir-sport").value || ":").split(":");
    let shown = 0;
    $("dir-grid").querySelectorAll(".dir-tile").forEach((tile) => {
      const s = CG.UI.schoolById(tile.dataset.id);
      const ok = (!q || tile._search.includes(q)) && (!div || CG.divisionOf(s) === div) && (!conf || s.conference === conf) && (!state || s.state === state) &&
        (!sport || CG.Recruiting.sponsors(s, sport, g));
      tile.hidden = !ok;
      if (ok) shown++;
    });
    $("dir-count").textContent = `${shown} of ${window.SCHOOLS.length} schools`;
  }

  const pct = (v) => (v == null ? "—" : Math.round(v * 100) + "%");

  function sportsChips(s, g) {
    const t = (s.teams && s.teams[g]) || {};
    const keys = Object.keys(CG.SPORTS).filter((k) => t[k]);
    if (!keys.length) return `<span class="muted">None</span>`;
    return keys.map((k) => `<span class="sport-chip" title="Program strength ${t[k][0]}${t[k][1] ? ` · roster ${t[k][1]}` : ""}">${CG.SPORTS[k].icon} ${esc(CG.SPORTS[k].name)}${k === "football" && CG.footballTag(s) ? ` (${CG.footballTag(s)})` : ""}</span>`).join("");
  }

  // School detail. onChange is called after the Top 25 changes.
  function openSchool(s, onChange) {
    const c = CG.Game.get();
    const inCareer = c && !c.finished && CG.UI.currentScreen() === "career";
    let you = "";
    if (inCareer) {
      const chance = CG.Academics.chance(c, s, { plan: "RD", major: c.player.major });
      const cat = CG.Academics.category(chance);
      const cost = CG.Academics.cost(c, s);
      const rows = [];
      for (const sp of c.player.sports) {
        if (!CG.Recruiting.sponsors(s, sp.sport, c.player.gender)) { rows.push(`<li>${CG.SPORTS[sp.sport].icon} No ${c.player.gender === "M" ? "men's" : "women's"} ${esc(CG.SPORTS[sp.sport].name.toLowerCase())} team</li>`); continue; }
        const i = Math.round((c.interest[sp.sport] || {})[s.id] || 0);
        const f = CG.Recruiting.fit(c, s, sp.sport);
        const floor = CG.Recruiting.academicFloor(s);
        const need = CG.Recruiting.needLabel(CG.Recruiting.rosterNeed(c, sp.sport, s.id));
        rows.push(`<li>${CG.SPORTS[sp.sport].icon} ${esc(CG.SPORTS[sp.sport].name)}: interest <b>${i}</b>, program strength ${CG.Recruiting.strength(s, sp.sport, c.player.gender)}, you're ${f >= 0 ? "good enough to start here" : f >= -6 ? "close to their level" : "below their level"} · need at your position: <b>${need}</b>${floor.gpa ? ` · recruits need ~${floor.gpa.toFixed(1)} GPA / ${floor.sat} SAT` : ""}</li>`);
      }
      const on = c.board.includes(s.id);
      you = `<div class="you-box"><h4>You and ${esc(s.name)}</h4><ul class="plain">${rows.join("")}
        <li>🎓 Admission odds (regular decision): <b>${Math.round(chance * 100)}%</b> · ${cat.label}</li>
        <li>💵 Estimated cost: ${CG.fmtMoney(cost.sticker)}/yr sticker${cost.athletic ? `, ${CG.fmtMoney(cost.athletic)} athletic aid` : ""}${cost.merit ? `, ${CG.fmtMoney(cost.merit)} merit aid` : ""} → <b>${CG.fmtMoney(cost.net)}/yr</b> ${cost.inState ? "(in-state)" : ""}</li></ul>
        <button class="btn ${on ? "ghost" : "primary"}" id="toggle-board">${on ? "Remove from Top 25" : "Add to Top 25"}</button></div>`;
    }
    const sat = s.sat25 && s.sat75 ? `${s.sat25}–${s.sat75}` : s.satAvg ? `~${s.satAvg}` : "Test-optional / n/a";
    const html = `
      <div class="modal-head">${CG.UI.logoHTML(s, 110)}<div><div class="modal-name">${esc(s.name)}</div><div class="modal-mascot">${esc(s.mascot)} · ${esc(s.fullName || "")}</div></div></div>
      <div class="facts-grid">
        <div><small>Division</small><b>NCAA ${CG.DIVISION_NAMES[CG.divisionOf(s)]}${CG.footballTag(s) ? ` (${CG.footballTag(s)} football)` : ""}</b></div>
        <div><small>Conference</small><b>${esc(s.conference)}</b></div>
        <div><small>Location</small><b>${esc(s.city)}, ${esc(CG.stateName(s.state))}</b></div>
        <div><small>Type</small><b>${s.public ? "Public" : "Private"}</b></div>
        <div><small>Undergrads</small><b>${s.enrollment ? s.enrollment.toLocaleString() : "—"}</b></div>
        <div><small>Admit rate</small><b>${pct(s.admitRate)}</b></div>
        <div><small>SAT (25th–75th)</small><b>${sat}</b></div>
        <div><small>Tuition</small><b>${s.public ? `${CG.fmtMoney(s.tuitionIn)} in / ${CG.fmtMoney(s.tuitionOut)} out` : CG.fmtMoney(s.tuitionOut)}</b></div>
        <div><small>Graduation rate</small><b>${pct(s.gradRate)}</b></div>
        <div><small>Median earnings (10 yr)</small><b>${CG.fmtMoney(s.earnings)}</b></div>
        <div><small>Colors</small><b><span class="swatch" style="background:${s.color}"></span><span class="swatch" style="background:${s.altColor}"></span></b></div>
      </div>
      <h4 class="sub-title">Men's sports</h4><div class="chip-wrap">${sportsChips(s, "M")}</div>
      <h4 class="sub-title">Women's sports</h4><div class="chip-wrap">${sportsChips(s, "F")}</div>
      ${you}
      <div class="modal-actions"><button class="btn ghost" data-close>Close</button></div>`;
    const box = CG.UI.modal(html, { className: "school", team: s.color });
    const t = box.querySelector("#toggle-board");
    if (t) t.addEventListener("click", () => {
      if (!CG.Game.toggleBoard(s.id)) { alert("Your Top 25 is full. Remove a school first."); return; }
      if (onChange) onChange();
      openSchool(s, onChange);
    });
  }

  function init() {
    CG.UI.onShow("directory", (arg, prev) => {
      backTo = prev === "career" ? "career" : "menu";
      if (!built) { setupFilters(); buildGrid(); built = true; }
      render();
    });
    $("dir-back").addEventListener("click", () => CG.UI.show(backTo));
  }

  return { init, openSchool };
})();
