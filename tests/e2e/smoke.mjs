// Prueba de humo E2E (sin credenciales reales): verifica que la app compilada responde,
// que las rutas protegidas redirigen a /login y que la PWA expone manifest y service worker.
// Uso: BASE_URL=http://localhost:3000 node tests/e2e/smoke.mjs  (requiere `npm run build && npm start`)
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS_DIR;
let failed = 0;
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) failed++; };

const browser = await chromium.launch();
for (const [name, viewport] of [["desktop", { width: 1280, height: 800 }], ["mobile", { width: 390, height: 844 }]]) {
  const page = await browser.newPage({ viewport });
  for (const path of ["/", "/dashboard", "/jornada", "/urgentes/nuevo", "/usuarios", "/restricciones", "/api/exportar/horas?formato=xlsx"]) {
    await page.goto(BASE + path);
    check(new URL(page.url()).pathname === "/login", `[${name}] ${path} sin sesión redirige a /login`);
  }
  check(await page.getByRole("button", { name: /Continuar con Google/ }).isVisible(), `[${name}] botón de Google visible`);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/login-${name}.png` });
  await page.close();
}
const page = await browser.newPage();
const manifest = await (await page.request.get(`${BASE}/manifest.webmanifest`)).json();
check(manifest.name === "AMERICORP SMART CONTROL" && manifest.icons.length >= 2, "manifest PWA válido");
check((await page.request.get(`${BASE}/sw.js`)).ok(), "service worker publicado");
check((await page.request.get(`${BASE}/icons/icon-192.png`)).ok(), "icono 192 px");
const offline = await page.request.get(`${BASE}/offline`);
check(offline.ok(), "página sin conexión accesible");
const codeRes = await page.request.get(`${BASE}/?code=prueba`, { maxRedirects: 0 });
check(codeRes.status() >= 300 && codeRes.status() < 400 && (codeRes.headers()["location"] ?? "").includes("/auth/callback?code=prueba"), "código OAuth en la raíz se reenvía a /auth/callback");
const privacy = await page.request.get(`${BASE}/privacidad`);
check(privacy.ok() && (await privacy.text()).includes("Política de privacidad"), "política de privacidad pública (requerida por Google)");
const res = await page.request.get(`${BASE}/login`);
check(res.headers()["x-frame-options"] === "DENY", "cabeceras de seguridad");
await browser.close();
if (failed) { console.error(`${failed} verificación(es) fallaron`); process.exit(1); }
console.log("Smoke E2E OK");
