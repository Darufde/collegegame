// Character builder: seven-step wizard with a live player card.
window.CG = window.CG || {};

CG.Builder = (function () {
  const STEPS = ["Identity", "Look", "Roots", "Academics", "Sports", "Attributes", "Review"];
  let p = null;          // player being built
  let step = 0;
  let maxReached = 0;
  const form = () => document.getElementById("builder-form");
  const $ = (id) => document.getElementById(id);

  function newPlayer() {
    return {
      firstName: "", lastName: "", gender: "", jersey: "", nickname: "",
      hsName: "", hsCity: "", hsState: "",
      parent1City: "", parent1State: "", parent1Country: "",
      parent2City: "", parent2State: "", parent2Country: "",
      legacy: "", major: "Undecided", major2: "Undecided",
      sports: [], academicRoute: false,
      attrs: CG.defaultAttrs(),
      look: CG.defaultLook("")
    };
  }

  // ---------- one-time setup of selects ----------
  function fillSelects() {
    const stateOpts = CG.STATES.map(([c, n]) => `<option value="${c}">${n}</option>`).join("");
    form().querySelectorAll(".state-select").forEach((sel) => {
      const isParent = sel.classList.contains("parent-state");
      const isParent2 = sel.name === "parent2State";
      sel.innerHTML =
        `<option value="">${isParent2 ? "— Not applicable —" : "Choose…"}</option>` +
        stateOpts +
        (isParent ? `<option value="${CG.OUTSIDE_US}">Outside the U.S.</option>` : "");
    });
    form().querySelectorAll(".country-select").forEach((sel) => {
      sel.innerHTML = `<option value="">Choose…</option>` + CG.COUNTRIES.map((c) => `<option>${c}</option>`).join("");
    });
    document.querySelectorAll(".class-year").forEach((e) => (e.textContent = CG.CLASS_YEAR));

    const majorOpts = CG.majorOptions();
    form().querySelectorAll(".major-select").forEach((s) => (s.innerHTML = majorOpts));

    $("legacy-select").innerHTML = `<option value="">No</option>` +
      window.SCHOOLS.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => `<option value="${s.id}">${CG.UI.esc(s.name)}${s.mascot ? ` (${CG.UI.esc(s.mascot)})` : ""} · ${CG.divisionOf(s)}</option>`).join("");

    $("max-sports").textContent = CG.MAX_SPORTS;
  }

  // Fill a city <select> with the 25 biggest cities in the chosen state.
  function fillCities(stateSel) {
    const citySel = form().elements[stateSel.dataset.city];
    if (!citySel) return;
    const list = window.CITIES[stateSel.value] || [];
    citySel.innerHTML = list.length ? list.map((c) => `<option>${CG.UI.esc(c)}</option>`).join("") : `<option value="">—</option>`;
    citySel.disabled = !list.length;
    const keep = list.includes(p[citySel.name]) ? p[citySel.name] : (list[0] || "");
    citySel.value = keep;
    p[citySel.name] = keep;
  }

  // ---------- stepper ----------
  function renderStepper() {
    $("stepper").innerHTML = STEPS.map((name, i) =>
      `<li class="${i === step ? "current" : ""} ${i <= maxReached ? "reachable" : ""}" data-step="${i}">
        <span class="step-num">${i + 1}</span><span class="step-name">${name}</span>
      </li>`
    ).join("");
  }

  function goTo(i) {
    step = i;
    maxReached = Math.max(maxReached, i);
    document.querySelectorAll("#builder-form .step").forEach((s) =>
      s.classList.toggle("active", Number(s.dataset.step) === i)
    );
    $("btn-prev").style.visibility = i === 0 ? "hidden" : "visible";
    $("btn-next").textContent = i === STEPS.length - 1 ? "Start Junior Year ✔" : "Next ▶";
    $("step-errors").textContent = "";
    if (i === 1) renderLook();
    if (i === 4) renderSports();
    if (i === 5) renderAttrs();
    if (i === 6) renderReview();
    renderStepper();
  }

  // ---------- form <-> player ----------
  function loadForm() {
    const f = form();
    for (const el of f.elements) {
      if (el.name && el.name in p && !el.classList.contains("city-select")) el.value = p[el.name];
    }
    f.querySelectorAll(".state-select").forEach(fillCities);
    $("academic-route").checked = p.academicRoute;
    updateGenderButtons();
    updateIntlFields();
    updateMajorWarning();
  }

  function onInput(e) {
    const el = e.target;
    if (!el.name || !(el.name in p)) return;
    p[el.name] = el.type === "text" ? el.value.trimStart() : el.value;
    if (el.classList.contains("state-select")) fillCities(el);
    if (el.classList.contains("parent-state")) updateIntlFields();
    if (el.classList.contains("major-select")) updateMajorWarning();
    renderCard();
  }

  function updateIntlFields() {
    form().querySelectorAll(".parent-state").forEach((sel) => {
      const intl = sel.value === CG.OUTSIDE_US;
      form().querySelector(`.intl-field[data-for="${sel.dataset.intl}"]`).classList.toggle("show", intl);
      form().querySelector(`.city-field[data-for="${sel.dataset.city}"]`).classList.toggle("hide", intl || !sel.value);
    });
  }

  function updateGenderButtons() {
    document.querySelectorAll("#gender-group .toggle").forEach((b) =>
      b.classList.toggle("on", b.dataset.value === p.gender)
    );
  }

  function updateMajorWarning() {
    const box = $("major-warning");
    const acad = CG.academics(p.attrs);
    const rigor = CG.majorRigor(p.major);
    let msg = "";
    if (rigor === 3 && acad.overall < 50) msg = `${p.major} is a demanding major. With your current academics, some coaches will worry you can't stay eligible in it.`;
    else if (rigor === 2 && acad.overall < 35) msg = `${p.major} takes real study time. Your academics are on the low side for it.`;
    box.hidden = !msg;
    box.textContent = msg;
  }

  // ---------- look ----------
  let hairPicked = false; // once you pick a hairstyle, switching gender keeps it
  function renderLook() {
    const esc = CG.UI.esc;
    const swatches = (key, title) => `<div class="look-group"><h4 class="sub-title">${title}</h4><div class="swatches">` +
      CG.LOOK[key].map(([id, label, color]) => `<button type="button" class="swatch ${p.look[key] === id ? "on" : ""}" data-look="${key}" data-id="${id}" title="${esc(label)}" aria-label="${esc(label)}" style="--sw:${color}"></button>`).join("") +
      `</div><small class="hint">${esc((CG.LOOK[key].find((x) => x[0] === p.look[key]) || [, ""])[1])}</small></div>`;
    $("look-options").innerHTML =
      swatches("skin", "Skin tone") +
      `<div class="look-group"><h4 class="sub-title">Hairstyle</h4><div class="hair-grid">` +
      CG.LOOK.hair.map(([id, label]) => `<button type="button" class="chip ${p.look.hair === id ? "on" : ""}" data-look="hair" data-id="${id}">${esc(label)}</button>`).join("") +
      `</div></div>` +
      swatches("hairColor", "Hair color") +
      swatches("eyes", "Eye color") +
      `<button type="button" class="chip ghost" data-look-random>🎲 Randomize</button>`;
    renderPortrait();
  }

  function renderPortrait() {
    if (CG.SigningDay && CG.SigningDay.portrait) $("look-preview").innerHTML = CG.SigningDay.portrait(p);
  }

  function onLookClick(e) {
    const t = e.target.closest("button");
    if (!t) return;
    const pick = (list) => list[Math.floor(Math.random() * list.length)][0];
    if (t.dataset.lookRandom !== undefined) {
      p.look = { skin: pick(CG.LOOK.skin), hair: pick(CG.LOOK.hair), hairColor: pick(CG.LOOK.hairColor.slice(0, 5)), eyes: pick(CG.LOOK.eyes) };
      hairPicked = true;
    } else if (t.dataset.look) {
      p.look[t.dataset.look] = t.dataset.id;
      if (t.dataset.look === "hair") hairPicked = true;
    } else return;
    renderLook();
    renderCard();
  }

  // ---------- sports ----------
  function renderSports() {
    $("sports-picker").hidden = p.academicRoute;
    const grid = $("sport-grid");
    if (!p.gender) {
      grid.innerHTML = `<p class="empty">Pick a gender on the Identity step to see your sports.</p>`;
      $("sport-details").innerHTML = "";
      return;
    }
    grid.innerHTML = Object.entries(CG.SPORTS)
      .filter(([, s]) => s.genders.includes(p.gender))
      .map(([key, s]) => {
        const on = p.sports.some((x) => x.sport === key);
        return `<button type="button" class="sport-tile ${on ? "on" : ""}" data-sport="${key}">
          <span class="sport-icon">${s.icon}</span><span>${s.name}</span></button>`;
      }).join("");

    $("sport-details").innerHTML = p.sports.map((s, i) => {
      const sp = CG.SPORTS[s.sport];
      const r = CG.sportRating(p.attrs, s.sport);
      return `<div class="sport-row">
        <button type="button" class="star-btn ${s.primary ? "on" : ""}" data-primary="${i}" title="Main sport">★</button>
        <div class="sport-row-name">${sp.icon} ${sp.name}</div>
        <select data-position="${i}">
          <option value="">Position…</option>
          ${sp.positions.map((pos) => `<option ${pos === s.position ? "selected" : ""}>${pos}</option>`).join("")}
        </select>
        <div class="sport-row-rating"><span class="stars">${CG.starString(CG.stars(r))}</span> <b>${r}</b></div>
        <button type="button" class="x-btn" data-remove="${i}" title="Remove">✕</button>
      </div>`;
    }).join("");
  }

  function toggleSport(key) {
    const idx = p.sports.findIndex((x) => x.sport === key);
    if (idx >= 0) {
      p.sports.splice(idx, 1);
    } else {
      if (p.sports.length >= CG.MAX_SPORTS) {
        $("step-errors").textContent = `You can play at most ${CG.MAX_SPORTS} sports.`;
        return;
      }
      const sp = CG.SPORTS[key];
      p.sports.push({ sport: key, position: sp.positions.length === 1 ? sp.positions[0] : "", primary: false });
    }
    ensurePrimary();
    $("step-errors").textContent = "";
    renderSports();
    renderCard();
  }

  function ensurePrimary() {
    if (p.sports.length && !p.sports.some((s) => s.primary)) p.sports[0].primary = true;
  }

  function onSportsClick(e) {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.sport) toggleSport(t.dataset.sport);
    if (t.dataset.primary !== undefined) {
      p.sports.forEach((s, i) => (s.primary = i === Number(t.dataset.primary)));
      renderSports(); renderCard();
    }
    if (t.dataset.remove !== undefined) toggleSport(p.sports[Number(t.dataset.remove)].sport);
  }

  function setGender(g) {
    p.gender = g;
    if (!hairPicked) p.look.hair = CG.defaultLook(g).hair;
    // Drop sports the new gender can't play (e.g. football -> softball switch).
    p.sports = p.sports.filter((s) => CG.SPORTS[s.sport].genders.includes(g));
    ensurePrimary();
    updateGenderButtons();
    renderCard();
  }

  // ---------- attributes ----------
  function attrRow(key, [label, desc]) {
    const v = p.attrs[key];
    return `<div class="attr-row" data-attr="${key}">
      <div class="attr-label"><b>${label}</b><small>${desc}</small></div>
      <div class="attr-control">
        <button type="button" class="step-btn" data-dec="${key}">−</button>
        <input type="range" min="${CG.ATTR_MIN}" max="${CG.ATTR_MAX}" value="${v}" data-range="${key}" aria-label="${label}">
        <button type="button" class="step-btn" data-inc="${key}">+</button>
        <span class="attr-value ${valueClass(v)}">${v}</span>
      </div>
    </div>`;
  }

  function valueClass(v) {
    if (v >= 85) return "elite";
    if (v >= 70) return "good";
    if (v >= 45) return "ok";
    return "low";
  }

  function renderAttrs() {
    $("attrs-athletic").innerHTML = Object.entries(CG.ATTRS.athletic).map(([k, d]) => attrRow(k, d)).join("");
    $("attrs-academic").innerHTML = Object.entries(CG.ATTRS.academic).map(([k, d]) => attrRow(k, d)).join("");
    refreshAttrs();
  }

  function refreshAttrs() {
    const left = CG.pointsLeft(p.attrs);
    $("points-left").textContent = left;
    $("points-left").classList.toggle("zero", left === 0);
    $("step-errors").textContent = "";
    document.querySelectorAll(".attr-row").forEach((row) => {
      const k = row.dataset.attr;
      const v = p.attrs[k];
      row.querySelector("input").value = v;
      const val = row.querySelector(".attr-value");
      val.textContent = v;
      val.className = "attr-value " + valueClass(v);
      row.querySelector("[data-inc]").disabled = v >= CG.ATTR_MAX || CG.stepCost(v + 1) > left;
      row.querySelector("[data-dec]").disabled = v <= CG.ATTR_MIN;
    });
    updateMajorWarning();
    renderCard();
  }

  // Move an attribute toward target, spending only the points you have.
  function setAttr(key, target) {
    target = Math.max(CG.ATTR_MIN, Math.min(CG.ATTR_MAX, target));
    let v = p.attrs[key];
    while (v > target) v--;
    p.attrs[key] = v;
    while (v < target && CG.stepCost(v + 1) <= CG.pointsLeft(p.attrs)) {
      v++;
      p.attrs[key] = v;
    }
    refreshAttrs();
  }

  // Raise the lowest of the given keys one point at a time until the pool runs dry.
  function fill(keys) {
    for (;;) {
      const left = CG.pointsLeft(p.attrs);
      const k = keys
        .filter((x) => p.attrs[x] < CG.ATTR_MAX && CG.stepCost(p.attrs[x] + 1) <= left)
        .sort((a, b) => p.attrs[a] - p.attrs[b])[0];
      if (!k) break;
      p.attrs[k]++;
    }
  }

  function canSpend() {
    const left = CG.pointsLeft(p.attrs);
    return CG.allAttrKeys().some((k) => p.attrs[k] < CG.ATTR_MAX && CG.stepCost(p.attrs[k] + 1) <= left);
  }

  function applyPreset(name) {
    p.attrs = CG.defaultAttrs();
    const ath = Object.keys(CG.ATTRS.athletic);
    const aca = Object.keys(CG.ATTRS.academic);
    const primary = p.sports.find((s) => s.primary);
    const key = primary ? CG.SPORTS[primary.sport].weights : null;
    const sportKeys = key ? ath.filter((k) => key[k] > 0) : ath;
    if (name === "athlete") { fill(sportKeys); fill(ath); fill(aca); }
    if (name === "scholar") { fill(aca); fill(ath); }
    if (name === "balanced") {
      // Roughly 60/40 body/brain: fill athletics to a cap first.
      const cap = 64;
      for (const k of ath) p.attrs[k] = cap;
      if (CG.pointsLeft(p.attrs) < 0) p.attrs = CG.defaultAttrs();
      fill(aca);
      fill(ath);
    }
    if (name === "random") {
      const keys = CG.allAttrKeys();
      let misses = 0;
      while (misses < 200) {
        const k = keys[Math.floor(Math.random() * keys.length)];
        const bump = 1 + Math.floor(Math.random() * 6);
        let ok = false;
        for (let i = 0; i < bump; i++) {
          if (p.attrs[k] < CG.ATTR_MAX && CG.stepCost(p.attrs[k] + 1) <= CG.pointsLeft(p.attrs)) { p.attrs[k]++; ok = true; }
        }
        misses = ok ? 0 : misses + 1;
      }
      fill(keys);
    }
    refreshAttrs();
  }

  function onAttrsClick(e) {
    const t = e.target.closest("button");
    if (!t) return;
    if (t.dataset.inc) setAttr(t.dataset.inc, p.attrs[t.dataset.inc] + 1);
    if (t.dataset.dec) setAttr(t.dataset.dec, p.attrs[t.dataset.dec] - 1);
    if (t.dataset.preset) applyPreset(t.dataset.preset);
  }

  // ---------- review ----------
  function renderReview() {
    const esc = CG.UI.esc;
    const acad = CG.academics(p.attrs);
    const legacy = p.legacy ? CG.UI.schoolById(p.legacy) : null;
    const lookLabel = (key) => (CG.LOOK[key].find((x) => x[0] === p.look[key]) || [, ""])[1];
    const section = (title, stepIdx, rows) => `
      <div class="review-section">
        <div class="review-head"><h4>${title}</h4><button type="button" class="link-btn" data-goto="${stepIdx}">Edit</button></div>
        <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
      </div>`;
    const attrList = (group) => Object.entries(CG.ATTRS[group])
      .map(([k, [label]]) => `<span class="attr-pill ${valueClass(p.attrs[k])}">${label} <b>${p.attrs[k]}</b></span>`).join("");

    $("review").innerHTML =
      section("Identity", 0, [
        ["Name", esc(`${p.firstName} ${p.lastName}`) + (p.nickname ? ` "${esc(p.nickname)}"` : "")],
        ["Gender", p.gender === "M" ? "Male" : "Female"],
        ["Class", `${CG.CLASS_YEAR} (rising junior)`],
        ["Jersey", p.jersey !== "" ? "#" + esc(p.jersey) : "—"]
      ]) +
      section("Look", 1, [
        ["Skin tone", esc(lookLabel("skin"))],
        ["Hair", `${esc(lookLabel("hair"))}, ${esc(lookLabel("hairColor").toLowerCase())}`],
        ["Eyes", esc(lookLabel("eyes"))]
      ]) +
      section("Roots", 2, [
        ["High school", `${esc(p.hsName)}, ${esc(p.hsCity)}, ${esc(CG.stateName(p.hsState))}`],
        ["Parent 1 from", esc(CG.UI.hometown(p.parent1City, p.parent1State, p.parent1Country) || CG.stateName(p.parent1State))],
        ["Parent 2 from", p.parent2State ? esc(CG.UI.hometown(p.parent2City, p.parent2State, p.parent2Country) || CG.stateName(p.parent2State)) : "—"],
        ["Legacy", legacy ? esc(legacy.name) : "None"]
      ]) +
      section("Academics", 3, [
        ["Major", esc(p.major) + (p.major2 && p.major2 !== p.major ? ` (backup: ${esc(p.major2)})` : "")],
        ["GPA / SAT / ACT", `${acad.gpa.toFixed(2)} / ${acad.sat} / ${acad.act}`],
        ["Status", `<span class="${acad.eligible ? "" : "bad"}">${esc(acad.label)}</span>`]
      ]) +
      section("Sports", 4, p.academicRoute ? [["Route", "📚 Academic: no sports"]] : p.sports.map((s) => {
        const r = CG.sportRating(p.attrs, s.sport);
        return [`${CG.SPORTS[s.sport].icon} ${CG.SPORTS[s.sport].name}${s.primary ? " (main)" : ""}`,
          `${esc(s.position)} · <span class="stars">${CG.starString(CG.stars(r))}</span> ${r} OVR`];
      })) +
      `<div class="review-section">
        <div class="review-head"><h4>Attributes</h4><button type="button" class="link-btn" data-goto="5">Edit</button></div>
        <div class="pill-wrap">${attrList("athletic")}</div>
        <div class="pill-wrap">${attrList("academic")}</div>
      </div>` +
      (acad.eligible ? "" : `<div class="callout bad">With a ${acad.gpa.toFixed(2)} GPA you're below the NCAA's 2.3 minimum. Coaches can still recruit you, but offers get pulled at signing time if your grades don't come up. Study during the season!</div>`);
  }

  // ---------- validation ----------
  function validate(i) {
    const errs = [];
    if (i === 0) {
      if (!p.firstName.trim()) errs.push("Enter a first name.");
      if (!p.lastName.trim()) errs.push("Enter a last name.");
      if (!p.gender) errs.push("Pick a gender.");
    }
    if (i === 2) {
      if (!p.hsState) errs.push("Pick your high school's state.");
      if (!p.hsCity) errs.push("Pick your high school's city.");
      if (!p.hsName.trim()) errs.push("Enter your high school's name.");
      if (!p.parent1State) errs.push("Pick where Parent 1 is from.");
      if (p.parent1State === CG.OUTSIDE_US && !p.parent1Country) errs.push("Pick Parent 1's country.");
      if (p.parent2State === CG.OUTSIDE_US && !p.parent2Country) errs.push("Pick Parent 2's country.");
    }
    if (i === 4) {
      if (!p.sports.length && !p.academicRoute) errs.push("Pick at least one sport, or choose the academic route.");
      p.sports.forEach((s) => { if (!s.position) errs.push(`Pick a position for ${CG.SPORTS[s.sport].name}.`); });
    }
    if (i === 5 && canSpend()) errs.push(`You still have ${CG.pointsLeft(p.attrs)} points to spend.`);
    return errs;
  }

  function next() {
    const errs = validate(step);
    if (errs.length) { $("step-errors").innerHTML = errs.map(CG.UI.esc).join("<br>"); return; }
    if (step < STEPS.length - 1) { goTo(step + 1); return; }
    // Final step: everything must pass.
    for (let i = 0; i < STEPS.length - 1; i++) {
      if (validate(i).length) { goTo(i); $("step-errors").innerHTML = validate(i).map(CG.UI.esc).join("<br>"); return; }
    }
    p.firstName = p.firstName.trim();
    p.lastName = p.lastName.trim();
    p.hsName = p.hsName.trim();
    for (const k of ["parent1", "parent2"]) {
      if (p[k + "State"] === CG.OUTSIDE_US) p[k + "City"] = "";
      else p[k + "Country"] = "";
      if (!p[k + "State"]) p[k + "City"] = "";
    }
    const career = CG.Career.create(p);
    CG.Game.start(career);
  }

  function renderCard() {
    $("player-card").innerHTML = CG.UI.playerCard(p);
  }

  // ---------- entry ----------
  function open() {
    p = newPlayer();
    hairPicked = false;
    form().reset();
    loadForm();
    maxReached = 0;
    goTo(0);
    renderCard();
  }

  function init() {
    fillSelects();
    form().addEventListener("input", onInput);
    form().addEventListener("change", (e) => {
      if (e.target.dataset.position !== undefined) {
        p.sports[Number(e.target.dataset.position)].position = e.target.value;
        renderCard();
      }
    });
    form().addEventListener("submit", (e) => e.preventDefault());
    $("gender-group").addEventListener("click", (e) => { if (e.target.dataset.value) setGender(e.target.dataset.value); });
    $("academic-route").addEventListener("change", (e) => {
      p.academicRoute = e.target.checked;
      if (p.academicRoute) p.sports = [];
      $("step-errors").textContent = "";
      renderSports();
      renderCard();
    });
    $("sport-grid").addEventListener("click", onSportsClick);
    $("sport-details").addEventListener("click", onSportsClick);
    $("look-options").addEventListener("click", onLookClick);
    document.querySelector('[data-step="5"]').addEventListener("click", onAttrsClick);
    document.querySelector('[data-step="5"]').addEventListener("input", (e) => {
      if (e.target.dataset.range) setAttr(e.target.dataset.range, Number(e.target.value));
    });
    $("review").addEventListener("click", (e) => { if (e.target.dataset.goto) goTo(Number(e.target.dataset.goto)); });
    $("stepper").addEventListener("click", (e) => {
      const li = e.target.closest("li");
      if (li && Number(li.dataset.step) <= maxReached) goTo(Number(li.dataset.step));
    });
    $("btn-next").addEventListener("click", next);
    $("btn-prev").addEventListener("click", () => step > 0 && goTo(step - 1));
    CG.UI.onShow("builder", open);
  }

  return { init };
})();
