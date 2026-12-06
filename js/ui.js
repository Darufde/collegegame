// Shared UI helpers: screen switching, modal, logos, player card.
window.CG = window.CG || {};

CG.UI = (function () {
  const screenHandlers = {};
  let current = "menu";

  function show(name, arg) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    document.getElementById("screen-" + name).classList.add("active");
    window.scrollTo(0, 0);
    const prev = current;
    current = name;
    if (screenHandlers[name]) screenHandlers[name](arg, prev);
  }

  function onShow(name, fn) { screenHandlers[name] = fn; }
  function currentScreen() { return current; }

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  // Generic modal. content: HTML string or element. Returns the box element.
  function modal(content, opts) {
    opts = opts || {};
    const m = document.getElementById("modal");
    const box = document.getElementById("modal-box");
    box.className = "modal-box " + (opts.className || "");
    box.style.removeProperty("--team");
    if (opts.team) box.style.setProperty("--team", opts.team);
    box.innerHTML = "";
    if (typeof content === "string") box.innerHTML = content; else box.appendChild(content);
    m.hidden = false;
    m.dataset.locked = opts.locked ? "1" : "";
    box.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeModal));
    return box;
  }
  function closeModal() {
    const m = document.getElementById("modal");
    m.hidden = true;
    if (m._onClose) { const f = m._onClose; m._onClose = null; f(); }
  }
  function onModalClose(fn) { document.getElementById("modal")._onClose = fn; }

  function initials(school) { return (school.abbr || school.name).slice(0, 4); }

  // Logo with a colored-badge fallback if the image is missing.
  function logo(school, size) {
    const wrap = document.createElement("div");
    wrap.className = "logo";
    wrap.style.width = wrap.style.height = size + "px";
    const badge = () => {
      wrap.innerHTML = "";
      wrap.classList.add("logo-badge");
      wrap.style.background = school.color;
      wrap.style.color = school.altColor;
      wrap.style.fontSize = Math.round(size / 3.2) + "px";
      wrap.textContent = initials(school);
    };
    // Prefer the dark-background version of the logo; fall back to the regular one, then a badge.
    const sources = [school.logoDark, school.logo].filter(Boolean);
    if (!sources.length) { badge(); return wrap; }
    const img = document.createElement("img");
    img.src = sources.shift();
    img.alt = school.name + " logo";
    img.loading = "lazy";
    img.onerror = () => (sources.length ? (img.src = sources.shift()) : badge());
    wrap.appendChild(img);
    return wrap;
  }
  function logoHTML(school, size) {
    const src = school.logoDark || school.logo;
    return `<img class="logo-img" src="${esc(src)}" alt="" width="${size}" height="${size}" loading="lazy" onerror="this.style.visibility='hidden'">`;
  }

  let byId = null;
  function schoolById(id) {
    if (!byId) { byId = {}; window.SCHOOLS.forEach((s) => (byId[s.id] = s)); }
    return byId[id];
  }

  function hometown(city, state, country) {
    if (state === CG.OUTSIDE_US) return country || "Abroad";
    return [city, state].filter(Boolean).join(", ");
  }

  // Broadcast-style player card. Pass a career to show live GPA/SAT instead of the starting projection.
  function playerCard(p, career) {
    const acad = CG.academics(p.attrs);
    const gpa = career ? career.gpa : acad.gpa;
    const sat = career ? career.satBest : null;
    const eligible = gpa >= 2.3;
    const primary = p.sports.find((s) => s.primary) || p.sports[0];
    const name = (p.firstName || p.lastName) ? `${p.firstName} ${p.lastName}`.trim() : "Your Name";
    const legacy = p.legacy ? schoolById(p.legacy) : null;
    const pos = primary && primary.position ? primary.position : (p.academicRoute ? "Student" : "ATH");

    const sportsHtml = p.sports.length
      ? p.sports.map((s) => {
          const sp = CG.SPORTS[s.sport];
          const r = career ? Math.round(CG.Recruiting.effRating(career, s.sport)) : CG.sportRating(p.attrs, s.sport);
          return `<li class="${s.primary ? "primary" : ""}">
            <span>${sp.icon} ${esc(sp.name)}${s.position ? " · " + esc(s.position) : ""}</span>
            <span class="stars" title="${r} rating">${CG.starString(career ? CG.Rankings.player(career, s.sport).stars : CG.stars(r))}</span>
          </li>`;
        }).join("")
      : `<li class="muted">${p.academicRoute ? "📚 Academic route: no sports" : "No sports picked yet"}</li>`;

    return `
      <div class="card-head">
        ${CG.SigningDay && CG.SigningDay.portrait ? `<div class="card-avatar">${CG.SigningDay.portrait(p, "head")}</div>` : ""}
        <div class="card-number">${p.jersey !== "" && p.jersey != null ? "#" + esc(p.jersey) : "#"}</div>
        <div>
          <div class="card-pos">${esc(pos)} · Class of ${CG.CLASS_YEAR}</div>
          <div class="card-name">${esc(name)}</div>
          ${p.nickname ? `<div class="card-nick">"${esc(p.nickname)}"</div>` : ""}
        </div>
      </div>
      <dl class="card-facts">
        <dt>High school</dt><dd>${esc(p.hsName || "—")}</dd>
        <dt>Hometown</dt><dd>${esc(hometown(p.hsCity, p.hsState)) || "—"}</dd>
        <dt>Family from</dt><dd>${esc([hometown(p.parent1City, p.parent1State, p.parent1Country), hometown(p.parent2City, p.parent2State, p.parent2Country)].filter(Boolean).join(" / ")) || "—"}</dd>
        <dt>Major</dt><dd>${esc(p.major || "—")}</dd>
        ${legacy ? `<dt>Legacy</dt><dd>${esc(legacy.name)}</dd>` : ""}
      </dl>
      <div class="card-stats">
        <div><b>${CG.athleticOverall(p.attrs)}</b><span>ATH OVR</span></div>
        <div class="${eligible ? "" : "bad"}"><b>${gpa.toFixed(2)}</b><span>GPA</span></div>
        <div><b>${sat || acad.sat}</b><span>${sat ? "SAT" : "PROJ SAT"}</span></div>
      </div>
      <div class="card-label ${eligible ? "" : "bad"}">${eligible ? esc(acad.label === "NCAA ineligible" ? "Qualifier" : acad.label) : "Below NCAA 2.3 minimum"}</div>
      <ul class="card-sports">${sportsHtml}</ul>
    `;
  }

  return { show, onShow, currentScreen, esc, modal, closeModal, onModalClose, logo, logoHTML, schoolById, playerCard, hometown };
})();
