// Recruiting board: shows the saved player and which schools are interested.
window.CG = window.CG || {};

CG.Hub = (function () {
  function render(p) {
    if (!p) { CG.UI.show("menu"); return; }
    document.getElementById("hub-card").innerHTML = CG.UI.playerCard(p);

    const primary = p.sports.find((s) => s.primary) || p.sports[0];
    const sport = CG.SPORTS[primary.sport];
    const rating = CG.sportRating(p.attrs, primary.sport);
    const team = p.gender === "F" ? "women's" : "men's";
    const sportLabel = ["football", "baseball", "softball", "wrestling", "rowing"].includes(primary.sport)
      ? sport.name.toLowerCase() : `${team} ${sport.name.toLowerCase()}`;
    document.getElementById("hub-sub").textContent =
      `${CG.stars(rating)}-star ${primary.position} · these ${sportLabel} programs already have you on their radar.`;

    const list = document.getElementById("interest-list");
    list.innerHTML = "";
    CG.earlyInterest(p, 10).forEach((row) => {
      const s = row.school;
      const item = document.createElement("div");
      item.className = "interest-item";
      item.style.setProperty("--team", s.color);
      item.appendChild(CG.UI.logo(s, 56));
      const info = document.createElement("div");
      info.className = "interest-info";
      info.innerHTML = `
        <div class="interest-name">${CG.UI.esc(s.name)} <span>${CG.UI.esc(s.mascot)}</span></div>
        <div class="interest-meta">${CG.UI.esc(s.confShort)} · ${CG.UI.esc(s.city)}, ${CG.UI.esc(s.state)}</div>
        <div class="interest-tags">${row.reasons.map((r) => `<span>${CG.UI.esc(r)}</span>`).join("")}</div>`;
      item.appendChild(info);
      const meter = document.createElement("div");
      meter.className = "interest-meter";
      meter.innerHTML = `<b>${row.score}</b><span>interest</span><div class="bar"><i style="width:${row.score}%"></i></div>`;
      item.appendChild(meter);
      list.appendChild(item);
    });
  }

  function init() {
    CG.UI.onShow("hub", render);
  }

  return { init };
})();
