// "Rankings" tab: your recruiting ranking (stars, national, position, state), the prospects around you,
// and recruiting class rankings for your sport.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);
  let sport = null, division = "D1";

  // National rank over time, on a log scale (No. 1 at the top).
  function sparkline(hist) {
    if (!hist || hist.length < 2) return `<p class="muted small">Your ranking history starts after your first month.</p>`;
    const W = 320, H = 70, ys = hist.map((h) => Math.log10(h.natl));
    const lo = Math.min(...ys) - 0.1, hi = Math.max(...ys) + 0.1;
    const pts = hist.map((h, i) => `${(i / (hist.length - 1) * W).toFixed(1)},${((Math.log10(h.natl) - lo) / (hi - lo) * H).toFixed(1)}`);
    const first = CG.CALENDAR[hist[0].m], last = CG.CALENDAR[hist[hist.length - 1].m];
    return `<svg class="spark" viewBox="-4 -6 ${W + 8} ${H + 12}" preserveAspectRatio="none"><polyline points="${pts.join(" ")}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round"/>
      <circle cx="${pts[pts.length - 1].split(",")[0]}" cy="${pts[pts.length - 1].split(",")[1]}" r="4" fill="var(--accent)"/></svg>
      <div class="spark-axis"><span>${esc(first.short)} ${first.year}</span><span>${esc(last.short)} ${last.year}</span></div>`;
  }

  function render(pane, c) {
    if (!CG.Career.isAthlete(c)) { pane.innerHTML = `<p class="empty">Rankings are for recruited athletes.</p>`; return; }
    if (!sport || !c.player.sports.some((s) => s.sport === sport)) sport = CG.Career.primary(c).sport;
    const me = CG.Rankings.player(c, sport), hist = ((c.rankHist || {})[sport]) || [];
    const prev = hist.length >= 2 ? hist[hist.length - 2].natl : null, last = hist.length ? hist[hist.length - 1].natl : null;
    const move = prev && last ? prev - last : 0;
    const base = CG.sportRating(c.player.attrs, sport), prod = CG.Season.production(c, sport), buzz = ((c.buzz || {})[sport]) || 0;
    const bump = Math.max(0, me.rating - base - prod - buzz);
    const fmt = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)}`;
    const mine = c.signed || c.committed;
    const board = CG.Programs.classBoard(c, sport, division);
    const onBoard = new Set(c.board), offered = new Set(c.offers.filter((o) => o.sport === sport && (o.status === "active" || o.status === "signed")).map((o) => o.schoolId));
    const yours = board.filter((r) => (onBoard.has(r.s.id) || offered.has(r.s.id) || r.you) && r.rank > 25).slice(0, 12);
    const row = (r) => `<li class="${r.you ? "you" : ""}" style="--team:${r.s.color}"><span class="rank">${r.rank}</span>${CG.UI.logoHTML(r.s, 28)}<span class="cr-name">${esc(r.s.name)}
      ${r.you ? `<span class="tag commit">${c.signed ? "Signed" : "Your commit"}</span>` : offered.has(r.s.id) ? `<span class="tag offer">Offered</span>` : onBoard.has(r.s.id) ? `<span class="tag">Top 25</span>` : ""}</span><small>${r.commits} commit${r.commits === 1 ? "" : "s"}</small><b>${Math.round(r.score)}</b></li>`;

    pane.innerHTML = `
      ${c.player.sports.length > 1 ? `<div class="seg">${c.player.sports.map((s) => `<button data-sport="${s.sport}" class="${s.sport === sport ? "on" : ""}">${CG.SPORTS[s.sport].icon} ${esc(CG.SPORTS[s.sport].name)}</button>`).join("")}</div>` : ""}
      <div class="rank-grid">
        <section class="panel rank-card">
          <div class="panel-head"><h3>Your ranking</h3><span class="muted">${esc(CG.SPORTS[sport].name)} · Class of ${CG.CLASS_YEAR}</span></div>
          <div class="rank-stars stars">${CG.starString(me.stars)}</div>
          <div class="rank-nums">
            <div><b>${me.natl}</b><span>National${move ? ` <em class="${move > 0 ? "up" : "down"}">${move > 0 ? "▲" : "▼"}${Math.abs(move)}</em>` : ""}</span></div>
            <div><b>${me.posRank}</b><span>${esc(me.pos || "Position")}</span></div>
            <div><b>${me.stateRank}</b><span>${esc(CG.stateName(c.player.hsState))}</span></div>
          </div>
          ${sparkline(hist)}
          <h4>What the services see</h4>
          <ul class="plain rank-why">
            <li><span>Your ${esc(CG.SPORTS[sport].name.toLowerCase())} rating</span><b>${base}</b></li>
            <li><span>Production on the field</span><b>${fmt(prod)}</b></li>
            <li><span>Camps and showcases</span><b>${fmt(buzz)}</b></li>
            <li><span>Offers from big programs</span><b>${fmt(bump)}</b></li>
            <li class="total"><span>Ranking score</span><b>${me.rating.toFixed(1)}</b></li>
          </ul>
          <p class="muted small">Rankings update every month. A top-300 ranking puts you on every staff's radar without lifting a finger.</p>
        </section>
        <section class="panel">
          <div class="panel-head"><h3>${esc(me.pos || CG.SPORTS[sport].name)} rankings</h3><span class="muted">National</span></div>
          <ol class="pos-list">${CG.Rankings.neighbors(c, sport).map((p) => `<li class="${p.you ? "you" : ""}"><span class="rank">${p.rank}</span>
            <span class="p-name"><b>${esc(p.name)}</b><small>${esc(p.from)}</small></span><span class="stars">${CG.starString(p.stars)}</span>
            <span class="p-school">${p.school ? `${CG.UI.logoHTML(p.school, 24)}<small>${p.signed ? "Signed" : "Committed"}</small>` : `<small class="muted">Uncommitted</small>`}</span></li>`).join("")}</ol>
        </section>
      </div>
      <section class="panel">
        <div class="panel-head"><h3>${CG.SPORTS[sport].icon} ${esc(CG.SPORTS[sport].name)} recruiting class rankings</h3>
          <div class="seg small">${["D1", "D2", "D3"].map((d) => `<button data-div="${d}" class="${d === division ? "on" : ""}">${d}</button>`).join("")}</div></div>
        <div class="class-cols">
          <ol class="class-list">${board.slice(0, 13).map(row).join("")}</ol>
          <ol class="class-list">${board.slice(13, 25).map(row).join("")}</ol>
        </div>
        ${yours.length ? `<h4>Your schools outside the top 25</h4><ol class="class-list">${yours.map(row).join("")}</ol>` : ""}
        <p class="muted small">Classes fill up as the year goes on. ${mine && mine.sport === sport ? "Your commitment counts toward your school's class." : "Commit somewhere and watch your school's class move."}</p>
      </section>`;

    pane.querySelectorAll("[data-sport]").forEach((b) => b.addEventListener("click", () => { sport = b.dataset.sport; render(pane, c); }));
    pane.querySelectorAll("[data-div]").forEach((b) => b.addEventListener("click", () => { division = b.dataset.div; render(pane, c); }));
  }

  CG.Game.registerTab("rankings", render);
})();
