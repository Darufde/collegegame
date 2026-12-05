// Shared UI helpers: screen switching, logos, player card.
window.CG = window.CG || {};

CG.UI = (function () {
  const screenHandlers = {};

  function show(name, arg) {
    document.querySelectorAll(".screen").forEach((s) => s.classList.remove("active"));
    const screen = document.getElementById("screen-" + name);
    screen.classList.add("active");
    window.scrollTo(0, 0);
    if (screenHandlers[name]) screenHandlers[name](arg);
  }

  function onShow(name, fn) {
    screenHandlers[name] = fn;
  }

  function esc(str) {
    return String(str == null ? "" : str).replace(/[&<>"']/g, (c) => (
      { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
    ));
  }

  function initials(school) {
    return (school.abbr || school.name).slice(0, 4);
  }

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

  function schoolById(id) {
    return window.SCHOOLS.find((s) => s.id === id);
  }

  function hometown(city, state, country) {
    if (state === CG.OUTSIDE_US) return [city, country || "Abroad"].filter(Boolean).join(", ");
    return [city, state].filter(Boolean).join(", ");
  }

  // Broadcast-style player card used in the builder preview and the hub.
  function playerCard(p) {
    const acad = CG.academics(p.attrs);
    const primary = p.sports.find((s) => s.primary) || p.sports[0];
    const name = (p.firstName || p.lastName) ? `${p.firstName} ${p.lastName}`.trim() : "Your Name";
    const legacy = p.legacy ? schoolById(p.legacy) : null;
    const pos = primary && primary.position ? primary.position : "ATH";

    let sportsHtml = p.sports.length
      ? p.sports.map((s) => {
          const sp = CG.SPORTS[s.sport];
          const r = CG.sportRating(p.attrs, s.sport);
          return `<li class="${s.primary ? "primary" : ""}">
            <span>${sp.icon} ${esc(sp.name)}${s.position ? " · " + esc(s.position) : ""}</span>
            <span class="stars" title="${r} rating">${CG.starString(CG.stars(r))}</span>
          </li>`;
        }).join("")
      : `<li class="muted">No sports picked yet</li>`;

    return `
      <div class="card-head">
        <div class="card-number">${p.jersey !== "" && p.jersey != null ? "#" + esc(p.jersey) : "#"}</div>
        <div>
          <div class="card-pos">${esc(pos)} · Class of ${esc(p.classYear)}</div>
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
        <div class="${acad.eligible ? "" : "bad"}"><b>${acad.gpa.toFixed(2)}</b><span>GPA</span></div>
        <div><b>${acad.sat}</b><span>SAT</span></div>
      </div>
      <div class="card-label ${acad.eligible ? "" : "bad"}">${esc(acad.label)}</div>
      <ul class="card-sports">${sportsHtml}</ul>
    `;
  }

  return { show, onShow, esc, logo, schoolById, playerCard, hometown };
})();
