// Signing Day (picks the offer, then hands off to the broadcast in signing-day.js), Decision Day and the final screen.
window.CG = window.CG || {};

(function () {
  const esc = (s) => CG.UI.esc(s);
  const $ = (id) => document.getElementById(id);

  function confetti(container, colors, n) {
    const frag = document.createDocumentFragment();
    for (let i = 0; i < (n || 120); i++) {
      const d = document.createElement("i");
      d.className = "confetti";
      d.style.left = Math.random() * 100 + "%";
      d.style.background = colors[i % colors.length];
      d.style.animationDelay = Math.random() * 1.2 + "s";
      d.style.animationDuration = 2.2 + Math.random() * 2 + "s";
      d.style.setProperty("--x", (Math.random() * 200 - 100) + "px");
      d.style.setProperty("--r", Math.random() * 720 + "deg");
      frag.appendChild(d);
    }
    container.appendChild(frag);
  }

  // ---------- Signing Day ----------
  function renderSigning() {
    const c = CG.Game.get();
    const offers = CG.Recruiting.signable(Object.assign({}, c, { month: c.pending.month }));
    const { national, late } = c.pending;
    // A story this month may have cost you the offer you were going to sign.
    if (!offers.length) { c.pending = null; CG.Game.save(); return CG.UI.show("career"); }
    const committed = c.committed && offers.find((o) => o.schoolId === c.committed.schoolId && o.sport === c.committed.sport);
    const p = c.player;
    // A D3 commitment form isn't tied to a signing period: it comes up when you're admitted.
    const d3Only = offers.every((o) => o.kind === "d3");
    const kicker = d3Only ? "Division III Commitment" : national ? "National Signing Day" : late ? "Signing Period" : "Early Signing Period";
    $("ceremony").innerHTML = `
      <div class="sign-choose">
        <div class="menu-kicker">${kicker} · ${esc(CG.CALENDAR[c.pending.month].month)} ${CG.CALENDAR[c.pending.month].year}</div>
        <h2 class="cer-title">Time to make it official</h2>
        <p class="muted">${committed ? `You're committed to <b>${esc(CG.UI.schoolById(committed.schoolId).name)}</b>. Sign ${committed.kind === "d3" ? "your Division III commitment form" : "your letter"}, or pick a different school.` : `You have ${offers.length} offer${offers.length > 1 ? "s" : ""} you can sign. Pick one, or wait.`}</p>
        ${offers.some((o) => o.kind === "d3") ? `<p class="muted small">The D3 commitment form is a celebration, not a contract. In this game, signing anything is your final choice of school.</p>` : ""}
        <div class="sign-options">${offers.map((o, i) => {
          const s = CG.UI.schoolById(o.schoolId);
          const cost = CG.Academics.cost(c, s);
          return `<button class="sign-option ${o === committed ? "committed" : ""}" data-i="${i}" style="--team:${s.color}">
            ${CG.UI.logoHTML(s, 72)}<b>${esc(s.name)}</b><small>${esc(CG.SPORTS[o.sport].name)} · ${esc(o.kind === "d3" ? "D3 roster spot" : o.label)}</small><small>Net ≈ ${CG.fmtMoney(cost.net)}/yr${cost.nil ? ` · NIL ${CG.fmtMoney(cost.nil)}/yr` : ""}</small>
            ${o === committed ? `<span class="tag commit">Committed</span>` : ""}</button>`;
        }).join("")}</div>
        <button class="btn ghost" id="sign-wait">${d3Only ? "Not now: you can sign it any time before May 1" : late ? "Not now" : national ? "Don't sign yet: the signing period runs through April" : "Wait for National Signing Day"}</button>
      </div>`;
    $("ceremony").querySelectorAll(".sign-option").forEach((b) => b.addEventListener("click", () => {
      const o = offers[Number(b.dataset.i)];
      const real = c.offers.find((x) => x.schoolId === o.schoolId && x.sport === o.sport && x.status === "active");
      signingCeremony(c, real, offers.filter((x) => x !== o));
    }));
    $("sign-wait").addEventListener("click", () => {
      c.pending = null;
      CG.Game.save();
      CG.UI.show("career");
    });
  }

  // Two other schools that recruited you, for the caps on the table. They must sponsor the sport.
  function finalists(c, offer, others) {
    const s = CG.UI.schoolById(offer.schoolId), sport = offer.sport, g = c.player.gender;
    const out = [], seen = new Set([s.id]);
    const push = (id) => {
      if (out.length >= 2 || seen.has(id)) return;
      const x = CG.UI.schoolById(id);
      if (x && CG.Recruiting.sponsors(x, sport, g)) { seen.add(id); out.push(x); }
    };
    others.forEach((o) => push(o.schoolId));
    c.offers.filter((o) => o.sport === sport).forEach((o) => push(o.schoolId));
    Object.entries(c.interest[sport] || {}).sort((a, b) => b[1] - a[1]).forEach(([id]) => push(id));
    window.SCHOOLS.filter((x) => CG.Recruiting.sponsors(x, sport, g)).sort(() => Math.random() - 0.5).forEach((x) => push(x.id));
    return out;
  }

  function signingCeremony(c, offer, others) {
    const s = CG.UI.schoolById(offer.schoolId);
    const decoys = finalists(c, offer, others);
    const { national, late, month } = c.pending;
    const shown = Object.assign({}, offer);
    // It's official in the save before the show starts.
    CG.Recruiting.sign(c, offer);
    if (!c.apps.some((a) => a.schoolId === s.id)) c.apps.push({ schoolId: s.id, plan: "Athletic", origPlan: "Athletic", major: c.player.major, status: "accepted", athletic: true });
    else { const a = c.apps.find((x) => x.schoolId === s.id); a.status = "accepted"; a.athletic = true; }
    c.pending = null;
    CG.Game.save();
    CG.SigningDay.play($("ceremony"), { career: c, offer: shown, school: s, decoys, national, late, month }, () => CG.UI.show("career"));
  }

  // ---------- Decision Day ----------
  // A scholarship offer you never signed still stands: you can sign it on Decision Day and the
  // athletic department handles admission, so it counts even without an application. A D3 roster
  // spot is different: it only counts where you got in.
  const openOffer = (c, id) => c.offers.find((o) => o.schoolId === id && o.status === "active" && o.kind !== "walkon" && o.kind !== "d3" && CG.Recruiting.committable(o));
  const d3Offer = (c, id) => c.offers.find((o) => o.schoolId === id && o.status === "active" && o.kind === "d3");

  function options(c) {
    const out = [];
    const primary = CG.Career.isAthlete(c) ? CG.Career.primary(c) : null;
    const ids = c.apps.filter((a) => a.status === "accepted").map((a) => a.schoolId);
    if (!c.signed) for (const o of c.offers) if (openOffer(c, o.schoolId) === o && !ids.includes(o.schoolId)) ids.push(o.schoolId);
    for (const id of ids) {
      const s = CG.UI.schoolById(id), a = c.apps.find((x) => x.schoolId === id && x.status === "accepted") || null;
      const offer = !c.signed && (openOffer(c, id) || (a && d3Offer(c, id)));
      let role = "student", roleLabel = "Student";
      if (c.signed && c.signed.schoolId === s.id) { role = "signed"; roleLabel = `${CG.SPORTS[c.signed.sport].name} · ${c.signed.kind === "d3" ? "D3 roster spot" : c.signed.label}`; }
      else if (offer && offer.kind === "d3") { role = "offer"; roleLabel = `${CG.SPORTS[offer.sport].name} · D3 roster spot (sign today)`; }
      else if (offer) { role = "offer"; roleLabel = `${CG.SPORTS[offer.sport].name} · ${offer.label} (sign today)`; }
      else if (primary && CG.Recruiting.sponsors(s, primary.sport, c.player.gender)) {
        const walk = c.offers.find((o) => o.schoolId === s.id && o.kind === "walkon" && o.status === "active");
        const interest = (c.interest[primary.sport] || {})[s.id] || 0;
        if (walk || interest >= 50) { role = "walkon"; roleLabel = `${CG.SPORTS[primary.sport].name} preferred walk-on`; }
      }
      out.push({ s, app: a, role, roleLabel, offer: offer || null, cost: CG.Academics.cost(c, s) });
    }
    return out;
  }

  function fallbackSchools(c) {
    return window.SCHOOLS.filter((s) => (s.admitRate == null || s.admitRate >= 0.85) && CG.regionOf(s.state) === CG.regionOf(c.player.hsState))
      .sort((a, b) => (b.state === c.player.hsState) - (a.state === c.player.hsState) || (a.tuitionIn || 0) - (b.tuitionIn || 0)).slice(0, 3);
  }

  function renderDecision() {
    const c = CG.Game.get();
    let opts = options(c);
    const locked = !!c.signed;
    if (locked) opts = opts.filter((o) => o.role === "signed");
    let fallback = false;
    if (!opts.length) {
      fallback = true;
      opts = fallbackSchools(c).map((s) => ({ s, app: null, role: "student", roleLabel: "Late rolling admission", cost: CG.Academics.cost(c, s) }));
    }
    $("decision").innerHTML = `
      <div class="decision-wrap">
        <h2 class="cer-title">Where are you going?</h2>
        <p class="muted">${locked ? `You signed with ${esc(CG.UI.schoolById(c.signed.schoolId).name)}, so that's your home. Pick your major and make it official.`
          : fallback ? "No acceptances this time. A few schools near home still have rolling admission open." : "Compare your options. Cost is per year after scholarships and merit aid."}</p>
        <div class="decision-grid">${opts.map((o, i) => `
          <label class="dec-card" style="--team:${o.s.color}">
            <input type="radio" name="dec" value="${i}" ${i === 0 ? "checked" : ""}>
            ${CG.UI.logoHTML(o.s, 80)}
            <b>${esc(o.s.name)}</b><small>${esc(o.s.city)}, ${esc(o.s.state)} · ${esc(o.s.confShort)}</small>
            <span class="tag ${o.role === "signed" ? "commit" : o.role === "walkon" || o.role === "offer" ? "offer" : ""}">${esc(o.roleLabel)}</span>
            <dl><dt>Sticker</dt><dd>${CG.fmtMoney(o.cost.sticker)}</dd>
              ${o.cost.athletic ? `<dt>Athletic aid</dt><dd>−${CG.fmtMoney(o.cost.athletic)}</dd>` : ""}
              ${o.cost.merit ? `<dt>Merit aid</dt><dd>−${CG.fmtMoney(o.cost.merit)}</dd>` : ""}
              <dt>You pay</dt><dd><b>${CG.fmtMoney(o.cost.net)}</b>/yr</dd>
              ${o.cost.nil && (o.role === "signed" || o.role === "offer") ? `<dt>NIL</dt><dd class="nil">+${CG.fmtMoney(o.cost.nil)}/yr</dd>` : ""}
              <dt>Grad rate</dt><dd>${o.s.gradRate != null ? Math.round(o.s.gradRate * 100) + "%" : "—"}</dd></dl>
          </label>`).join("")}</div>
        <label class="field major-pick">Your major<select id="dec-major">${CG.majorOptions((opts[0] && opts[0].app && opts[0].app.major) || c.player.major)}</select></label>
        <button class="btn primary big" id="dec-go">Make it official 🎓</button>
      </div>`;
    $("dec-go").addEventListener("click", () => {
      const o = opts[Number(document.querySelector('input[name="dec"]:checked').value)];
      if (o.role === "offer") {
        // Signing the standing offer makes it official.
        CG.Recruiting.sign(c, o.offer);
        o.role = "signed";
        o.roleLabel = `${CG.SPORTS[o.offer.sport].name} · ${o.offer.kind === "d3" ? "D3 roster spot" : o.offer.label}`;
        if (!c.apps.some((a) => a.schoolId === o.s.id)) c.apps.push({ schoolId: o.s.id, plan: "Athletic", origPlan: "Athletic", major: c.player.major, status: "accepted", athletic: true });
      }
      c.finished = { schoolId: o.s.id, major: $("dec-major").value, role: o.role, roleLabel: o.roleLabel, net: o.cost.net, nil: o.role === "signed" ? CG.Academics.cost(c, o.s).nil : 0,
        sport: o.role === "signed" ? c.signed.sport : o.role === "walkon" ? CG.Career.primary(c).sport : null };
      c.pending = null;
      CG.Game.save();
      CG.UI.show("final");
    });
  }

  // ---------- Final ----------
  function renderFinal() {
    const c = CG.Game.get();
    const f = c.finished, s = CG.UI.schoolById(f.schoolId), p = c.player;
    const offers = c.offers.filter((o) => o.status !== "pulled").length;
    const accepted = c.apps.filter((a) => a.status === "accepted").length;
    const seasons = Object.values(c.seasons);
    $("final").innerHTML = `
      <div class="final-stage" style="--team:${s.color};--team-alt:${s.altColor}">
        <div class="confetti-layer" id="final-confetti"></div>
        <div class="final-card">
          ${CG.UI.logoHTML(s, 180)}
          <div class="menu-kicker">Class of ${CG.CLASS_YEAR + 4}</div>
          <h1>${esc(p.firstName)} ${esc(p.lastName)}</h1>
          <h2>${esc(s.name)} ${esc(s.mascot)}</h2>
          <p class="final-role">${esc(f.roleLabel)} · ${esc(f.major)} major</p>
          <div class="final-stats">
            <div><b>${c.gpa.toFixed(2)}</b><span>Final GPA</span></div>
            <div><b>${c.satBest || "—"}</b><span>Best SAT</span></div>
            ${CG.Career.isAthlete(c) ? `<div><b>${offers}</b><span>Offers</span></div>` : ""}
            <div><b>${accepted}</b><span>Acceptances</span></div>
            <div><b>${CG.fmtMoney(f.net)}</b><span>Cost / yr</span></div>
            ${f.nil ? `<div><b>${CG.fmtMoney(f.nil)}</b><span>NIL / yr</span></div>` : ""}
          </div>
          ${seasons.length ? `<ul class="plain final-seasons">${seasons.map((x) => `<li>${CG.SPORTS[x.sport].icon} ${esc(Object.keys(c.seasons).find((k) => c.seasons[k] === x).split(":")[1])} ${esc(CG.SPORTS[x.sport].name)} (${x.w}-${x.l}): ${esc(CG.Season.summary(x.sport, x.pos, x.totals))}</li>`).join("")}</ul>` : ""}
          <div class="final-actions"><button class="btn ghost" data-nav-final="menu">Main Menu</button><button class="btn primary" data-nav-final="builder">New Career</button></div>
        </div>
      </div>`;
    confetti($("final-confetti"), [s.color, s.altColor, "#ffffff"], 140);
    $("final").querySelectorAll("[data-nav-final]").forEach((b) => b.addEventListener("click", () => CG.UI.show(b.dataset.navFinal)));
  }

  CG.UI.onShow("signing", renderSigning);
  CG.UI.onShow("decision", renderDecision);
  CG.UI.onShow("final", renderFinal);
})();
