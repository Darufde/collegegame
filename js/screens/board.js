// "Top 25" tab: the schools you're looking at.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);
  let sortBy = "interest";
  let query = "";

  function fitLabel(f) {
    if (f >= 6) return ["Strong fit", "good"];
    if (f >= -2) return ["Good fit", "ok"];
    if (f >= -8) return ["Reach", "warn"];
    return ["Long shot", "bad"];
  }

  function rowData(c, id) {
    const s = CG.UI.schoolById(id);
    const athlete = CG.Career.isAthlete(c);
    const b = athlete ? CG.Recruiting.bestSport(c, id) : null;
    const offer = athlete ? CG.Recruiting.offersFrom(c, id)[0] : null;
    const chance = CG.Academics.chance(c, s, { plan: "RD", major: c.player.major });
    const cost = CG.Academics.cost(c, s);
    return { id, s, b, offer, chance, cost };
  }

  function render(pane, c) {
    const athlete = CG.Career.isAthlete(c);
    const primary = athlete ? CG.Career.primary(c).sport : null;
    let rows = c.board.map((id) => rowData(c, id));
    const sorters = {
      interest: (a, b) => (b.offer ? 1 : 0) - (a.offer ? 1 : 0) || ((b.b ? b.b.interest : -1) - (a.b ? a.b.interest : -1)),
      odds: (a, b) => b.chance - a.chance,
      cost: (a, b) => a.cost.net - b.cost.net,
      name: (a, b) => a.s.name.localeCompare(b.s.name)
    };
    if (!athlete && sortBy === "interest") sortBy = "odds";
    rows.sort(sorters[sortBy]);

    pane.innerHTML = `
      <div class="board-wrap">
        <div class="panel-head board-head">
          <h3>Your Top 25 <span class="muted">${c.board.length}/25</span></h3>
          <div class="board-tools">
            <label>Sort <select id="board-sort">
              ${athlete ? `<option value="interest">Recruiting interest</option>` : ""}
              <option value="odds">Admission odds</option><option value="cost">Net cost</option><option value="name">Name</option>
            </select></label>
            <button class="btn ghost small" id="board-reset">Reset to suggestions</button>
          </div>
        </div>
        <div class="board-add">
          <input type="search" id="board-search" placeholder="Add any D1, D2 or D3 school: search by name, city, state or conference…" value="${esc(query)}">
          <div class="search-results" id="board-results"></div>
        </div>
        <p class="hint">${athlete ? `Coaches at schools on your board hear more from you, and you can camp or visit there. Only schools that sponsor a sport (for your gender) can recruit you for it.` : `These are the schools you're looking at. In senior fall your counselor helps you choose where to apply.`}</p>
        <div class="board-list">
          ${rows.map((r, i) => {
            const s = r.s;
            const sportBits = athlete ? (() => {
              if (!r.b) return `<span class="tag bad">No ${esc(CG.SPORTS[primary].name.toLowerCase())} team</span>`;
              const st = CG.Recruiting.strength(s, r.b.sport, c.player.gender);
              const [fl, cls] = fitLabel(CG.Recruiting.fit(c, s, r.b.sport));
              return `<span class="tag">${CG.SPORTS[r.b.sport].icon} Program ${st}</span><span class="tag ${cls}">${fl}</span>`;
            })() : "";
            const cat = CG.Academics.category(r.chance);
            const status = r.offer ? `<span class="tag offer">${r.offer.kind === "walkon" ? "Walk-on" : "OFFER"}</span>` : "";
            const committed = c.committed && c.committed.schoolId === s.id ? `<span class="tag commit">${c.signed ? "SIGNED" : "COMMITTED"}</span>` : "";
            return `<div class="board-row" data-open="${s.id}" style="--team:${s.color}">
              <span class="rank">${i + 1}</span>
              ${CG.UI.logoHTML(s, 44)}
              <div class="b-name"><b>${esc(s.name)}</b><small>${esc(s.confShort)} · ${esc(s.city)}, ${esc(s.state)}${c.visited.includes(s.id) ? " · ✔ visited" : ""}</small>
                <div class="b-tags">${committed}${status}${sportBits}<span class="tag ${cat.key}">${cat.label} · ${Math.round(r.chance * 100)}%</span></div></div>
              ${athlete ? `<div class="b-meter"><b>${r.b ? Math.round(r.b.interest) : "—"}</b><span>interest</span><div class="bar"><i style="width:${r.b ? r.b.interest : 0}%"></i></div></div>` : ""}
              <div class="b-cost"><b>${CG.fmtMoney(r.cost.net)}</b><span>net / yr</span></div>
              <button class="x-btn" data-remove="${s.id}" title="Remove from Top 25">✕</button>
            </div>`;
          }).join("") || `<p class="empty">Your board is empty. Search above to add schools.</p>`}
        </div>
      </div>`;

    pane.querySelector("#board-sort").value = sortBy;
    pane.querySelector("#board-sort").addEventListener("change", (e) => { sortBy = e.target.value; render(pane, c); });
    pane.querySelector("#board-reset").addEventListener("click", () => {
      if (!confirm("Replace your Top 25 with suggested schools?")) return;
      c.board = CG.Recruiting.defaultBoard(c); CG.Game.save(); render(pane, c);
    });
    const search = pane.querySelector("#board-search");
    search.addEventListener("input", () => { query = search.value; showResults(pane, c); });
    showResults(pane, c);
    pane.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", (e) => {
      e.stopPropagation(); CG.Game.toggleBoard(b.dataset.remove); render(pane, c);
    }));
    pane.querySelectorAll("[data-open]").forEach((row) => row.addEventListener("click", () => {
      CG.Directory.openSchool(CG.UI.schoolById(row.dataset.open), () => render(pane, c));
    }));
  }

  function showResults(pane, c) {
    const box = pane.querySelector("#board-results");
    const q = query.trim().toLowerCase();
    if (q.length < 2) { box.innerHTML = ""; return; }
    const hits = window.SCHOOLS.filter((s) => `${s.name} ${s.fullName || ""} ${s.mascot} ${s.city} ${s.state} ${CG.stateName(s.state)} ${s.confShort} ${s.abbr}`.toLowerCase().includes(q)).slice(0, 12);
    box.innerHTML = hits.map((s) => {
      const on = c.board.includes(s.id);
      const pr = CG.Career.isAthlete(c) ? CG.Career.primary(c).sport : null;
      const noTeam = pr && !CG.Recruiting.sponsors(s, pr, c.player.gender);
      return `<div class="result" style="--team:${s.color}">${CG.UI.logoHTML(s, 28)}<span><b>${esc(s.name)}</b> <small>${esc(s.city)}, ${esc(s.state)} · ${esc(s.confShort)}${noTeam ? ` · no ${esc(CG.SPORTS[pr].name.toLowerCase())}` : ""}</small></span>
        <button class="btn small ${on ? "ghost" : "primary"}" data-toggle="${s.id}">${on ? "Remove" : "Add"}</button></div>`;
    }).join("") || `<div class="result muted">No schools match.</div>`;
    box.querySelectorAll("[data-toggle]").forEach((b) => b.addEventListener("click", () => {
      if (!CG.Game.toggleBoard(b.dataset.toggle)) { alert("Your Top 25 is full. Remove a school first."); return; }
      render(pane, c);
      const s = pane.querySelector("#board-search"); s.focus(); s.setSelectionRange(s.value.length, s.value.length);
    }));
  }

  CG.Game.registerTab("board", render);
})();
