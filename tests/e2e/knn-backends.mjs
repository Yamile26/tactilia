// Regresión de «¿Qué ve la cámara?»: el modelo predice sin errores en WebGL,
// wasm y cpu, con 2 y 3 clases de 30 ejemplos, al borrar una clase en plena
// predicción y al cambiar k. Y el vigilante: un cuadro lento no es un error,
// un fallo suelto se reintenta solo, y dos seguidos sí muestran el aviso.
//
//   npm run build && npm run test:e2e
//   npm run test:e2e -- wasm            (solo un backend)
//
// Usa la cámara falsa de Chromium. Si Playwright no encuentra su Chromium,
// indica uno con CHROMIUM=/ruta/al/ejecutable.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PUERTO = 4191;
const URL = `http://localhost:${PUERTO}/modulo/camara`;
const BACKENDS = process.argv.slice(2).filter((a) => ["webgl", "wasm", "cpu"].includes(a));
const fallos = [];
const comprobar = (ok, texto) => {
  console.log(`  ${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) fallos.push(texto);
};

// Directo con node (no con npx): así kill() cierra el servidor y no un intermediario
const servidor = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PUERTO), "--strictPort"], {
  stdio: "pipe",
});
process.on("exit", () => servidor.kill()); // también si la prueba se cae
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build?)")));
});

const nav = await chromium.launch({
  executablePath: process.env.CHROMIUM || undefined,
  args: [
    "--use-fake-device-for-media-stream",
    "--use-fake-ui-for-media-stream",
    "--enable-unsafe-swiftshader",
    "--use-angle=swiftshader",
  ],
});

/** Abre el módulo con un backend y, si se pide, un script que sabotea cuadros */
async function abrir(backend, sabotaje) {
  const ctx = await nav.newContext({ viewport: { width: 414, height: 896 }, permissions: ["camera"], serviceWorkers: "block" });
  // La introducción ya se vio (tiene su propia prueba: intro.mjs)
  await ctx.addInitScript(() => {
    localStorage.setItem("tactilia-intro-vista-knn", "1");
    localStorage.setItem("tactilia-quiz-pre-knn", "saltado"); // el quiz tiene su prueba: cierre.mjs
  });
  if (sabotaje) await ctx.addInitScript(sabotaje);
  const pag = await ctx.newPage();
  const errores = [];
  pag.on("console", (m) => m.type() === "error" && /\[knn\]|\[modelo\]/.test(m.text()) && errores.push(m.text()));
  pag.on("pageerror", (e) => errores.push(String(e)));
  await pag.goto(`${URL}?backend=${backend}`);
  await pag.getByRole("button", { name: "Activar cámara" }).click({ timeout: 120_000 });
  await pag.waitForFunction(() => window.__knn?.backend, null, { timeout: 120_000 });
  return { ctx, pag, errores };
}

const alerta = (pag) => pag.locator(".knn__error [role=alert]");
const estado = (pag) => pag.evaluate(() => ({ ...window.__knn }));

/** Mantiene pulsado «Enseñar» hasta que la clase tiene 30 ejemplos */
async function ensenar30(pag, i) {
  const t0 = Date.now();
  const boton = pag.locator(".clase__ensenar").nth(i);
  await boton.scrollIntoViewIfNeeded();
  const caja = await boton.boundingBox();
  await pag.mouse.move(caja.x + caja.width / 2, caja.y + caja.height / 2);
  await pag.mouse.down();
  await pag.locator(".clase__contador").nth(i).filter({ hasText: /^30\/30/ }).waitFor({ timeout: 180_000 });
  await pag.mouse.up();
  return (Date.now() - t0) / 1000;
}

async function probarBackend(backend) {
  console.log(`\n${backend}`);
  const { ctx, pag, errores } = await abrir(backend);
  const real = (await estado(pag)).backend;
  comprobar(real === backend, `backend en uso: ${real}`);
  await pag.getByRole("button", { name: "Añadir clase" }).click();
  const tiempos = [];
  for (const i of [0, 1, 2]) tiempos.push(await ensenar30(pag, i));
  const cont = await pag.locator(".clase__contador").allTextContents();
  comprobar(cont.every((c) => c.startsWith("30/30")), `3 clases × 30 ejemplos (${cont.map((c) => c.split(" ")[0]).join(", ")}) en ${tiempos.map((t) => t.toFixed(1)).join(" / ")} s`);

  // Cambiar k mientras predice: deslizador y botones
  for (const k of ["1", "10", "4"]) {
    await pag.locator("#control-k").fill(k);
    await pag.waitForTimeout(700);
  }
  await pag.getByRole("button", { name: "Subir k" }).click();
  await pag.getByRole("button", { name: "Bajar k" }).click();
  await pag.getByRole("button", { name: "Bajar k" }).click();
  await pag.waitForTimeout(1500);
  const vecinos3 = await pag.locator(".vecino").count();
  comprobar(vecinos3 === 3, `k cambiado 6 veces; con k = 3 votan ${vecinos3} vecinos`);
  const m3 = await estado(pag);

  // El «?» del video: 44 px, arriba a la derecha, sin tocar la etiqueta de la ganadora
  const geo = await pag.evaluate(() => {
    const a = document.querySelector(".ayuda-video").getBoundingClientRect();
    const e = document.querySelector(".knn__etiqueta").getBoundingClientRect();
    const v = document.querySelector(".knn__visor").getBoundingClientRect();
    const cruzan = a.left < e.right && e.left < a.right && a.top < e.bottom && e.top < a.bottom;
    return { lado: Math.round(a.width), alto: Math.round(a.height), cruzan, esquina: Math.abs(a.right - v.right) < 2 && Math.abs(a.top - v.top) < 2 };
  });
  comprobar(geo.lado >= 44 && geo.alto >= 44 && geo.esquina && !geo.cruzan, `«?» de ${geo.lado}×${geo.alto} en la esquina superior derecha, sin tocar la etiqueta de la ganadora`);
  await pag.locator(".ayuda-video").focus();
  await pag.keyboard.press("Enter");
  await pag.waitForTimeout(200);
  const abierta = (await pag.locator(".intro").count()) === 1;
  await pag.keyboard.press("Escape");
  await pag.waitForTimeout(200);
  comprobar(abierta && (await pag.evaluate(() => document.activeElement?.classList.contains("ayuda-video"))), "con teclado, «?» abre la intro y al cerrarla el foco vuelve a él");

  // Borrar una clase en plena predicción y seguir 10 s con 2 clases × 30
  await pag.getByRole("button", { name: "Borrar Clase C" }).click();
  const fpsAntes = (await estado(pag)).fps;
  await pag.waitForTimeout(10_000);
  const m2 = await estado(pag);
  comprobar((await pag.locator(".clase").count()) === 2, "clase C borrada en plena predicción");
  comprobar((await pag.locator(".knn__veredicto").count()) === 1, "sigue prediciendo con 2 clases");
  comprobar((await alerta(pag).count()) === 0, "sin aviso de error");
  comprobar(errores.length === 0, `sin errores en la consola${errores.length ? ": " + errores.join(" | ") : ""}`);
  comprobar(!m2.ultimoError, `sin fallos de inferencia${m2.ultimoError ? ": " + m2.ultimoError : ""}`);
  const nota = await pag.locator(".knn__nota", { hasText: "va más lento" }).textContent().catch(() => null);
  console.log(
    `    calentamiento ${m3.calentamientoMs} ms · inferencia ${m3.msInferencia} ms (3 clases) / ${m2.msInferencia} ms (2 clases)` +
      ` · cada ${m2.intervaloMs} ms · ${fpsAntes ?? "?"}→${m2.fps} predicciones/s · ${m2.tensores} tensores` +
      `\n    nota de lentitud: ${nota ? `«${nota.trim()}»` : "no (va fluido)"}`,
  );
  await ctx.close();
}

// Sabotajes: se aplican a los cuadros que van del video al modelo
const sabotear = (modo) => `(() => {
  const original = CanvasRenderingContext2D.prototype.drawImage;
  let n = 0;
  CanvasRenderingContext2D.prototype.drawImage = function (src, ...r) {
    if (src instanceof HTMLVideoElement && this.canvas.width === 224) {
      n++;
      const plan = ${JSON.stringify(modo)};
      if (n === plan.desde || (plan.seguidos === 2 && n === plan.desde + 1)) {
        if (plan.tipo === "lento") { const t = performance.now(); while (performance.now() - t < plan.ms) {} }
        else throw new Error("fallo simulado " + n);
      }
    }
    return original.call(this, src, ...r);
  };
})()`;

async function probarVigilante(backend) {
  console.log(`\nvigilante (${backend})`);
  const preparar = async (modo) => {
    const p = await abrir(backend, sabotear(modo));
    await p.pag.getByRole("button", { name: "Añadir clase" }).click().catch(() => {});
    return p;
  };

  // 1. Un cuadro lento (4 s, mucho más que lo normal) después del calentamiento: no es un error
  let { ctx, pag } = await preparar({ tipo: "lento", ms: 4000, desde: 8, seguidos: 1 });
  await pag.waitForTimeout(12_000);
  let m = await estado(pag);
  comprobar((await alerta(pag).count()) === 0 && !m.ultimoError, `un cuadro de 4 s no da error (típico ${m.msInferencia} ms)`);
  await ctx.close();

  // 2. Un fallo suelto: se descarta el cuadro, se reintenta solo y sigue
  ({ ctx, pag } = await preparar({ tipo: "fallo", desde: 8, seguidos: 1 }));
  await pag.waitForFunction(() => window.__knn?.reintentos === 1, null, { timeout: 60_000 });
  await pag.waitForTimeout(3000);
  m = await estado(pag);
  comprobar((await alerta(pag).count()) === 0, `un fallo suelto se reintenta sin aviso (registrado: «${m.ultimoError}»)`);
  await ctx.close();

  // 3. Dos fallos seguidos: ahora sí el aviso, que dice qué hacer y no culpa a la memoria
  ({ ctx, pag } = await preparar({ tipo: "fallo", desde: 8, seguidos: 2 }));
  await alerta(pag).waitFor({ timeout: 60_000 });
  const texto = await alerta(pag).textContent();
  comprobar(/Reiniciar el modelo/.test(texto) && !/memoria/i.test(texto), `dos fallos seguidos: «${texto.trim()}»`);
  await pag.getByRole("button", { name: "Reiniciar el modelo" }).click();
  await pag.waitForTimeout(5000);
  comprobar((await alerta(pag).count()) === 0, "«Reiniciar el modelo» lo recupera");
  await ctx.close();
}

try {
  for (const b of BACKENDS.length ? BACKENDS : ["webgl", "wasm", "cpu"]) await probarBackend(b);
  await probarVigilante(BACKENDS[0] ?? "wasm");
} catch (e) {
  fallos.push(String(e));
  console.error(e);
} finally {
  await nav.close();
  servidor.kill();
}
console.log(fallos.length ? `\n${fallos.length} FALLOS` : "\nTodo bien");
process.exit(fallos.length ? 1 : 0);
