// "Offers" tab: scholarship offers, commitments and decommitments.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);
  const picked = new Set(); // offers ticked for comparison (by index in career.offers)

  function card(c, o) {
    const s = CG.UI.schoolById(o.schoolId);
    const cost = CG.Academics.cost(c, s);
    const committed = c.committed && c.committed.schoolId === o.schoolId && c.committed.sport === o.sport;
    const d = CG.CALENDAR[Math.min(o.month, CG.CALENDAR.length - 1)];
    const [early, nsd] = CG.Recruiting.signingMonths(o.sport);
    const div = CG.divisionOf(s);
    const due = o.status === "active" && o.expires != null && !committed ? CG.CALENDAR[o.expires] : null;
    const type = o.kind === "scholarship" ? (CG.Recruiting.headcount(s, o.sport, c.player.gender) ? "head-count sport: full rides" : "equivalency sport: aid is split into partials")
      : o.kind === "d3" ? "Division III: no athletic scholarships, so your aid is merit and need-based" : "";
    const ok = CG.Recruiting.committable(o), idx = c.offers.indexOf(o);
    const app = c.apps.find((a) => a.schoolId === o.schoolId && a.status !== "withdrawn");
    let actions = "";
    if (o.status === "active" && !c.signed) {
      if (committed) actions = `<span class="tag commit">Committed</span><button class="btn ghost small" data-decommit>Decommit</button>`;
      else if (o.kind === "walkon") actions = `<span class="muted small">${app ? "Your spot is waiting if you're admitted. You'll choose on Decision Day." : "To take this spot, apply and get admitted (Counselor tab)."}</span>`;
      else if (ok) actions = `<button class="btn primary small" data-commit="${idx}">Commit</button>`;
      else actions = `<span class="tag warn" title="${esc(CG.Recruiting.condText(c, o))}">Not committable yet</span>`;
      const canSign = ok && o.kind !== "walkon" && (o.kind === "d3" ? CG.Recruiting.admitted(c, o.schoolId) : CG.Recruiting.lateSigning(c.month));
      if (canSign) actions += `<button class="btn primary small" data-sign>${o.kind === "d3" ? "Sign D3 form ✍️" : "Sign ✍️"}</button>`;
      if (CG.Recruiting.canAsk(c, o)) actions += `<button class="btn ghost small" data-ask="${idx}">Ask for more</button>`;
    }
    if (o.status === "signed") actions = `<span class="tag commit">SIGNED</span>`;
    const live = o.status === "active" || o.status === "signed";
    if (live) actions += `<button class="btn ghost small" data-depth="${idx}">Depth chart</button><label class="cmp-pick"><input type="checkbox" data-pick="${idx}" ${picked.has(idx) ? "checked" : ""}> Compare</label>`;
    const nil = CG.Programs.nilOf(c, o), co = CG.Programs.coach(c, s, o.sport), cr = live ? CG.Programs.classRank(c, s, o.sport) : null;
    const v = (c.visitLog || {})[s.id];
    const extra = [
      `Coach ${esc(co.name)}${co.isNew ? ` <span class="tag warn">New coach</span>` : ""}${co.hot ? ` <span class="tag bad">Hot seat</span>` : ""}`,
      cr ? `Class rank No. ${cr.rank} (${div})` : "",
      v && v.grade ? `Visit grade <b>${esc(v.grade)}</b>` : "",
    ].filter(Boolean).join(" · ");
    // What's standing between you and this offer: a condition, or (D3) getting admitted.
    let note = "";
    if (o.status === "active" && o.cond && !o.cond.met) note = `<div class="o-cond">🔒 ${esc(CG.Recruiting.condText(c, o))}</div>`;
    else if (o.status === "active" && o.kind === "d3" && !c.signed) {
      const st = !app ? "Apply on the Counselor tab: the coach will back your application." : app.status === "accepted" ? "You're admitted! Sign your D3 commitment form whenever you're ready."
        : app.status === "denied" ? "Admissions said no, even with the coach's support." : `Application ${app.status === "draft" ? "on your list" : app.status}${app.plan ? ` (${app.origPlan || app.plan})` : ""}, with the coach's support.`;
      note = `<div class="o-cond ${app && app.status === "accepted" ? "good" : ""}">🎓 ${esc(st)}</div>`;
    }
    if (o.asked != null && o.status === "active") note += `<div class="o-meta muted">You asked for more in ${esc(CG.CALENDAR[o.asked].month)}.</div>`;
    return `<div class="offer-card ${o.status}" style="--team:${s.color}">
      ${CG.UI.logoHTML(s, 64)}
      <div class="o-info">
        <div class="o-name">${esc(s.name)} <span>${esc(s.mascot)}</span></div>
        <div class="o-meta"><span class="div-tag">${div}</span> ${CG.SPORTS[o.sport].icon} ${esc(CG.SPORTS[o.sport].name)} · ${esc(s.confShort)}${o.sport === "football" && CG.footballTag(s) ? " · " + CG.footballTag(s) : ""} · program ${CG.Recruiting.strength(s, o.sport, c.player.gender)} · ${esc(s.city)}, ${esc(s.state)}</div>
        <div class="o-deal"><b>${esc(o.label)}</b>${cost.athletic ? ` (≈ ${CG.fmtMoney(cost.athletic)}/yr)` : ""}${nil ? ` · <span class="nil">NIL ${CG.fmtMoney(nil)}/yr</span>` : ""} · offered ${esc(d.month)} ${d.year}${due ? ` · <span class="tag warn">Commit by ${esc(due.month)} ${due.year}</span>` : ""}</div>
        <div class="o-meta">Net cost ≈ <b>${CG.fmtMoney(cost.net)}</b>/yr${cost.merit ? ` after ${CG.fmtMoney(cost.merit)} merit aid` : ""}${type ? ` · ${type}` : ""} · ${o.kind === "d3" ? "Signing: a D3 commitment form once you're admitted" : `Signing: ${esc(CG.CALENDAR[early].month)} or ${esc(CG.CALENDAR[nsd].month)} ${CG.CALENDAR[nsd].year}`}</div>
        <div class="o-meta">${extra}</div>
        ${note}
      </div>
      <div class="o-actions">${o.status === "pulled" ? `<span class="tag bad">Pulled</span>` : o.status === "expired" ? `<span class="tag bad">Expired</span>` : o.status === "declined" ? `<span class="tag">Declined</span>` : actions}</div>
    </div>`;
  }

  function render(pane, c) {
    // Forget picks that are no longer live offers (pulled, expired, another career).
    for (const i of [...picked]) { const o = c.offers[i]; if (!o || (o.status !== "active" && o.status !== "signed")) picked.delete(i); }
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
          : `<p class="hint">Commit any time you have an offer. You can sign during the early signing period (${esc(CG.CALENDAR[CG.KEY_DATES.earlySigning].month)}, or ${esc(CG.CALENDAR[CG.KEY_DATES.earlySigningFootball].month)} for football) or on National Signing Day in February. The signing period stays open through April. Some offers come with a deadline: commit by then or they go to someone else. Others come with strings attached (a camp, a test score, an early application) and open up once you meet them. Partial offers can grow if you keep getting better, and you can ask each school once for more. Division III schools can't give athletic scholarships: their offer is a roster spot and the coach's support in admissions.</p>`}
        ${active.length > 1 ? `<div class="compare-bar"><span class="muted">Tick two or three offers to see them side by side.</span><button class="btn primary small" id="cmp-go" ${picked.size < 2 ? "disabled" : ""}>Compare (${picked.size})</button></div>` : ""}
        <div class="offer-list">${active.map((o) => card(c, o)).join("") || `<p class="empty">No offers yet. Play well, get on coaches' radar with camps, showcases and film, and keep your grades up.</p>`}</div>
        <div class="panel-head"><h3>Most interested schools</h3></div>
        <div class="interest-cols">${top}</div>
        ${past.length ? `<div class="panel-head"><h3>Past offers</h3></div><div class="offer-list">${past.map((o) => card(c, o)).join("")}</div>` : ""}
      </div>`;

    pane.querySelectorAll("[data-ask]").forEach((b) => b.addEventListener("click", () => {
      const o = c.offers[Number(b.dataset.ask)], s = CG.UI.schoolById(o.schoolId);
      const what = CG.Recruiting.canAsk(c, o);
      if (!what || !confirm(`Ask ${s.name} for ${what === "money" ? "a bigger scholarship" : "more NIL money"}? You only get one ask, and a staff that isn't sold on you may not like it.`)) return;
      const res = CG.Recruiting.askMore(c, o);
      CG.Game.save();
      CG.UI.modal(`<div class="commit-pop" style="--team:${s.color}">${CG.UI.logoHTML(s, 96)}<h3>${res.ok ? "They said yes" : "They said no"}</h3><p>${esc(res.text)}</p><button class="btn primary" data-close>OK</button></div>`, { team: s.color });
      CG.UI.onModalClose(() => CG.Game.renderTab());
    }));
    pane.querySelectorAll("[data-commit]").forEach((b) => b.addEventListener("click", () => {
      const o = c.offers[Number(b.dataset.commit)];
      const s = CG.UI.schoolById(o.schoolId);
      if (!CG.Recruiting.committable(o)) return;
      if (c.committed && !confirm(`Decommit from ${CG.UI.schoolById(c.committed.schoolId).name} and commit to ${s.name}?`)) return;
      if (c.committed) CG.Recruiting.decommit(c);
      CG.Recruiting.commit(c, o);
      CG.Game.save();
      CG.UI.modal(`<div class="commit-pop" style="--team:${s.color}">${CG.UI.logoHTML(s, 120)}<h3>Committed!</h3><p>${esc(c.player.firstName)} ${esc(c.player.lastName)} commits to <b>${esc(s.name)}</b>.</p><button class="btn primary" data-close>Let's go</button></div>`, { team: s.color });
      CG.UI.onModalClose(() => CG.Game.renderTab());
    }));
    pane.querySelectorAll("[data-depth]").forEach((b) => b.addEventListener("click", () => CG.Compare.depth(c, c.offers[Number(b.dataset.depth)])));
    pane.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("change", () => {
      const i = Number(b.dataset.pick);
      if (b.checked) { if (picked.size >= 3) { b.checked = false; alert("Compare up to three offers at a time."); return; } picked.add(i); } else picked.delete(i);
      const go = pane.querySelector("#cmp-go");
      if (go) { go.disabled = picked.size < 2; go.textContent = `Compare (${picked.size})`; }
    }));
    const go = pane.querySelector("#cmp-go");
    if (go) go.addEventListener("click", () => CG.Compare.open(c, [...picked].map((i) => c.offers[i])));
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
