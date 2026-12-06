// "Stats" tab: season lines, game logs, attributes and academics.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);

  function render(pane, c) {
    const seasons = Object.values(c.seasons);
    const seasonHtml = seasons.map((s) => {
      const sp = CG.SPORTS[s.sport];
      const grade = Object.keys(c.seasons).find((k) => c.seasons[k] === s).split(":")[1];
      return `<section class="panel">
        <div class="panel-head"><h3>${sp.icon} ${esc(grade)} ${esc(sp.name)} <span class="muted">${esc(s.pos)} · ${s.w}-${s.l}</span></h3></div>
        <div class="season-line big">${esc(CG.Season.summary(s.sport, s.pos, s.totals))}</div>
        <details><summary>Game log (${s.games.length})</summary>
          <table class="log"><tbody>${s.games.map((g) => {
            const st = g.stats.mark ? `${g.stats.mark[0]} ${CG.Season.fmtMark(g.stats.mark[1], g.stats.mark[2])}` : Object.entries(g.stats).map(([k, v]) => `${v} ${k.replace("*", "")}`).join(", ");
            return `<tr class="${g.win ? "w" : "l"}"><td>${esc(CG.CALENDAR[g.month].short)}</td><td>${esc(g.score)}</td><td>${esc(g.opp)}</td><td>${esc(st)}</td></tr>`;
          }).join("")}</tbody></table>
        </details>
      </section>`;
    }).join("");

    const attrRows = (group) => Object.entries(CG.ATTRS[group]).map(([k, [label]]) => {
      const v = c.player.attrs[k], d = v - (c.startAttrs ? c.startAttrs[k] : v);
      return `<div class="attr-line"><span>${label}</span><div class="bar"><i style="width:${(v - 20) / 0.79}%"></i></div><b>${v}</b><small class="${d > 0 ? "up" : ""}">${d > 0 ? "+" + d : ""}</small></div>`;
    }).join("");

    const ratings = c.player.sports.map((s) => {
      const r = CG.Recruiting.effRating(c, s.sport), rk = CG.Rankings.player(c, s.sport);
      return `<li>${CG.SPORTS[s.sport].icon} ${esc(CG.SPORTS[s.sport].name)} (${esc(s.position)}): <span class="stars">${CG.starString(rk.stars)}</span> ${Math.round(r)} rating · No. ${rk.natl} nationally · No. ${rk.posRank} ${esc(s.position)}</li>`;
    }).join("");

    pane.innerHTML = `
      <div class="stats-grid">
        <div>
          ${c.player.sports.length ? `<section class="panel"><div class="panel-head"><h3>Recruiting ratings</h3></div><ul class="plain">${ratings}</ul></section>` : ""}
          ${seasonHtml || (c.player.sports.length ? `<section class="panel"><p class="muted">No games played yet.</p></section>` : "")}
          <section class="panel"><div class="panel-head"><h3>Academics</h3></div>
            <ul class="plain">
              <li>📄 Cumulative GPA: <b>${c.gpa.toFixed(2)}</b> over ${c.semesters} semesters</li>
              <li>✏️ SAT: ${c.satScores.length ? c.satScores.map((s) => `${s.score} (${esc(CG.CALENDAR[s.month].short)})`).join(", ") + ` · best <b>${c.satBest}</b>` : `not taken yet · projected ${CG.Academics.projectedSAT(c)}`}</li>
              <li>✍️ Essay: ${Math.round(c.essay * 100)}% · 🤝 Activities: ${Math.round(c.activities * 100)}%</li>
              <li>🚗 Campus visits: ${c.visited.length} · ✈️ Official visits: ${c.officialVisits.length}/${CG.MAX_OFFICIAL_VISITS}</li>
            </ul>
          </section>
        </div>
        <section class="panel">
          <div class="panel-head"><h3>Attributes</h3><span class="muted">change since junior August</span></div>
          <h4 class="sub-title">Athletic</h4>${attrRows("athletic")}
          <h4 class="sub-title">Academic</h4>${attrRows("academic")}
        </section>
      </div>`;
  }

  CG.Game.registerTab("season", render);

  // Inbox tab lives here too: it's small.
  CG.Game.registerTab("inbox", (pane, c) => {
    pane.innerHTML = `<div class="inbox">${c.inbox.map((m) => {
      const s = m.from ? CG.UI.schoolById(m.from) : null;
      const d = CG.CALENDAR[Math.min(m.month, CG.CALENDAR.length - 1)];
      return `<div class="mail ${m.kind} ${m.read ? "" : "unread"}" ${s ? `style="--team:${s.color}"` : ""}>
        ${s ? CG.UI.logoHTML(s, 36) : `<span class="mail-icon">📢</span>`}
        <div><div class="mail-title">${esc(m.title)}</div><div class="mail-body">${esc(m.body)}</div></div>
        <small class="muted">${esc(d.short)} ${d.year}</small></div>`;
    }).join("") || `<p class="empty">No messages.</p>`}</div>`;
  });
})();
