// «Recta con la mano» de punta a punta, con el build de pruebas (los eventos
// van a la consola; Google queda bloqueado: nada sale a la red).
//
//   npm run build:pruebas && npm run test:recta
//
// A. Portada: la tarjeta lleva al módulo y no descarga nada del detector.
// B. Con el dedo: intro, quiz, poner y quitar puntos, mover la recta con uno y
//    con dos dedos, «Ajuste óptimo», meta cumplida y eventos. Sin descargas.
// C. Teclado y movimiento reducido.
// D. Con la cámara (falsa, con un video de una mano): el detector se descarga
//    de nuestro dominio, ve la mano, se libera al ocultar la pestaña, se rehace
//    sin red al volver y se apaga al salir.
// E. Medidas a 360, 414, 768, 1024 y 1440 px: sin desborde, objetivos ≥ 44 px.
//
// Si Playwright no encuentra su Chromium: CHROMIUM=/ruta.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { videoDeMano } from "./video-mano.mjs";

const PUERTO = 4194;
const BASE = `http://localhost:${PUERTO}`;
const fallos = [];
const comprobar = (ok, texto) => {
  console.log(`  ${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) fallos.push(texto);
  return ok;
};

const servidor = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--outDir", "dist-pruebas", "--port", String(PUERTO), "--strictPort"],
  { stdio: "pipe" },
);
process.on("exit", () => servidor.kill());
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build:pruebas?)")));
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

const DEL_DETECTOR = /\/modelos\/(hand-landmarker|mediapipe-vision)|\/assets\/mediapipe-/;

async function abrir({ w = 414, h = 896, ruta = "/modulo/recta", intro = true, quiz = true, consulta = "" } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, permissions: ["camera"], serviceWorkers: "block", hasTouch: true });
  await ctx.addInitScript(
    ({ intro, quiz }) => {
      if (intro) localStorage.setItem("tactilia-intro-vista-linear_regression", "1");
      if (quiz) localStorage.setItem("tactilia-quiz-pre-linear_regression", "saltado");
    },
    { intro, quiz },
  );
  await ctx.route(/google|firebase|gstatic/, (r) => r.abort());
  const pag = await ctx.newPage();
  const registro = { eventos: [], errores: [], descargas: [] };
  pag.on("console", (m) => {
    const t = m.text();
    if (t.startsWith("[track]")) registro.eventos.push(t);
    if (m.type() === "error" && !/Failed to load resource|ERR_FAILED|firebase|google/i.test(t)) registro.errores.push(t);
  });
  pag.on("pageerror", (e) => registro.errores.push(String(e)));
  pag.on("request", (r) => DEL_DETECTOR.test(r.url()) && registro.descargas.push(r.url()));
  await pag.goto(BASE + ruta + consulta);
  return { ctx, pag, registro };
}

const estado = (pag) => pag.evaluate(() => window.__recta?.());
const evento = (r, nombre) => r.eventos.filter((e) => new RegExp(`\\] (\\(descartado: sin consentimiento\\) )?${nombre}\\b`).test(e));

/** Punto de la escena (px de la página) para unas coordenadas de datos */
async function enDatos(pag, x, y) {
  return pag.evaluate(
    ([x, y]) => {
      const el = document.querySelector(".recta__escena");
      const r0 = el.getBoundingClientRect();
      if (r0.top < 0 || r0.bottom > innerHeight) el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      // Mismos márgenes que grafico.ts
      const M = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 };
      const aw = r.width - M.izquierda - M.derecha;
      const ah = r.height - M.arriba - M.abajo;
      return { x: r.left + M.izquierda + (x / 10) * aw, y: r.top + M.arriba + (1 - y / 10) * ah };
    },
    [x, y],
  );
}

async function tocar(pag, x, y) {
  const p = await enDatos(pag, x, y);
  await pag.mouse.move(p.x, p.y);
  await pag.mouse.down();
  await pag.mouse.up();
  await pag.waitForTimeout(40);
}

/** Dos dedos a la vez (eventos de puntero sintéticos con ids distintos) */
async function dosDedos(pag, a, b) {
  const pa = await enDatos(pag, a[0], a[1]);
  const pb = await enDatos(pag, b[0], b[1]);
  await pag.evaluate(
    ([pa, pb]) => {
      const el = document.querySelector(".recta__escena");
      const ev = (tipo, id, p) =>
        el.dispatchEvent(new PointerEvent(tipo, { pointerId: id, pointerType: "touch", clientX: p.x, clientY: p.y, bubbles: true, isPrimary: id === 11 }));
      ev("pointerdown", 11, pa);
      ev("pointerdown", 12, pb);
      ev("pointermove", 12, { x: pb.x + 1, y: pb.y });
      ev("pointermove", 12, pb);
      ev("pointerup", 12, pb);
      ev("pointerup", 11, pa);
    },
    [pa, pb],
  );
  await pag.waitForTimeout(50);
}

// ---------------------------------------------------------------------------
console.log("\nA. Portada");
{
  const { ctx, pag, registro } = await abrir({ ruta: "/" });
  const tarjeta = pag.getByRole("link", { name: /Recta con la mano/ });
  comprobar((await tarjeta.count()) === 1, "la tarjeta «Recta con la mano» es un enlace");
  await pag.waitForTimeout(800);
  comprobar(registro.descargas.length === 0, "la portada no pide nada del detector de manos");
  await tarjeta.click();
  await pag.waitForURL("**/modulo/recta");
  comprobar(true, "la tarjeta lleva a /modulo/recta");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nB. Con el dedo (414 px)");
{
  const { ctx, pag, registro } = await abrir({ intro: false, quiz: false });
  await pag.locator(".intro").waitFor({ timeout: 10_000 }).catch(() => {});
  comprobar((await pag.locator(".intro").count()) === 1, "la introducción se abre la primera vez");
  const textoIntro = await pag.locator(".intro").innerText();
  comprobar(/Qué vas a aprender/.test(textoIntro) && /Cómo se juega/.test(textoIntro) && /Tu meta/.test(textoIntro), "intro con los tres bloques");
  await pag.getByRole("button", { name: "Entendido, empezar" }).click();
  comprobar(await pag.getByText("Antes de empezar: 3 preguntas rápidas").isVisible(), "quiz previo");
  const opciones = await pag.locator(".quiz__pregunta").evaluateAll((fs) => fs.map((f) => f.querySelectorAll("input[type=radio]").length));
  comprobar(opciones.length === 3 && opciones.every((n) => n === 4), `3 preguntas de 4 opciones (${opciones.join(", ")})`);
  const textoQuiz = await pag.locator(".quiz").innerText();
  comprobar(/Inclinación|inclinación/.test(textoQuiz) && /x = 0/.test(textoQuiz), "con el vocabulario del módulo (inclinación, altura en x = 0)");
  comprobar(!/cada paso a la derecha/.test(textoQuiz), "sin explicaciones en el previo");
  await pag.getByRole("button", { name: "Saltar" }).click();
  comprobar(await pag.getByText(/video y los puntos de tu mano se procesan aquí/).isVisible(), "pantalla previa con el aviso de privacidad");
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".recta__escena").waitFor();
  comprobar(await pag.getByText("Sin cámara: juegas con el dedo.").isVisible(), "modo dedo, sin cámara");

  for (const [x, y] of [[1, 2], [2, 3.2], [4, 3.9], [6, 5.4], [8, 6.1], [9, 7.5]]) await tocar(pag, x, y);
  let s = await estado(pag);
  comprobar(s.puntos.length === 6, `6 toques ponen 6 puntos (${s.puntos.length})`);
  comprobar(Math.abs(s.puntos[2].x - 4) < 0.1 && Math.abs(s.puntos[2].y - 3.9) < 0.1, `el punto cae donde se toca (${JSON.stringify(s.puntos[2])})`);
  await tocar(pag, 6, 5.4);
  s = await estado(pag);
  comprobar(s.puntos.length === 5, "tocar un punto lo quita");
  await tocar(pag, 6, 5.4);

  // Mover la recta: un dedo la lleva por donde toca
  await pag.getByText("Mover recta", { exact: true }).click();
  const a = await enDatos(pag, 5, 5);
  const b = await enDatos(pag, 3, 7);
  await pag.mouse.move(a.x, a.y);
  await pag.mouse.down();
  await pag.mouse.move(b.x, b.y, { steps: 5 });
  await pag.mouse.up();
  s = await estado(pag);
  const yEn3 = s.recta.m * 3 + (s.recta.py - s.recta.m * s.recta.px);
  comprobar(Math.abs(yEn3 - 7) < 0.15, `un dedo: la recta pasa por donde se suelta (y(3) = ${yEn3.toFixed(2)})`);
  // Dos dedos: la recta pasa por los dos
  await dosDedos(pag, [2, 2], [8, 8]);
  s = await estado(pag);
  const y = (x) => s.recta.m * x + (s.recta.py - s.recta.m * s.recta.px);
  comprobar(Math.abs(y(2) - 2) < 0.15 && Math.abs(y(8) - 8) < 0.15, `dos dedos: pasa por los dos (m = ${s.recta.m.toFixed(2)})`);
  comprobar(s.mse > 0 && s.minimo !== null && s.mse >= s.minimo, `error ${s.mse.toFixed(2)} ≥ mínimo ${s.minimo?.toFixed(2)}`);
  const lectura = await pag.locator(".recta__lectura").innerText();
  comprobar(/Error \(MSE\)/.test(lectura) && /Mínimo/.test(lectura) && /y = /.test(lectura) && /6 puntos/.test(lectura), "se ven el error, el mínimo, la ecuación y los puntos");
  comprobar(/residuo/.test(await pag.locator(".recta__explicacion").innerText()), "texto «¿Qué es el error?»");

  // Ajuste óptimo: animado hasta el mínimo
  await pag.getByRole("button", { name: "Ajuste óptimo" }).click();
  await pag.waitForTimeout(150);
  const aMitad = await estado(pag);
  await pag.waitForTimeout(1100);
  s = await estado(pag);
  comprobar(aMitad.mse > s.mse + 1e-6, `la recta se anima (error a los 150 ms: ${aMitad.mse.toFixed(3)})`);
  comprobar(Math.abs(s.mse - s.minimo) < 1e-6, `«Ajuste óptimo» llega al mínimo (${s.mse.toFixed(3)})`);
  comprobar((await pag.getByText("Ahora, las mismas 3 preguntas").count()) === 0, "el botón solo no cumple la meta");
  // Moverla uno mismo cerca del mínimo sí la cumple (subir b 0,2: el error sube 0,04)
  await pag.getByRole("button", { name: "Subir Altura en x = 0 (b)" }).click();
  await pag.waitForTimeout(300);
  comprobar((await pag.getByText("Ahora, las mismas 3 preguntas").count()) === 1, "moverla tú cerca del mínimo completa el módulo (aparece el quiz final)");
  comprobar(
    await pag.evaluate(() => {
      const r = document.querySelector(".cierre .descubriste");
      const q = document.querySelector(".cierre .quiz");
      return Boolean(r && q && r.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING && r.querySelectorAll("li").length === 3);
    }),
    "«Lo que descubriste» va justo antes del quiz final, con 3 puntos",
  );
  // Quiz final: las correctas, y luego las explicaciones y la opinión
  const quizFinal = pag.locator(".quiz").last();
  for (const t of ["El promedio de las distancias verticales", "Que tiene el menor error posible", "La inclinación de la recta"]) await quizFinal.getByText(t).click();
  await quizFinal.getByRole("button", { name: "Ver mi resultado" }).click();
  await pag.waitForTimeout(300);
  const resultado = await pag.locator(".cierre").innerText();
  comprobar(/3\/3/.test(resultado) && /cada paso a la derecha/.test(resultado), "resultado 3/3 con las explicaciones");
  comprobar(await pag.getByText("¿Qué tal estuvo?").isVisible(), "pide la opinión");

  await pag.waitForTimeout(1700); // las métricas esperan 1,5 s
  for (const n of ["module_started", "points_added", "line_moved", "best_fit_clicked", "module_completed"])
    comprobar(evento(registro, n).length >= 1, `evento ${n}: ${evento(registro, n)[0]?.replace(/^\[track\] /, "") ?? "no"}`);
  comprobar(evento(registro, "module_started").some((e) => e.includes('"linear_regression"')), "module_started con linear_regression");
  comprobar(evento(registro, "line_moved").some((e) => /"touch"|"controls"/.test(e)), "line_moved dice con qué se movió");
  comprobar(registro.descargas.length === 0, "con el dedo no se descarga nada del detector");
  comprobar(registro.errores.length === 0, `sin errores${registro.errores.length ? ": " + registro.errores.join(" | ") : ""}`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nC. Teclado y movimiento reducido");
{
  const { ctx, pag } = await abrir({ consulta: "?motion=reduced" });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  const escena = pag.locator(".recta__escena");
  await escena.focus();
  await pag.keyboard.press("Enter");
  await pag.keyboard.press("ArrowRight");
  await pag.keyboard.press("ArrowRight");
  await pag.keyboard.press("Shift+ArrowUp");
  await pag.keyboard.press("Enter");
  let s = await estado(pag);
  comprobar(s.puntos.length === 2 && s.puntos[1].x === 6 && s.puntos[1].y === 7, `con flechas y Enter se ponen puntos (${JSON.stringify(s.puntos)})`);
  await pag.getByText("Mover recta", { exact: true }).click();
  await escena.focus();
  const m0 = (await estado(pag)).recta.m;
  await pag.keyboard.press("ArrowRight");
  await pag.keyboard.press("ArrowUp");
  s = await estado(pag);
  comprobar(Math.abs(s.recta.m - m0 - 0.1) < 1e-9, "→ inclina la recta");
  await pag.getByRole("button", { name: "Ajuste óptimo" }).click();
  await pag.waitForTimeout(60);
  s = await estado(pag);
  comprobar(Math.abs(s.mse - s.minimo) < 1e-6, "con movimiento reducido, el ajuste es inmediato (sin animación)");
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nD. Con la cámara (video falso de una mano)");
{
  const { ctx, pag, registro } = await abrir();
  await pag.getByRole("button", { name: "Activar cámara" }).click();
  await pag.waitForFunction(() => window.__manos?.activo, null, { timeout: 120_000 });
  const m0 = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(true, `detector listo: ${m0.modo}, delegado ${m0.delegado}, calentamiento ${m0.calentamientoMs} ms`);
  const archivos = [...new Set(registro.descargas.map((u) => new URL(u).pathname))];
  comprobar(archivos.every((u) => u.startsWith("/")) && registro.descargas.every((u) => u.startsWith(BASE)), `todo sale de nuestro dominio: ${archivos.join(", ")}`);
  comprobar(archivos.some((u) => u.endsWith(".task")) && archivos.some((u) => u.endsWith(".wasm")), "se descargan el modelo y el wasm");
  await pag.waitForFunction(() => window.__manos?.detectadas >= 1, null, { timeout: 30_000 }).catch(() => {});
  const m1 = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(m1.detectadas >= 1, `ve la mano del video (${m1.detectadas}); ${m1.inferenciasPorSegundo} inferencias/s, ${m1.msInferencia} ms`);
  comprobar(/Veo tu mano/.test(await pag.locator(".manos-estado").innerText()), "lo dice: «Veo tu mano…»");
  comprobar(evento(registro, "camera_permission").some((e) => e.includes('"granted"')), "evento camera_permission(granted)");
  await pag.getByRole("button", { name: "Usar dos manos" }).click();
  await pag.getByRole("button", { name: "Ver los puntos de la mano" }).click();
  await pag.waitForTimeout(1500);
  comprobar(!(await pag.evaluate(() => window.__manos.ultimoError)), "dos manos y sin puntos: sin errores");

  // Pestaña oculta: cámara apagada y detector liberado
  const ocultar = (oculta) =>
    pag.evaluate((oculta) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => oculta });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (oculta ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, oculta);
  const grandes = () => registro.descargas.filter((u) => /\.(task|wasm)$/.test(u)).length;
  const antes = grandes();
  await ocultar(true);
  await pag.waitForTimeout(800);
  const oculto = await pag.evaluate(() => ({ activo: window.__manos.activo, video: Boolean(document.querySelector("video").srcObject) }));
  comprobar(!oculto.activo && !oculto.video, `al ocultar la pestaña: cámara apagada (${!oculto.video}) y detector liberado (${!oculto.activo})`);
  await ocultar(false);
  await pag.waitForFunction(() => window.__manos?.activo && window.__manos.detectadas >= 1, null, { timeout: 60_000 }).catch(() => {});
  const vuelta = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(vuelta.activo && vuelta.detectadas >= 1, "al volver: se rehace y sigue viendo la mano");
  comprobar(grandes() === antes, "al volver no se descargan otra vez el modelo ni el wasm (se rehace desde la memoria)");

  await pag.getByRole("link", { name: "Volver al inicio" }).click();
  await pag.waitForURL(BASE + "/");
  await pag.waitForTimeout(500);
  const fuera = await pag.evaluate(() => ({ manos: Boolean(window.__manos), recta: Boolean(window.__recta) }));
  comprobar(!fuera.manos && !fuera.recta, "al salir del módulo: detector y escena fuera");
  comprobar(registro.errores.length === 0, `sin errores${registro.errores.length ? ": " + registro.errores.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nE. Medidas (con el dedo)");
for (const [w, h] of [
  [360, 740],
  [414, 896],
  [768, 1024],
  [1024, 768],
  [1440, 900],
]) {
  const { ctx, pag } = await abrir({ w, h });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".recta__escena").waitFor();
  await pag.getByRole("button", { name: "Datos de ejemplo" }).click();
  await pag.evaluate(() => scrollTo(0, 0));
  const r = await pag.evaluate(() => {
    const doc = document.documentElement;
    const desborde = doc.scrollWidth > doc.clientWidth + 1;
    const pequenos = [...document.querySelectorAll(".recta button, .recta a, .recta input[type=range], .recta .segmentado label, .recta__escena")]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => (r.width < 44 || r.height < 44) && !el.classList.contains("ayuda-video__circulo"))
      .map(({ el, r }) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
    const esc = document.querySelector(".recta__escena").getBoundingClientRect();
    const err = document.querySelector(".recta__lectura").getBoundingClientRect();
    const acc = document.querySelector(".recta__acciones").getBoundingClientRect();
    return { desborde, pequenos, escenaVisible: esc.top >= 0 && esc.bottom <= innerHeight, errorVisible: err.bottom <= innerHeight && acc.bottom <= innerHeight, alto: Math.round(esc.height) };
  });
  comprobar(!r.desborde, `${w}×${h}: sin desborde horizontal`);
  comprobar(r.pequenos.length === 0, `${w}×${h}: objetivos ≥ 44 px${r.pequenos.length ? ": " + r.pequenos.join(", ") : ""}`);
  comprobar(r.escenaVisible && r.errorVisible, `${w}×${h}: el gráfico (${r.alto} px de alto), el modo, «Ajuste óptimo» y el error se ven sin desplazar`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nF. Pantalla ancha: el escenario manda (cámara falsa)");
for (const [w, h] of [
  [1440, 900],
  [1280, 720],
  [1024, 768],
]) {
  const { ctx, pag, registro } = await abrir({ w, h, consulta: "?delegado=cpu" });
  await pag.getByRole("button", { name: "Activar cámara" }).click();
  await pag.waitForFunction(() => window.__manos?.detectadas >= 1, null, { timeout: 120_000 });
  await pag.evaluate(() => scrollTo(0, 0));
  await pag.waitForTimeout(500);
  const r = await pag.evaluate(() => {
    const esc = document.querySelector(".recta__escena").getBoundingClientRect();
    const lat = document.querySelector(".recta__columna-panel").getBoundingClientRect();
    const err = document.querySelector(".recta__lectura").getBoundingClientRect();
    const v = document.querySelector("video");
    return {
      pct: esc.width / innerWidth,
      ancho: Math.round(esc.width),
      alto: Math.round(esc.height),
      dentro: esc.top >= 0 && esc.bottom <= innerHeight,
      aspecto: esc.width / esc.height,
      aspectoVideo: v.videoWidth / v.videoHeight,
      lateral: lat.left >= esc.right && lat.width / innerWidth < 0.36,
      errorVisible: err.top >= 0 && err.bottom <= innerHeight,
      entrada: window.__manos.anchoEntrada,
    };
  });
  const minimo = h <= 720 ? 0.58 : 0.6; // 1280×720 con video 4:3: lo limita el alto
  comprobar(r.pct >= minimo && r.dentro, `${w}×${h}: escenario de ${r.ancho}×${r.alto} px (${Math.round(r.pct * 100)} % del ancho), entero a la vista`);
  comprobar(Math.abs(r.aspecto - r.aspectoVideo) < 0.01, `${w}×${h}: con la proporción del video (${r.aspecto.toFixed(3)} frente a ${r.aspectoVideo.toFixed(3)}), sin deformar ni recortar`);
  comprobar(r.lateral && r.errorVisible, `${w}×${h}: error y controles en la columna lateral, el error a la vista`);
  comprobar(r.entrada <= 320, `${w}×${h}: la entrada al detector sigue en ${r.entrada} px de ancho`);

  if (w === 1440) {
    // Sticky: al desplazar la columna lateral, el escenario no se mueve
    await pag.mouse.wheel(0, 700);
    await pag.waitForTimeout(300);
    const t1 = await pag.evaluate(() => [scrollY, document.querySelector(".recta__escena").getBoundingClientRect().top]);
    await pag.mouse.wheel(0, 500);
    await pag.waitForTimeout(300);
    const t2 = await pag.evaluate(() => [scrollY, document.querySelector(".recta__escena").getBoundingClientRect().top]);
    comprobar(t2[0] > t1[0] && Math.abs(t2[1] - t1[1]) < 1 && t1[1] >= 0, `sticky: la página baja ${Math.round(t2[0] - t1[0])} px y el escenario se queda en ${Math.round(t2[1])} px`);
    await pag.evaluate(() => scrollTo(0, 0));

    // Pantalla completa
    await pag.getByRole("button", { name: "Pantalla completa" }).click();
    await pag.waitForTimeout(600);
    const f = await pag.evaluate(() => {
      const visor = document.querySelector(".recta__visor");
      const esc = document.querySelector(".recta__escena").getBoundingClientRect();
      return {
        nativa: document.fullscreenElement === visor,
        simulada: visor.classList.contains("recta__visor--simulada"),
        llena: Math.max(esc.width / innerWidth, esc.height / innerHeight) > 0.98,
        flotante: document.querySelector(".recta__flotante")?.textContent ?? "",
        entrada: window.__manos.anchoEntrada,
      };
    });
    comprobar((f.nativa || f.simulada) && f.llena, `pantalla completa (${f.nativa ? "nativa" : "simulada"}): el escenario llena la pantalla`);
    comprobar(/Error .* mínimo/.test(f.flotante), `en pantalla completa se ve el error: «${f.flotante}»`);
    comprobar(f.entrada <= 320, `en pantalla completa la entrada al detector sigue en ${f.entrada} px`);
    await pag.getByRole("button", { name: "Salir de pantalla completa" }).click();
    await pag.waitForTimeout(400);
    const fuera = await pag.evaluate(() => !document.fullscreenElement && !document.querySelector(".recta__visor--completa"));
    comprobar(fuera, "«Salir» vuelve a la vista normal");

    // Respaldo sin Fullscreen API: se simula y Escape la cierra
    await pag.evaluate(() => {
      Element.prototype.requestFullscreen = undefined;
      Element.prototype.webkitRequestFullscreen = undefined;
    });
    await pag.getByRole("button", { name: "Pantalla completa" }).click();
    await pag.waitForTimeout(300);
    const sim = await pag.evaluate(() => {
      const v = document.querySelector(".recta__visor--simulada");
      if (!v) return null;
      const r = v.getBoundingClientRect();
      return { cubre: r.width >= innerWidth - 1 && r.height >= innerHeight - 1, sinDesplazar: getComputedStyle(document.documentElement).overflow === "hidden" };
    });
    comprobar(sim?.cubre && sim?.sinDesplazar, "sin Fullscreen API: se simula, cubre la ventana y la página no se desplaza");
    await pag.keyboard.press("Escape");
    await pag.waitForTimeout(200);
    comprobar(await pag.evaluate(() => !document.querySelector(".recta__visor--completa")), "Escape cierra la simulada");
  }
  comprobar(registro.errores.filter((e) => !/XNNPACK/.test(e)).length === 0, `${w}×${h}: sin errores en la consola`);
  await ctx.close();
}
{
  // El móvil se queda como está: sin botón de pantalla completa
  const { ctx, pag } = await abrir({ w: 414, h: 896 });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".recta__escena").waitFor();
  comprobar(!(await pag.locator(".recta__completa").isVisible()), "414 px: sin botón de pantalla completa (el móvil no cambia)");
  await ctx.close();
}

await nav.close();
console.log(fallos.length ? `\n${fallos.length} fallos:\n- ${fallos.join("\n- ")}` : "\nTodo bien.");
process.exit(fallos.length ? 1 : 0);
