// Entry point: start every module once the page has loaded.
document.addEventListener("DOMContentLoaded", () => {
  CG.Menu.init();
  CG.Builder.init();
  CG.Directory.init();
  CG.Game.init();
});
