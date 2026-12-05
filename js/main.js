// Entry point: start every module once the page has loaded.
document.addEventListener("DOMContentLoaded", () => {
  CG.Menu.init();
  CG.Builder.init();
  CG.Hub.init();
  CG.Directory.init();
});
