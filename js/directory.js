// College directory: browse every D1 school and its logo.
window.CG = window.CG || {};

CG.Directory = (function () {
  let built = false;
  const $ = (id) => document.getElementById(id);

  function setupFilters() {
    const confs = [...new Set(window.SCHOOLS.map((s) => s.confShort))].sort();
    $("dir-conf").innerHTML = `<option value="">All conferences</option>` +
      confs.map((c) => `<option>${CG.UI.esc(c)}</option>`).join("");
    const states = [...new Set(window.SCHOOLS.map((s) => s.state))].sort();
    $("dir-state").innerHTML = `<option value="">All states</option>` +
      states.map((c) => `<option value="${c}">${CG.UI.esc(CG.stateName(c))}</option>`).join("");
    ["dir-search", "dir-conf", "dir-state"].forEach((id) => $(id).addEventListener("input", render));
  }

  function buildGrid() {
    const grid = $("dir-grid");
    window.SCHOOLS.forEach((s) => {
      const tile = document.createElement("button");
      tile.type = "button";
      tile.className = "dir-tile";
      tile.dataset.id = s.id;
      tile.style.setProperty("--team", s.color);
      tile.appendChild(CG.UI.logo(s, 88));
      const label = document.createElement("div");
      label.className = "dir-name";
      label.textContent = s.name;
      tile.appendChild(label);
      const meta = document.createElement("div");
      meta.className = "dir-meta";
      meta.textContent = s.confShort;
      tile.appendChild(meta);
      tile._search = `${s.name} ${s.mascot} ${s.city} ${s.abbr} ${s.conference}`.toLowerCase();
      grid.appendChild(tile);
    });
    grid.addEventListener("click", (e) => {
      const tile = e.target.closest(".dir-tile");
      if (tile) openSchool(CG.UI.schoolById(tile.dataset.id));
    });
  }

  function render() {
    const q = $("dir-search").value.trim().toLowerCase();
    const conf = $("dir-conf").value;
    const state = $("dir-state").value;
    let shown = 0;
    $("dir-grid").querySelectorAll(".dir-tile").forEach((tile) => {
      const s = CG.UI.schoolById(tile.dataset.id);
      const ok = (!q || tile._search.includes(q)) && (!conf || s.confShort === conf) && (!state || s.state === state);
      tile.hidden = !ok;
      if (ok) shown++;
    });
    $("dir-count").textContent = `${shown} of ${window.SCHOOLS.length} schools`;
  }

  function openSchool(s) {
    const modal = $("school-modal");
    const box = $("school-modal-box");
    box.innerHTML = "";
    box.style.setProperty("--team", s.color);
    box.style.setProperty("--team-alt", s.altColor);
    const head = document.createElement("div");
    head.className = "modal-head";
    head.appendChild(CG.UI.logo(s, 120));
    const title = document.createElement("div");
    title.innerHTML = `<div class="modal-name">${CG.UI.esc(s.name)}</div><div class="modal-mascot">${CG.UI.esc(s.mascot)}</div>`;
    head.appendChild(title);
    box.appendChild(head);
    const body = document.createElement("dl");
    body.className = "modal-facts";
    body.innerHTML = `
      <dt>Conference</dt><dd>${CG.UI.esc(s.conference)}</dd>
      <dt>Location</dt><dd>${CG.UI.esc(s.city)}, ${CG.UI.esc(CG.stateName(s.state))}</dd>
      <dt>Colors</dt><dd><span class="swatch" style="background:${s.color}"></span><span class="swatch" style="background:${s.altColor}"></span></dd>`;
    box.appendChild(body);
    const close = document.createElement("button");
    close.className = "btn primary";
    close.textContent = "Close";
    close.onclick = () => (modal.hidden = true);
    box.appendChild(close);
    modal.hidden = false;
  }

  function init() {
    CG.UI.onShow("directory", () => {
      if (!built) { setupFilters(); buildGrid(); built = true; }
      render();
    });
    $("school-modal").addEventListener("click", (e) => { if (e.target.id === "school-modal") e.target.hidden = true; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") $("school-modal").hidden = true; });
  }

  return { init };
})();
