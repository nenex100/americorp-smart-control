// Genera los PNG de la PWA a partir de public/icons/icon.svg (usa el Chromium preinstalado / Playwright).
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // global o local
import { readFile } from "node:fs/promises";
const svg = await readFile(new URL("../public/icons/icon.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0}</style>${svg.replace("<svg ", `<svg width="${size}" height="${size}" `)}`);
  await page.screenshot({ path: new URL(`../public/icons/icon-${size}.png`, import.meta.url).pathname, omitBackground: true });
  await page.close();
}
await browser.close();
console.log("Iconos generados");
