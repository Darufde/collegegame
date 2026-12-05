// Main menu: animated logo wall, ticker and menu buttons.
window.CG = window.CG || {};

CG.Menu = (function () {
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildLogoWall() {
    const wall = document.getElementById("logo-wall");
    wall.innerHTML = "";
    const schools = shuffle(window.SCHOOLS);
    const rows = 6;
    const perRow = Math.ceil(schools.length / rows);
    for (let r = 0; r < rows; r++) {
      const row = document.createElement("div");
      row.className = "logo-row " + (r % 2 ? "rev" : "");
      row.style.animationDuration = 90 + r * 12 + "s";
      const slice = schools.slice(r * perRow, (r + 1) * perRow);
      // Repeat twice so the CSS scroll loops seamlessly.
      [...slice, ...slice].forEach((s) => row.appendChild(CG.UI.logo(s, 72)));
      wall.appendChild(row);
    }
  }

  function buildTicker() {
    const track = document.getElementById("ticker-track");
    const picks = shuffle(window.SCHOOLS).slice(0, 40);
    const html = picks.map((s) =>
      `<span class="tick"><b>${CG.UI.esc(s.abbr)}</b> ${CG.UI.esc(s.mascot)} · ${CG.UI.esc(s.confShort)} · ${CG.UI.esc(s.city)}, ${CG.UI.esc(s.state)}</span>`
    ).join("");
    track.innerHTML = html + html;
  }

  function refreshContinue() {
    const latest = CG.Storage.latest();
    const btn = document.getElementById("btn-continue");
    const info = document.getElementById("continue-info");
    btn.disabled = !latest;
    if (latest) {
      const c = latest.career, p = c.player, d = CG.CALENDAR[c.month];
      info.textContent = `Last played: ${p.firstName} ${p.lastName} · ${c.finished ? "Finished" : `${d.month} ${d.year}`}`;
    } else {
      info.textContent = "";
    }
  }

  function init() {
    document.getElementById("menu-class-year").textContent = CG.CLASS_YEAR;
    document.getElementById("menu-school-count").textContent = window.SCHOOLS.length;
    buildLogoWall();
    buildTicker();

    document.querySelector(".menu-buttons").addEventListener("click", (e) => {
      const action = e.target.dataset.action;
      if (!action) return;
      if (action === "new") CG.UI.show("builder", null);
      if (action === "continue") {
        const latest = CG.Storage.latest();
        if (latest) CG.Game.resume(latest.career);
      }
      if (action === "load") CG.UI.show("load");
      if (action === "directory") CG.UI.show("directory");
      if (action === "howto") CG.UI.show("howto");
    });

    document.querySelectorAll("[data-nav]").forEach((b) =>
      b.addEventListener("click", () => CG.UI.show(b.dataset.nav))
    );

    CG.UI.onShow("menu", refreshContinue);
    CG.UI.onShow("load", renderLoad);
    refreshContinue();
  }

  function renderLoad() {
    const list = document.getElementById("load-list");
    const saves = CG.Storage.list();
    if (!saves.length) {
      list.innerHTML = `<p class="empty">No saved careers yet. Start a <b>New Career</b> from the menu.</p>`;
      return;
    }
    list.innerHTML = saves.map((s) => {
      const c = s.career, p = c.player, d = CG.CALENDAR[c.month];
      const primary = p.sports.find((x) => x.primary) || p.sports[0];
      const sport = primary ? CG.SPORTS[primary.sport] : null;
      const where = c.finished ? `Headed to ${CG.UI.schoolById(c.finished.schoolId).name}` : `${d.month} ${d.year} · ${d.grade}`;
      return `<div class="load-item">
        <div>
          <div class="load-name">${CG.UI.esc(p.firstName + " " + p.lastName)}</div>
          <div class="load-meta">${sport ? sport.icon + " " + CG.UI.esc(sport.name) + (primary.position ? " · " + CG.UI.esc(primary.position) : "") : "📚 Academic route"} · ${CG.UI.esc(p.hsName)}, ${CG.UI.esc(p.hsCity)}, ${CG.UI.esc(p.hsState)}</div>
          <div class="load-meta"><b>${CG.UI.esc(where)}</b> · GPA ${c.gpa.toFixed(2)}${c.satBest ? " · SAT " + c.satBest : ""} · ${c.offers.filter((o) => o.status !== "pulled").length} offers</div>
          <div class="load-meta">Saved ${new Date(s.updatedAt).toLocaleString()}</div>
        </div>
        <div class="load-actions">
          <button class="btn primary" data-load="${s.id}">Play</button>
          <button class="btn danger" data-del="${s.id}">Delete</button>
        </div>
      </div>`;
    }).join("");

    list.onclick = (e) => {
      const t = e.target;
      if (t.dataset.load) CG.Game.resume(CG.Storage.get(t.dataset.load).career);
      if (t.dataset.del && confirm("Delete this career? This can't be undone.")) {
        CG.Storage.remove(t.dataset.del);
        renderLoad();
      }
    };
  }

  return { init };
})();
