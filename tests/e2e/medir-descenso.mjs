// Mediciones de «Bajar la montaña»: el mapa (cuánto tarda pintarlo, una vez)
// y la bolita en marcha (fps de la interfaz, ocupación del hilo principal,
// ms por dibujo de la capa), con el dedo y con la cámara (una y dos manos).
// Móvil emulado (360 × 740, DPR 2) con CPU limitada (gama media ×4, baja ×6)
// y escritorio (1440 × 900). Build de producción, sin service worker.
//
//   npm run build && node tests/e2e/medir-descenso.mjs [segundos]
//
// Ojo: la CPU emulada no es la de un teléfono: sirve para comparar casos.
import { spawn } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright-core";
import { videoDeMano } from "./video-mano.mjs";

const PUERTO = 4193;
const SEGUNDOS = Number(process.argv[2]) || 8;
const BASE = `http://localhost:${PUERTO}`;

const tam = (patron) => {
  const f = globSync(patron, { cwd: "dist" })[0];
  const b = readFileSync(`dist/${f}`);
  return { crudo: b.length, gzip: gzipSync(b, { level: 9 }).length };
};
const js = tam("assets/ModuloDescenso-*.js");
const css = tam("assets/ModuloDescenso-*.css");
console.log(`\nMódulo (se descarga al entrar): JS ${(js.crudo / 1024).toFixed(1)} KB (${(js.gzip / 1024).toFixed(1)} KB gzip), CSS ${(css.crudo / 1024).toFixed(1)} KB (${(css.gzip / 1024).toFixed(1)} KB gzip)`);

const servidor = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PUERTO), "--strictPort"], { stdio: "pipe" });
process.on("exit", () => servidor.kill());
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build?)")));
});
const video = await videoDeMano();
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", `--use-file-for-fake-video-capture=${video}`, "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});

async function medir({ nombre, w = 360, h = 740, dpr = 2, cpu = 1, camara = false, dosManos = true }) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, isMobile: w < 900, hasTouch: true, permissions: ["camera"], serviceWorkers: "block" });
  await ctx.addInitScript(() => localStorage.setItem("tactilia-intro-vista-gradient_descent", "1"));
  await ctx.route(/google|firebase|gstatic/, (r) => r.abort());
  const pag = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pag);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await pag.goto(`${BASE}/modulo/descenso?delegado=cpu`);
  if (camara) {
    await pag.getByRole("button", { name: "Activar cámara" }).click();
    await pag.waitForFunction(() => window.__manos?.activo && window.__manos.detectadas >= 1, null, { timeout: 180_000 });
    if (!dosManos) await pag.getByRole("button", { name: "Tasa con dos manos" }).click();
  } else await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.waitForTimeout(camara ? 4000 : 1000);
  const mapa1 = (await pag.evaluate(() => window.__descenso())).mapa;
  // Nivel 2: el mapa se pinta una vez más
  await pag.getByText("2 · Varios valles").click();
  await pag.waitForTimeout(300);
  const mapa2 = (await pag.evaluate(() => window.__descenso())).mapa;
  await pag.getByText("1 · Valle simple").click();
  // Tasa baja: la bolita corre todo el tiempo de la muestra
  const v = Math.round((Math.log(0.02 / 0.01) / Math.log(2 / 0.01)) * 1000);
  await pag.locator("#control-tasa").fill(String(v));
  await pag.getByRole("button", { name: "Soltar" }).click();
  await pag.waitForTimeout(500);

  const metricas = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  await pag.evaluate(() => {
    window.__cuadros = 0;
    const f = () => {
      window.__cuadros++;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const m0 = await metricas();
  const d0 = await pag.evaluate(() => window.__descenso());
  const t0 = Date.now();
  const inf = [];
  for (let s = 0; s < SEGUNDOS; s++) {
    await pag.waitForTimeout(1000);
    inf.push(await pag.evaluate(() => (window.__manos ? { i: window.__manos.inferenciasPorSegundo, ms: window.__manos.msInferencia } : null)));
  }
  const wall = (Date.now() - t0) / 1000;
  const m1 = await metricas();
  const d1 = await pag.evaluate(() => window.__descenso());
  const cuadros = await pag.evaluate(() => window.__cuadros);
  const prom = (f) => {
    const x = inf.filter(Boolean).map(f);
    return x.length ? x.reduce((a, b) => a + b, 0) / x.length : null;
  };
  const r = {
    nombre,
    mapa: `${mapa1.ultimoMs} / ${mapa2.ultimoMs} ms`,
    repintes: d1.mapa.pintados - d0.mapa.pintados,
    pasos: d1.pasos - d0.pasos,
    capa: `${d1.capa.msMedio} ms`,
    dibujos: Math.round((d1.capa.dibujos - d0.capa.dibujos) / wall),
    ui: Math.round(cuadros / wall),
    hilo: `${Math.round(((m1.TaskDuration - m0.TaskDuration) / wall) * 100)} %`,
    inf: camara ? `${prom((x) => x.i).toFixed(1)} /s, ${Math.round(prom((x) => x.ms))} ms` : "—",
    heap: `${Math.round(m1.JSHeapUsedSize / 1e6)} MB`,
  };
  await ctx.close();
  return r;
}

const casos = [
  { nombre: "Móvil, CPU ×1, dedo" },
  { nombre: "Móvil, gama media (CPU ×4), dedo", cpu: 4 },
  { nombre: "Móvil, gama baja (CPU ×6), dedo", cpu: 6 },
  { nombre: "Móvil, gama media (CPU ×4), cámara, 1 mano", cpu: 4, camara: true, dosManos: false },
  { nombre: "Móvil, gama media (CPU ×4), cámara, 2 manos", cpu: 4, camara: true },
  { nombre: "Móvil, gama baja (CPU ×6), cámara, 1 mano", cpu: 6, camara: true, dosManos: false },
  { nombre: "Móvil, gama baja (CPU ×6), cámara, 2 manos", cpu: 6, camara: true },
  { nombre: "Escritorio 1440×900, DPR 1, dedo", w: 1440, h: 900, dpr: 1 },
  { nombre: "Escritorio 1440×900, DPR 2, dedo", w: 1440, h: 900, dpr: 2 },
  { nombre: "Escritorio 1440×900, DPR 1, cámara, 2 manos", w: 1440, h: 900, dpr: 1, camara: true },
];
console.log(`\nLa bolita en marcha (${SEGUNDOS} s por caso). «Mapa»: lo que tarda pintar el nivel 1 / el 2 (una vez). «Repintes»: veces que se pintó el mapa durante la muestra.`);
console.log("| Caso | Mapa (una vez) | Repintes | Pasos | Capa por dibujo | Dibujos/s | UI fps | Hilo principal | Detector | Heap JS |");
console.log("|---|---|---|---|---|---|---|---|---|---|");
for (const c of casos) {
  try {
    const r = await medir(c);
    console.log(`| ${r.nombre} | ${r.mapa} | ${r.repintes} | ${r.pasos} | ${r.capa} | ${r.dibujos} | ${r.ui} | ${r.hilo} | ${r.inf} | ${r.heap} |`);
  } catch (e) {
    console.log(`| ${c.nombre} | error: ${String(e).split("\n")[0]} |`);
  }
}
await nav.close();
process.exit(0);
