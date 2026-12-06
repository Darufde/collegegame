// "Offers" tab: scholarship offers, commitments and decommitments.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);

  function card(c, o) {
    const s = CG.UI.schoolById(o.schoolId);
    const cost = CG.Academics.cost(c, s);
    const committed = c.committed && c.committed.schoolId === o.schoolId && c.committed.sport === o.sport;
    const d = CG.CALENDAR[Math.min(o.month, CG.CALENDAR.length - 1)];
    const [early, nsd] = CG.Recruiting.signingMonths(o.sport);
    const div = CG.divisionOf(s);
    const due = o.status === "active" && o.expires != null && !committed ? CG.CALENDAR[o.expires] : null;
    const type = o.kind === "scholarship" ? (CG.Recruiting.headcount(s, o.sport, c.player.gender) ? "head-count sport: full rides" : "equivalency sport: aid is split into partials") : "";
    let actions = "";
    if (o.status === "active" && !c.signed) {
      if (committed) actions = `<span class="tag commit">Committed</span><button class="btn ghost small" data-decommit>Decommit</button>`;
      else if (o.kind !== "walkon") actions = `<button class="btn primary small" data-commit="${c.offers.indexOf(o)}">Commit</button>`;
      else actions = `<span class="muted small">${c.apps.some((a) => a.schoolId === o.schoolId) ? "Your spot is waiting if you're admitted. You'll choose on Decision Day." : "To take this spot, apply and get admitted (Counselor tab)."}</span>`;
      if (o.kind !== "walkon" && CG.Recruiting.lateSigning(c.month)) actions += `<button class="btn primary small" data-sign>Sign ✍️</button>`;
    }
    if (o.status === "signed") actions = `<span class="tag commit">SIGNED</span>`;
    return `<div class="offer-card ${o.status}" style="--team:${s.color}">
      ${CG.UI.logoHTML(s, 64)}
      <div class="o-info">
        <div class="o-name">${esc(s.name)} <span>${esc(s.mascot)}</span></div>
        <div class="o-meta"><span class="div-tag">${div}</span> ${CG.SPORTS[o.sport].icon} ${esc(CG.SPORTS[o.sport].name)} · ${esc(s.confShort)}${o.sport === "football" && s.footballLevel && s.footballLevel !== "D2" ? " · " + s.footballLevel : ""} · program ${CG.Recruiting.strength(s, o.sport, c.player.gender)} · ${esc(s.city)}, ${esc(s.state)}</div>
        <div class="o-deal"><b>${esc(o.label)}</b>${cost.athletic ? ` (≈ ${CG.fmtMoney(cost.athletic)}/yr)` : ""} · offered ${esc(d.month)} ${d.year}${due ? ` · <span class="tag warn">Commit by ${esc(due.month)} ${due.year}</span>` : ""}</div>
        <div class="o-meta">Net cost ≈ <b>${CG.fmtMoney(cost.net)}</b>/yr${type ? ` · ${type}` : ""} · Signing: ${esc(CG.CALENDAR[early].month)} or ${esc(CG.CALENDAR[nsd].month)} ${CG.CALENDAR[nsd].year}</div>
      </div>
      <div class="o-actions">${o.status === "pulled" ? `<span class="tag bad">Pulled</span>` : o.status === "expired" ? `<span class="tag bad">Expired</span>` : o.status === "declined" ? `<span class="tag">Declined</span>` : actions}</div>
    </div>`;
  }

  function render(pane, c) {
    const active = c.offers.filter((o) => o.status === "active" || o.status === "signed");
    const past = c.offers.filter((o) => o.status === "pulled" || o.status === "declined" || o.status === "expired");
    const top = c.player.sports.map((sp) => {
      const map = c.interest[sp.sport] || {};
      const ids = Object.keys(map).sort((a, b) => map[b] - map[a]).slice(0, 5);
      return `<div class="interest-col"><h4>${CG.SPORTS[sp.sport].icon} ${esc(CG.SPORTS[sp.sport].name)}</h4><ul class="hot-list">${ids.map((id) => {
        const s = CG.UI.schoolById(id);
        return `<li style="--team:${s.color}">${CG.UI.logoHTML(s, 26)}<span>${esc(s.name)}</span><b>${Math.round(map[id])}</b></li>`;
      }).join("")}</ul></div>`;
    }).join("");

    pane.innerHTML = `
      <div class="offers-wrap">
        <div class="panel-head"><h3>Offers <span class="muted">${active.length}</span></h3></div>
        ${c.signed ? `<div class="callout">You signed with <b>${esc(CG.UI.schoolById(c.signed.schoolId).name)}</b>. It's binding.</div>`
          : c.committed ? `<div class="callout">You're committed to <b>${esc(CG.UI.schoolById(c.committed.schoolId).name)}</b>. A verbal commitment isn't binding until you sign.</div>`
          : `<p class="hint">Commit any time you have an offer. You can sign during the early signing period (${esc(CG.CALENDAR[CG.KEY_DATES.earlySigning].month)}, or ${esc(CG.CALENDAR[CG.KEY_DATES.earlySigningFootball].month)} for football) or on National Signing Day in February. The signing period stays open through April. Some offers come with a deadline: commit by then or they go to someone else. Partial offers can grow if you keep getting better.</p>`}
        <div class="offer-list">${active.map((o) => card(c, o)).join("") || `<p class="empty">No offers yet. Play well, get on coaches' radar with camps, showcases and film, and keep your grades up.</p>`}</div>
        <div class="panel-head"><h3>Most interested schools</h3></div>
        <div class="interest-cols">${top}</div>
        ${past.length ? `<div class="panel-head"><h3>Past offers</h3></div><div class="offer-list">${past.map((o) => card(c, o)).join("")}</div>` : ""}
      </div>`;

    pane.querySelectorAll("[data-commit]").forEach((b) => b.addEventListener("click", () => {
      const o = c.offers[Number(b.dataset.commit)];
      const s = CG.UI.schoolById(o.schoolId);
      if (c.committed && !confirm(`Decommit from ${CG.UI.schoolById(c.committed.schoolId).name} and commit to ${s.name}?`)) return;
      if (c.committed) CG.Recruiting.decommit(c);
      CG.Recruiting.commit(c, o);
      CG.Game.save();
      CG.UI.modal(`<div class="commit-pop" style="--team:${s.color}">${CG.UI.logoHTML(s, 120)}<h3>Committed!</h3><p>${esc(c.player.firstName)} ${esc(c.player.lastName)} commits to <b>${esc(s.name)}</b>.</p><button class="btn primary" data-close>Let's go</button></div>`, { team: s.color });
      CG.UI.onModalClose(() => CG.Game.renderTab());
    }));
    pane.querySelectorAll("[data-sign]").forEach((b) => b.addEventListener("click", () => {
      c.pending = { type: "signing", month: c.month, national: false, late: true };
      CG.Game.save();
      CG.UI.show("signing");
    }));
    const dc = pane.querySelector("[data-decommit]");
    if (dc) dc.addEventListener("click", () => {
      if (!confirm("Decommit? That school's interest in you will drop.")) return;
      CG.Recruiting.decommit(c); CG.Game.save(); CG.Game.renderTab();
    });
  }

  CG.Game.registerTab("offers", render);
})();
