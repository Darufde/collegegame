// Renders NCAA.com SVG logos to 200x200 PNGs with headless Chromium (Playwright).
// usage: node tools/rasterize_logos.js <svg dir> <png dir> <slug>...
// Reads <svg dir>/<slug>.svg and <svg dir>/dark/<slug>.svg; writes <png dir>/<slug>.png and <png dir>/dark/<slug>.png.
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const [svgDir, pngDir, ...slugs] = process.argv.slice(2);
const SIZE = 200;

(async () => {
  fs.mkdirSync(path.join(pngDir, "dark"), { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  let done = 0, failed = [];
  for (const sub of ["", "dark"]) {
    for (const slug of slugs) {
      const src = path.join(svgDir, sub, slug + ".svg"), out = path.join(pngDir, sub, slug + ".png");
      if (!fs.existsSync(src)) continue;
      if (fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) { done++; continue; }
      const url = "data:image/svg+xml;base64," + fs.readFileSync(src).toString("base64");
      const png = await page.evaluate(async ({ url, SIZE }) => {
        const img = new Image();
        img.src = url;
        try { await img.decode(); } catch (e) { return null; }
        const c = document.createElement("canvas");
        c.width = c.height = SIZE;
        const w = img.naturalWidth || SIZE, h = img.naturalHeight || SIZE, k = Math.min(SIZE / w, SIZE / h);
        c.getContext("2d").drawImage(img, (SIZE - w * k) / 2, (SIZE - h * k) / 2, w * k, h * k);
        return c.toDataURL("image/png").split(",")[1];
      }, { url, SIZE });
      if (!png) { failed.push(path.join(sub, slug)); continue; }
      fs.writeFileSync(out, Buffer.from(png, "base64"));
      done++;
    }
  }
  await browser.close();
  console.log(`${done} logos rasterized` + (failed.length ? `, failed: ${failed.join(", ")}` : ""));
  process.exit(failed.length ? 1 : 0);
})();
