// Mediciones del detector de manos en «Recta con la mano», en un móvil
// emulado (360 × 740, DPR 2) con CPU limitada (gama media ×4, baja ×6) y la
// cámara falsa con un video de una mano. Build de producción, sin service
// worker (primera visita).
//
//   npm run build && node tests/e2e/medir-manos.mjs [segundos]
//
// Por caso: inferencias/s, ms por inferencia (en el worker) y por cuadro (con
// la reducción y el viaje), fps de la interfaz y del fondo, CPU del proceso de
// la página (incluye el worker) y de la GPU, ocupación del hilo principal y
// memoria (RSS del proceso y heap de JS). Además, el tamaño de descarga.
//
// Ojo: aquí la «GPU» es SwiftShader (por software, en otro proceso): no
// representa la GPU de un teléfono. La CPU emulada tampoco es la de un
// teléfono: sirve para comparar casos entre sí, no como cifra absoluta.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { brotliCompressSync, constants, gzipSync } from "node:zlib";
import { chromium } from "playwright-core";
import { videoDeMano } from "./video-mano.mjs";

const PUERTO = 4197;
const SEGUNDOS = Number(process.argv[2]) || 10;
const BASE = `http://localhost:${PUERTO}`;

// ---------- Tamaños de descarga ----------
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const mbs = (n) => `${(n / 1e6).toFixed(2)} MB`;
const tam = (ruta) => {
  const b = readFileSync(ruta);
  return { crudo: b.length, gzip: gzipSync(b, { level: 9 }).length, brotli: brotliCompressSync(b, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length };
};
const { globSync } = await import("node:fs");
const una = (patron) => globSync(patron, { cwd: "dist" }).map((f) => `dist/${f}`)[0];
const archivos = [
  ["Modelo hand_landmarker.task", una("modelos/hand-landmarker-*/hand_landmarker.task")],
  ["wasm (worker)", una("modelos/mediapipe-vision-*/vision_wasm_module_internal.wasm")],
  ["Cargador del wasm (worker)", una("modelos/mediapipe-vision-*/vision_wasm_module_internal.js")],
  ["Worker con MediaPipe", una("assets/mediapipe-trabajador-*.js")],
  ["Módulo Recta (JS)", una("assets/ModuloRecta-*.js")],
  ["Módulo Recta (CSS)", una("assets/ModuloRecta-*.css")],
  ["wasm (hilo principal, respaldo)", una("modelos/mediapipe-vision-*/vision_wasm_internal.wasm")],
  ["MediaPipe en el hilo (respaldo)", una("assets/mediapipe-[!t]*.js")],
];
console.log("\nTamaño de descarga (la primera vez; después, del service worker)");
console.log("| Archivo | Sin comprimir | gzip | brotli |\n|---|---|---|---|");
let total = { crudo: 0, gzip: 0, brotli: 0 };
for (const [nombre, ruta] of archivos) {
  const t = tam(ruta);
  console.log(`| ${nombre} | ${mbs(t.crudo)} | ${mbs(t.gzip)} | ${mbs(t.brotli)} |`);
  if (archivos.indexOf(archivos.find((a) => a[0] === nombre)) < 6) for (const k in total) total[k] += t[k];
}
console.log(`| **Total con worker** | ${mbs(total.crudo)} | ${mbs(total.gzip)} | ${mbs(total.brotli)} |`);

// ---------- Servidor y navegador ----------
const servidor = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PUERTO), "--strictPort"], { stdio: "pipe" });
process.on("exit", () => servidor.kill());
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build?)")));
});
const video = await videoDeMano();
const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    `--use-file-for-fake-video-capture=${video}`,
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
  ],
});
const cdpNav = await nav.newBrowserCDPSession();

async function procesos() {
  const { processInfo } = await cdpNav.send("SystemInfo.getProcessInfo");
  return processInfo;
}
const rss = (pid) => {
  try {
    return Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, "utf8"))[1]) * 1024;
  } catch {
    return 0;
  }
};

async function medir({ gama, cpu, fondo, delegado, dedo = false, hilo = false }) {
  const ctx = await nav.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["camera"], serviceWorkers: "block" });
  await ctx.addInitScript(() => {
    localStorage.setItem("tactilia-intro-vista-linear_regression", "1");
    localStorage.setItem("tactilia-quiz-pre-linear_regression", "saltado");
  });
  await ctx.route(/google|firebase|gstatic/, (r) => r.abort());
  const pag = await ctx.newPage();
  const cdp = await ctx.newCDPSession(pag);
  await cdp.send("Performance.enable");
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const q = new URLSearchParams();
  if (fondo === "ligero") q.set("nivel", "1");
  if (delegado === "CPU") q.set("delegado", "cpu");
  if (hilo) q.set("hilo", "principal");
  await pag.goto(`${BASE}/modulo/recta?${q}`);
  const t0 = Date.now();
  if (dedo) {
    await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
    await pag.getByRole("button", { name: "Datos de ejemplo" }).click();
  } else {
    await pag.getByRole("button", { name: "Activar cámara" }).click();
    await pag.waitForFunction(() => window.__manos?.activo && window.__manos.detectadas >= 1, null, { timeout: 180_000 });
  }
  const listo = (Date.now() - t0) / 1000;
  // Que el ritmo y el fondo se asienten; con GPU, que dé tiempo a pasar a CPU si no da abasto (~10 s)
  await pag.waitForTimeout(delegado === "GPU" ? 15_000 : 4000);

  const metricas = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map((m) => [m.name, m.value]));
  const m0 = await metricas();
  const p0 = await procesos();
  const w0 = Date.now();
  const muestras = [];
  // fps de la interfaz con su propio contador (también sin cámara)
  await pag.evaluate(() => {
    window.__cuadros = 0;
    const f = () => {
      window.__cuadros++;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  for (let s = 0; s < SEGUNDOS; s++) {
    await pag.waitForTimeout(1000);
    muestras.push(await pag.evaluate(() => ({ manos: window.__manos ? { ...window.__manos } : null, fondo: window.__fondo ? { fps: window.__fondo.fps, nivel: window.__fondo.nivel } : null })));
  }
  const wall = (Date.now() - w0) / 1000;
  const cuadros = await pag.evaluate(() => window.__cuadros);
  const m1 = await metricas();
  const p1 = await procesos();
  const delta = (tipo) => {
    let t = 0;
    for (const a of p1.filter((p) => p.type === tipo)) {
      const b = p0.find((p) => p.id === a.id);
      if (b) t += a.cpuTime - b.cpuTime;
    }
    return t / wall;
  };
  const renderers = p1.filter((p) => p.type === "renderer");
  const memRss = Math.max(...renderers.map((p) => rss(p.id)));
  const promedio = (f) => {
    const v = muestras.map(f).filter((x) => typeof x === "number");
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const r = {
    gama,
    fondo: `${fondo} (nivel ${muestras.at(-1).fondo?.nivel ?? "?"}, ${Math.round(promedio((m) => m.fondo?.fps) ?? 0)} fps)`,
    caso: dedo
      ? "dedo, sin cámara"
      : `${hilo ? "hilo principal" : "worker"}, ${delegado === "CPU" ? "CPU (wasm)" : `pide GPU*, queda en ${muestras.at(-1).manos?.delegado}`}`,
    listo: dedo ? "—" : `${listo.toFixed(1)} s`,
    inf: dedo ? "—" : (promedio((m) => m.manos?.inferenciasPorSegundo) ?? 0).toFixed(1),
    ms: dedo ? "—" : `${Math.round(promedio((m) => m.manos?.msInferencia) ?? 0)} / ${Math.round(promedio((m) => m.manos?.msCuadro) ?? 0)}`,
    nivel: dedo ? "—" : `${muestras.at(-1).manos?.nivel} (${muestras.at(-1).manos?.anchoEntrada} px)`,
    ui: Math.round(cuadros / wall),
    hilo: `${Math.round(((m1.TaskDuration - m0.TaskDuration) / wall) * 100)} %`,
    cpuPag: `${Math.round(delta("renderer") * 100)} %`,
    cpuGpu: `${Math.round(delta("gpu") * 100)} %`,
    mem: `${Math.round(memRss / 1e6)} MB / ${Math.round(m1.JSHeapUsedSize / 1e6)} MB`,
  };
  await ctx.close();
  return r;
}

const casos = [];
// SOLO=GPU node tests/e2e/medir-manos.mjs: solo los casos que piden GPU
for (const [gama, cpu] of [
  ["Media (CPU ×4)", 4],
  ["Baja (CPU ×6)", 6],
]) {
  for (const fondo of ["activo", "ligero"]) {
    casos.push({ gama, cpu, fondo, dedo: true });
    casos.push({ gama, cpu, fondo, delegado: "CPU" });
    casos.push({ gama, cpu, fondo, delegado: "GPU" });
  }
  casos.push({ gama, cpu, fondo: "activo", delegado: "CPU", hilo: true });
}

console.log(`\nEn marcha (${SEGUNDOS} s por caso). «ms»: inferencia / cuadro completo. «Memoria»: RSS del proceso / heap de JS.`);
console.log("| Gama | Fondo | Caso | Listo en | Inferencias/s | ms | Nivel (entrada) | UI fps | Hilo principal | CPU página | CPU GPU | Memoria |");
console.log("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const c of casos.filter((c) => !process.env.SOLO || (process.env.SOLO === "GPU" && c.delegado === "GPU"))) {
  try {
    const r = await medir(c);
    console.log(`| ${r.gama} | ${r.fondo} | ${r.caso} | ${r.listo} | ${r.inf} | ${r.ms} | ${r.nivel} | ${r.ui} | ${r.hilo} | ${r.cpuPag} | ${r.cpuGpu} | ${r.mem} |`);
  } catch (e) {
    console.log(`| ${c.gama} | ${c.fondo} | ${c.dedo ? "dedo" : c.delegado} | error: ${String(e).split("\n")[0]} |`);
  }
}
await nav.close();
process.exit(0);
