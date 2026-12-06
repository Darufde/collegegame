// Offer comparison (side by side) and a school's depth chart at your position with a 4-year projection.
window.CG = window.CG || {};

CG.Compare = (function () {
  const esc = (s) => CG.UI.esc(s);
  const money = (n) => CG.fmtMoney(n);
  const posOf = (c, sport) => (c.player.sports.find((x) => x.sport === sport) || {}).position || "";

  function distance(c, s) {
    if (s.state === c.player.hsState) return { label: "In state", score: 3 };
    if (CG.regionOf(s.state) === CG.regionOf(c.player.hsState)) return { label: `${CG.regionOf(s.state)} (your region)`, score: 2 };
    return { label: `${CG.stateName(s.state)} (far from home)`, score: 1 };
  }

  function ptBars(pj) {
    return `<div class="pt-bars">${pj.years.map((y) => `<div class="pt" title="${esc(y.cls)}: ${esc(y.role)}, about ${y.pt}% playing time">
      <i style="height:${Math.max(4, y.pt)}%" class="${y.role === "Rotation" ? "rot" : y.role === "Reserve" || y.role === "Redshirt" ? "res" : "start"}"></i><small>${y.cls}</small></div>`).join("")}</div>`;
  }

  // One column of facts per offer.
  function facts(c, o) {
    const s = CG.UI.schoolById(o.schoolId), cost = CG.Academics.cost(c, s), pos = posOf(c, o.sport);
    const pj = CG.Programs.projection(c, s, o.sport, pos);
    const co = CG.Programs.coach(c, s, o.sport), cr = CG.Programs.classRank(c, s, o.sport);
    const v = (c.visitLog || {})[s.id];
    const nil = CG.Programs.nilOf(c, o);
    const fourYear = Math.max(0, cost.net) * 4 - nil * 4;
    return { o, s, cost, pj, co, cr, v, nil, fourYear, dist: distance(c, s), interest: Math.round(((c.interest[o.sport] || {})[s.id]) || 0),
      strength: CG.Recruiting.strength(s, o.sport, c.player.gender), firstStart: pj.years.findIndex((y) => !["Rotation", "Reserve", "Redshirt"].includes(y.role)) };
  }

  function open(c, offers) {
    const cols = offers.map((o) => facts(c, o));
    // Best in row gets highlighted.
    const best = (fn, low) => { const vals = cols.map(fn); const b = low ? Math.min(...vals) : Math.max(...vals); return (i) => cols.length > 1 && vals[i] === b && vals.filter((x) => x === b).length < cols.length; };
    const rows = [
      ["Offer", (f) => `<b>${esc(f.o.label)}</b>${f.o.expires != null && f.o.status === "active" ? `<br><span class="tag warn">Commit by ${esc(CG.CALENDAR[f.o.expires].short)}</span>` : ""}${f.o.status === "active" && !CG.Recruiting.committable(f.o) ? `<br><small>🔒 ${esc(CG.Recruiting.condText(c, f.o))}</small>` : ""}`, best((f) => f.o.pct || 0)],
      ["NIL + revenue share", (f) => (f.nil ? `<b>${money(f.nil)}</b>/yr` : `<span class="muted">None</span>`), best((f) => f.nil)],
      ["Cost of attendance", (f) => `${money(f.cost.sticker)}/yr`, null],
      ["Scholarship + merit aid", (f) => `−${money(f.cost.athletic + f.cost.merit)}${f.cost.merit ? `<br><small>${money(f.cost.merit)} of it merit</small>` : ""}`, best((f) => f.cost.athletic + f.cost.merit)],
      ["You pay", (f) => `<b>${money(f.cost.net)}</b>/yr`, best((f) => f.cost.net, true)],
      ["4 years, after NIL", (f) => (f.fourYear > 0 ? `<b>${money(f.fourYear)}</b> cost` : f.fourYear < 0 ? `<b class="good">${money(-f.fourYear)}</b> ahead` : `<b>Free</b>`), best((f) => f.fourYear, true)],
      ["Program", (f) => `${CG.divisionOf(f.s)} · ${esc(f.s.confShort)}<div class="bar"><i style="width:${f.strength}%"></i></div><small>strength ${f.strength}</small>`, best((f) => f.strength)],
      ["Recruiting class", (f) => (f.cr ? `No. ${f.cr.rank} of ${f.cr.of} (${CG.divisionOf(f.s)})` : "—"), best((f) => (f.cr ? -f.cr.rank : -999))],
      ["Head coach", (f) => `${esc(f.co.name)}${f.co.isNew ? ` <span class="tag warn">New</span>` : `<br><small>${f.co.years} yr${f.co.years > 1 ? "s" : ""}</small>`}${f.co.hot ? ` <span class="tag bad">Hot seat</span>` : ""}`, null],
      [`Depth chart${cols[0] ? ` (${esc(cols[0].pj.pos || "your spot")})` : ""}`, (f) => `No. ${f.pj.todaySlot} of ${f.pj.roster.length + 1} today`, best((f) => -f.pj.todaySlot)],
      ["Playing time (Fr→Sr)", (f) => `${ptBars(f.pj)}<small>${esc(f.pj.summary)}</small>`, best((f) => (f.firstStart < 0 ? -9 : -f.firstStart))],
      ["How much they want you", (f) => `<div class="bar"><i style="width:${f.interest}%"></i></div><small>${f.interest}/100</small>`, best((f) => f.interest)],
      ["Distance", (f) => esc(f.dist.label), null],
      ["Graduation rate", (f) => (f.s.gradRate != null ? `${Math.round(f.s.gradRate * 100)}%` : "—"), best((f) => f.s.gradRate || 0)],
      ["Earnings 10 yrs out", (f) => (f.s.earnings ? money(f.s.earnings) : "—"), best((f) => f.s.earnings || 0)],
      ["Your official visit", (f) => (f.v && f.v.grade ? `<b>${esc(f.v.grade)}</b>${f.v.notes.length ? `<br><small>${f.v.notes.map(esc).join(" · ")}</small>` : ""}` : `<span class="muted">${c.visited.includes(f.s.id) ? "Unofficial visit" : "Not visited"}</span>`), null],
    ];
    const html = `<div class="compare">
      <div class="panel-head"><h3>Compare offers</h3><button class="x-btn" data-close>✕</button></div>
      <div class="compare-scroll"><table class="compare-table">
        <thead><tr><th></th>${cols.map((f) => `<th style="--team:${f.s.color}">${CG.UI.logoHTML(f.s, 56)}<b>${esc(f.s.name)}</b><small>${esc(CG.SPORTS[f.o.sport].name)}</small></th>`).join("")}</tr></thead>
        <tbody>${rows.map(([label, fn, hi]) => `<tr><th>${label}</th>${cols.map((f, i) => `<td class="${hi && hi(i) ? "best" : ""}">${fn(f)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table></div>
      <p class="muted small">Green marks the best in each row. Depth charts and playing time are projections from each roster at your position; NIL is per year.</p>
    </div>`;
    CG.UI.modal(html, { className: "compare-box" });
  }

  function depth(c, o) {
    const s = CG.UI.schoolById(o.schoolId), pos = posOf(c, o.sport);
    const pj = CG.Programs.projection(c, s, o.sport, pos);
    const list = pj.roster.slice();
    list.splice(pj.todaySlot - 1, 0, { you: true, name: `${c.player.firstName} ${c.player.lastName}`, cls: "Recruit", rating: pj.me });
    const html = `<div class="depth" style="--team:${s.color}">
      <div class="panel-head"><h3>${CG.UI.logoHTML(s, 36)} ${esc(s.name)} · ${esc(pos || CG.SPORTS[o.sport].name)} depth chart</h3><button class="x-btn" data-close>✕</button></div>
      <ol class="depth-list">${list.map((p, i) => `<li class="${p.you ? "you" : ""} ${i < pj.starters ? "starter" : ""}">
        <span class="d-rank">${i + 1}</span><span class="d-name">${esc(p.name)}${p.you ? " (you)" : ""}</span><span class="d-cls">${esc(p.cls)}</span>
        <div class="bar"><i style="width:${Math.max(4, Math.min(100, p.rating))}%"></i></div><b>${p.rating}</b></li>`).join("")}</ol>
      <div class="depth-proj">
        <h4>Your four years here</h4>
        <div class="proj-years">${pj.years.map((y) => `<div class="proj-year ${y.role === "Rotation" ? "rot" : y.role === "Reserve" || y.role === "Redshirt" ? "res" : "start"}"><b>${y.cls}</b><span>${esc(y.role)}</span><small>No. ${y.slot} · ~${y.pt}%</small></div>`).join("")}</div>
        <p class="muted small">${esc(pj.summary)}. ${pj.starters} start${pj.starters === 1 ? "s" : ""} at ${esc(pos || "this spot")}. Seniors graduate each year and a new class arrives; everyone, you included, gets better.</p>
      </div></div>`;
    CG.UI.modal(html, { className: "depth-box", team: s.color });
  }

  return { open, depth };
})();
