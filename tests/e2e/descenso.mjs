// «Bajar la montaña» de punta a punta, con el build de pruebas (los eventos
// van a la consola; Google queda bloqueado: nada sale a la red).
//
//   npm run build:pruebas && npm run test:descenso
//
// A. Portada: la tarjeta lleva al módulo y no descarga nada del detector.
// B. Con el dedo: intro, sin quiz (pendiente), explorar, soltar, pausa,
//    reiniciar, tasa alta (se sale), nivel 2 (mínimo local y global), meta
//    cumplida y eventos. El mapa se pinta una vez por nivel. Sin descargas.
// C. Teclado y movimiento reducido.
// D. Con la cámara (falsa, con un video de una mano): el detector se descarga
//    de nuestro dominio, ve la mano, se libera al ocultar la pestaña, se rehace
//    sin red al volver y se apaga al salir. El mapa no se repinta.
// E. Medidas a 360, 414, 768, 1024 y 1440 px: sin desborde, objetivos ≥ 44 px,
//    el mapa, «Soltar» y el error a la vista sin desplazar.
// F. Pantalla ancha y pantalla completa.
//
// Si Playwright no encuentra su Chromium: CHROMIUM=/ruta.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { videoDeMano } from "./video-mano.mjs";

const PUERTO = 4195;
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
  servidor.stderr.on("data", (d) => /in use|error/i.test(String(d)) && mal(new Error(String(d))));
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

async function abrir({ w = 414, h = 896, ruta = "/modulo/descenso", intro = true, quiz = true, consulta = "", tactil = true } = {}) {
  const ctx = await nav.newContext({ viewport: { width: w, height: h }, permissions: ["camera"], serviceWorkers: "block", hasTouch: tactil });
  await ctx.addInitScript(
    ({ intro, quiz }) => {
      if (intro) localStorage.setItem("tactilia-intro-vista-gradient_descent", "1");
      if (quiz) localStorage.setItem("tactilia-quiz-pre-gradient_descent", "saltado");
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

const estado = (pag) => pag.evaluate(() => window.__descenso?.());
const evento = (r, nombre) => r.eventos.filter((e) => new RegExp(`\\] (\\(descartado: sin consentimiento\\) )?${nombre}\\b`).test(e));
const esperarFase = (pag, fases, ms = 20_000) =>
  pag.waitForFunction((f) => f.includes(window.__descenso?.().fase), fases, { timeout: ms, polling: 50 });

/** Punto de la escena (px de la página) para unos parámetros (a, b): mismos márgenes que mapa.ts */
async function enMapa(pag, a, b) {
  return pag.evaluate(
    ([a, b]) => {
      const el = document.querySelector(".descenso__escena");
      const r0 = el.getBoundingClientRect();
      if (r0.top < 0 || r0.bottom > innerHeight) el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      const M = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 };
      const aw = r.width - M.izquierda - M.derecha;
      const ah = r.height - M.arriba - M.abajo;
      return { x: r.left + M.izquierda + ((a + 4) / 8) * aw, y: r.top + M.arriba + ((3 - b) / 6) * ah };
    },
    [a, b],
  );
}

async function arrastrar(pag, desde, hasta) {
  const p = await enMapa(pag, ...desde);
  const q = await enMapa(pag, ...hasta);
  await pag.mouse.move(p.x, p.y);
  await pag.mouse.down();
  await pag.mouse.move(q.x, q.y, { steps: 6 });
  await pag.mouse.up();
  await pag.waitForTimeout(60);
}

/** La tasa con el control deslizante (0–1000 en escala logarítmica de 0,01 a 2) */
async function fijarTasa(pag, tasa) {
  const v = Math.round((Math.log(tasa / 0.01) / Math.log(2 / 0.01)) * 1000);
  await pag.locator("#control-tasa").fill(String(v));
  await pag.waitForTimeout(50);
}

// ---------------------------------------------------------------------------
console.log("\nA. Portada");
{
  const { ctx, pag, registro } = await abrir({ ruta: "/" });
  const tarjeta = pag.getByRole("link", { name: /Bajar la montaña/ });
  comprobar((await tarjeta.count()) === 1, "la tarjeta «Bajar la montaña» es un enlace");
  comprobar(/descenso de gradiente/.test(await tarjeta.innerText()), "con su concepto: descenso de gradiente");
  await pag.waitForTimeout(800);
  comprobar(registro.descargas.length === 0, "la portada no pide nada del detector de manos");
  await tarjeta.click();
  await pag.waitForURL("**/modulo/descenso");
  comprobar(true, "la tarjeta lleva a /modulo/descenso");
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
  comprobar(/dirección en que el error baja más rápido/.test(await pag.locator(".quiz").innerText()), "con las preguntas del descenso");
  comprobar(!/Solo ve el terreno/.test(await pag.locator(".quiz").innerText()), "sin explicaciones en el previo");
  await pag.getByRole("button", { name: "Saltar" }).click();
  comprobar(await pag.getByText(/video y los puntos de tu mano se procesan aquí/).isVisible(), "pantalla previa con el aviso de privacidad");
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".descenso__escena").waitFor();
  comprobar(await pag.getByText("Sin cámara: juegas con el dedo.").isVisible(), "modo dedo, sin cámara");
  await pag.waitForTimeout(300);
  let s = await estado(pag);
  comprobar(s.mapa.pintados === 1 && s.mapa.copias === 1, `el mapa se pinta una vez (${s.mapa.pintados}, ${s.mapa.ultimoMs} ms) y se copia una vez`);
  comprobar(s.nivel === 1 && s.fase === "explorando" && Math.abs(s.bolita.a + 2.8) < 1e-9, "empieza en el nivel 1, explorando, en el inicio");
  const lectura0 = await pag.locator(".descenso__lectura").innerText();
  comprobar(/Error L\(a, b\)/.test(lectura0) && /Pasos/.test(lectura0) && /Tasa/.test(lectura0) && /0,20/.test(lectura0), "se ven el error, los pasos y la tasa (0,20)");

  // Explorar: arrastrar la bolita
  await arrastrar(pag, [-2.8, -2.2], [-1, 1.5]);
  s = await estado(pag);
  comprobar(Math.abs(s.bolita.a + 1) < 0.06 && Math.abs(s.bolita.b - 1.5) < 0.06, `la bolita va donde se arrastra (${s.bolita.a.toFixed(2)}, ${s.bolita.b.toFixed(2)})`);
  await pag.waitForTimeout(200);
  comprobar(/Lo más bajo a ojo/.test(await pag.locator(".descenso__lectura").innerText()), "muestra lo más bajo encontrado a ojo");
  const e1 = s.error;
  await arrastrar(pag, [-1, 1.5], [0.5, 0.3]);
  s = await estado(pag);
  comprobar(s.error < e1, `cerca del fondo el error baja (${e1.toFixed(2)} → ${s.error.toFixed(2)})`);
  await arrastrar(pag, [0.5, 0.3], [-3, 1]);

  // Soltar: baja sola hasta el fondo
  await pag.getByRole("button", { name: "Soltar" }).click();
  await pag.waitForTimeout(400);
  s = await estado(pag);
  comprobar(s.fase === "corriendo" && s.pasos >= 1, `al soltarla baja sola (${s.pasos} pasos en 0,4 s)`);
  // Pausa y seguir
  await pag.getByRole("button", { name: "Pausa" }).click();
  const enPausa = (await estado(pag)).pasos;
  await pag.waitForTimeout(500);
  s = await estado(pag);
  comprobar(s.fase === "pausado" && s.pasos === enPausa, `«Pausa» la detiene (${s.pasos} pasos)`);
  await pag.getByRole("button", { name: "Seguir" }).click();
  await esperarFase(pag, ["terminado"]);
  s = await estado(pag);
  comprobar(s.final === "fondo" && s.error < 0.01 && s.pasos > 10, `llega al fondo (${s.pasos} pasos, error ${s.error.toFixed(4)})`);
  comprobar(/Llegó al fondo/.test(await pag.locator(".descenso__aviso").innerText()), "lo dice en palabras");
  comprobar(s.meta.fondo, "meta 1 cumplida");
  comprobar(s.mapa.pintados === 1 && s.mapa.copias === 1 && s.capa.dibujos > 30, `en marcha solo se redibuja la capa (${s.capa.dibujos} veces, ${s.capa.msMedio} ms); el mapa no (${s.mapa.pintados})`);
  // Reiniciar: vuelve a donde se soltó
  await pag.getByRole("button", { name: "Reiniciar" }).click();
  s = await estado(pag);
  comprobar(Math.abs(s.bolita.a + 3) < 0.06 && Math.abs(s.bolita.b - 1) < 0.06 && s.pasos === 0 && s.fase === "explorando", "«Reiniciar» la devuelve a donde se soltó");

  // Tasa demasiado alta: rebota y se sale
  await fijarTasa(pag, 1.3);
  s = await estado(pag);
  comprobar(Math.abs(s.tasa - 1.3) < 0.06, `el control cambia la tasa (${s.tasa})`);
  comprobar(/1,3/.test(await pag.locator(".descenso__lectura").innerText()), "la tasa se ve en la lectura");
  await pag.getByRole("button", { name: "Soltar" }).click();
  await esperarFase(pag, ["terminado"]);
  s = await estado(pag);
  comprobar(s.final === "fuera" && s.meta.fuera, `con tasa ${s.tasa} se sale del mapa en ${s.pasos} pasos`);
  comprobar(/Se salió del mapa.*demasiado alta/.test(await pag.locator(".descenso__aviso").innerText()), "avisa en palabras sencillas: «demasiado alta»");
  // Desde el inicio del nivel, con tasa 1: se la ve rebotar unos pasos antes de salirse
  await fijarTasa(pag, 1);
  await pag.getByText("2 · Varios valles").click();
  await pag.getByText("1 · Valle simple").click();
  await pag.getByRole("button", { name: "Soltar" }).click();
  const rebota = await pag.locator(".descenso__aviso", { hasText: /Rebota de un lado a otro/ }).waitFor({ timeout: 10_000 }).then(() => true, () => false);
  comprobar(rebota, "con tasa 1, antes de salirse avisa que rebota");
  await esperarFase(pag, ["terminado"]);
  s = await estado(pag);
  comprobar(s.final === "fuera" && s.pasos >= 8, `y después se sale (${s.pasos} pasos)`);
  await arrastrar(pag, [0, 0], [-3, 1]);
  await fijarTasa(pag, 1.3);
  await pag.getByRole("button", { name: "Soltar" }).click();
  await esperarFase(pag, ["terminado"]);
  // Volver a soltar tras salirse: sale otra vez desde donde se soltó
  await fijarTasa(pag, 0.2);
  await pag.getByRole("button", { name: "Soltar" }).click();
  s = await estado(pag);
  comprobar(s.fase === "corriendo" && Math.hypot(s.origen.a + 3, s.origen.b - 1) < 0.06, "tras salirse, «Soltar» vuelve a empezar desde donde se soltó");
  await pag.getByRole("button", { name: "Pausa" }).click();

  // Tasa muy baja: avanza apenas
  await fijarTasa(pag, 0.01);
  await pag.getByRole("button", { name: "Reiniciar" }).click();
  await pag.getByRole("button", { name: "Soltar" }).click();
  const lenta = await pag.locator(".descenso__aviso", { hasText: /muy poquito.*muy baja/ }).waitFor({ timeout: 5000 }).then(() => true, () => false);
  comprobar(lenta, "con tasa 0,01 avisa que avanza apenas");
  await pag.getByRole("button", { name: "Pausa" }).click();

  // Nivel 2: varios valles
  await fijarTasa(pag, 0.2);
  await pag.getByText("2 · Varios valles").click();
  await pag.waitForTimeout(200);
  s = await estado(pag);
  comprobar(s.nivel === 2 && s.fase === "explorando" && s.pasos === 0, "«Varios valles» cambia de nivel y vuelve a explorar");
  comprobar(s.mapa.pintados === 2, `el mapa del nivel 2 se pinta una sola vez, aunque se cambie de nivel varias veces (${s.mapa.ultimoMs} ms)`);
  await pag.getByRole("button", { name: "Soltar" }).click();
  await esperarFase(pag, ["terminado"]);
  s = await estado(pag);
  comprobar(s.final === "fondo" && s.local, `desde el inicio se queda en un mínimo local (error ${s.error.toFixed(2)})`);
  comprobar(/mínimo local/.test(await pag.locator(".descenso__aviso").innerText()), "lo explica: «mínimo local»");
  comprobar(s.meta.valles, "meta 3 cumplida");
  await pag.waitForTimeout(300);
  comprobar((await pag.getByText("Ahora, las mismas 3 preguntas").count()) === 1, "las tres metas completan el módulo: aparece el quiz final");
  comprobar(
    await pag.evaluate(() => {
      const r = document.querySelector(".cierre .descubriste");
      const q = document.querySelector(".cierre .quiz");
      return Boolean(r && q && r.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING && r.querySelectorAll("li").length === 3);
    }),
    "«Lo que descubriste» va justo antes del quiz final, con 3 puntos",
  );
  comprobar((await pag.locator(".descenso__hecho").count()) === 3, "las tres metas con ✓");
  // Desde el otro lado, al valle más hondo
  await arrastrar(pag, [s.bolita.a, s.bolita.b], [3.2, 1.5]);
  await pag.getByRole("button", { name: "Soltar" }).click();
  await esperarFase(pag, ["terminado"]);
  s = await estado(pag);
  comprobar(s.final === "fondo" && !s.local && s.error < 0.11, `desde la derecha llega al más hondo (error ${s.error.toFixed(3)})`);
  comprobar(/valle más hondo/.test(await pag.locator(".descenso__aviso").innerText()), "«¡Llegó al valle más hondo…!»");
  await pag.getByText("1 · Valle simple").click();
  await pag.waitForTimeout(100);
  comprobar((await estado(pag)).mapa.pintados === 2, "volver al nivel 1 no repinta: sale de la caché");
  // Quiz final: las correctas, y luego las explicaciones y la opinión
  const quizFinal = pag.locator(".quiz").last();
  for (const t of ["Mueve los parámetros", "Da pasos demasiado grandes", "Puede quedarse atascada"]) await quizFinal.getByText(t).click();
  await quizFinal.getByRole("button", { name: "Ver mi resultado" }).click();
  await pag.waitForTimeout(300);
  const resultado = await pag.locator(".cierre").innerText();
  comprobar(/3\/3/.test(resultado) && /Solo ve el terreno/.test(resultado), "resultado 3/3 con las explicaciones");
  comprobar(await pag.getByText("¿Qué tal estuvo?").isVisible(), "pide la opinión (gradient_descent ya está en las reglas)");
  comprobar(/gradiente/.test(await pag.locator(".descenso__explicacion").innerText()) && /tasa de aprendizaje/.test(await pag.locator(".descenso__explicacion").innerText()), "texto «¿Qué es el gradiente?»");

  await pag.waitForTimeout(1700); // las métricas de la tasa esperan 1,5 s
  for (const n of ["module_started", "ball_released", "learning_rate_changed", "diverged", "level_changed", "module_completed"])
    comprobar(evento(registro, n).length >= 1, `evento ${n}: ${evento(registro, n)[0]?.replace(/^\[track\] /, "") ?? "no"}`);
  comprobar(evento(registro, "module_started").some((e) => e.includes('"gradient_descent"')), "module_started con gradient_descent");
  comprobar(evento(registro, "module_completed").some((e) => /"gradient_descent".*"seconds":\d+/.test(e)), "module_completed con gradient_descent y segundos");
  comprobar(evento(registro, "ball_released").some((e) => /"source":"button"/.test(e) && /"learning_rate":0\.2/.test(e)), "ball_released dice con qué y con qué tasa");
  comprobar(evento(registro, "learning_rate_changed").every((e) => /"source":"slider"/.test(e)), "learning_rate_changed dice con qué (control)");
  comprobar(evento(registro, "learning_rate_changed").length <= 3, `learning_rate_changed con espera, no por cada movimiento (${evento(registro, "learning_rate_changed").length})`);
  comprobar(registro.descargas.length === 0, "con el dedo no se descarga nada del detector");
  comprobar(registro.errores.length === 0, `sin errores${registro.errores.length ? ": " + registro.errores.join(" | ") : ""}`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nC. Teclado y movimiento reducido");
{
  const { ctx, pag, registro } = await abrir({ consulta: "?motion=reduced" });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  const escena = pag.locator(".descenso__escena");
  await escena.focus();
  const a0 = (await estado(pag)).bolita;
  await pag.keyboard.press("ArrowRight");
  await pag.keyboard.press("ArrowRight");
  await pag.keyboard.press("Shift+ArrowUp");
  let s = await estado(pag);
  comprobar(Math.abs(s.bolita.a - a0.a - 0.2) < 1e-9 && Math.abs(s.bolita.b - a0.b - 0.5) < 1e-9, "las flechas mueven la bolita (Shift: paso grande)");
  await pag.keyboard.press("Enter");
  await pag.waitForTimeout(2000);
  s = await estado(pag);
  comprobar(s.fase === "corriendo" && s.pasos >= 6 && s.pasos <= 10, `Enter la suelta; con movimiento reducido va a 4 pasos/s (${s.pasos} en 2 s)`);
  await pag.keyboard.press("Enter");
  comprobar((await estado(pag)).fase === "pausado", "Enter otra vez: pausa");
  comprobar(evento(registro, "ball_released").some((e) => /"source":"keyboard"/.test(e)), "ball_released(source: keyboard)");
  // Tasa con el teclado: − y +
  await pag.getByRole("button", { name: "Subir la tasa" }).click();
  comprobar((await estado(pag)).tasa > 0.2, `«+» sube la tasa (${(await estado(pag)).tasa})`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nD. Con la cámara (video falso de una mano)");
{
  const { ctx, pag, registro } = await abrir({ consulta: "?delegado=cpu" });
  await pag.getByRole("button", { name: "Activar cámara" }).click();
  await pag.waitForFunction(() => window.__manos?.activo, null, { timeout: 120_000 });
  const m0 = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(true, `detector listo: ${m0.modo}, delegado ${m0.delegado}, calentamiento ${m0.calentamientoMs} ms`);
  const archivos = [...new Set(registro.descargas.map((u) => new URL(u).pathname))];
  comprobar(registro.descargas.every((u) => u.startsWith(BASE)), `todo sale de nuestro dominio: ${archivos.join(", ")}`);
  comprobar(archivos.some((u) => u.endsWith(".task")) && archivos.some((u) => u.endsWith(".wasm")), "se descargan el modelo y el wasm");
  await pag.waitForFunction(() => window.__manos?.detectadas >= 1, null, { timeout: 30_000 }).catch(() => {});
  const m1 = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(m1.detectadas >= 1, `ve la mano del video (${m1.detectadas}); ${m1.inferenciasPorSegundo} inferencias/s, ${m1.msInferencia} ms`);
  comprobar(/Veo tu mano/.test(await pag.locator(".manos-estado").innerText()), "lo dice: «Veo tu mano…»");
  comprobar(await pag.locator(".descenso__mini").isVisible(), "se ve la cámara en chico");
  comprobar((await pag.getByRole("button", { name: "Tasa con dos manos" }).getAttribute("aria-pressed")) === "false", "pantalla táctil y estrecha: la tasa con dos manos empieza apagada");
  comprobar(/Muévela con el control/.test(await pag.locator(".descenso__tasa").innerText()), "y se usa el control deslizante");
  comprobar(evento(registro, "camera_permission").some((e) => e.includes('"granted"')), "evento camera_permission(granted)");
  // En marcha con la cámara: el mapa no se repinta
  await pag.getByRole("button", { name: "Soltar" }).click();
  await pag.waitForTimeout(1500);
  const s = await estado(pag);
  comprobar(s.mapa.pintados === 1, `con la cámara y la bolita en marcha, el mapa sigue pintado una vez (${s.mapa.pintados}); capa ${s.capa.msMedio} ms`);
  await pag.getByRole("button", { name: "Ver la cámara" }).click();
  comprobar((await pag.locator(".descenso__mini").count()) === 0, "«Ver la cámara» la oculta");
  await pag.getByRole("button", { name: "Tasa con dos manos" }).click();
  await pag.waitForTimeout(1500);
  comprobar(/sepáralas para subirla/.test(await pag.locator(".descenso__tasa").innerText()), "el botón la enciende: explica la tasa con dos manos");
  comprobar(!(await pag.evaluate(() => window.__manos.ultimoError)), "dos manos: sin errores");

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
  const oculto = await pag.evaluate(() => ({ activo: window.__manos.activo, video: [...document.querySelectorAll("video")].some((v) => v.srcObject) }));
  comprobar(!oculto.activo && !oculto.video, `al ocultar la pestaña: cámara apagada (${!oculto.video}) y detector liberado (${!oculto.activo})`);
  await ocultar(false);
  await pag.waitForFunction(() => window.__manos?.activo && window.__manos.detectadas >= 1, null, { timeout: 60_000 }).catch(() => {});
  const vuelta = await pag.evaluate(() => ({ ...window.__manos }));
  comprobar(vuelta.activo && vuelta.detectadas >= 1, "al volver: se rehace y sigue viendo la mano");
  comprobar(grandes() === antes, "al volver no se descargan otra vez el modelo ni el wasm");

  await pag.getByRole("link", { name: "Volver al inicio" }).click();
  await pag.waitForURL(BASE + "/");
  await pag.waitForTimeout(500);
  const fuera = await pag.evaluate(() => ({ manos: Boolean(window.__manos), descenso: Boolean(window.__descenso), video: [...document.querySelectorAll("video")].some((v) => v.srcObject) }));
  comprobar(!fuera.manos && !fuera.descenso && !fuera.video, "al salir del módulo: cámara, detector y escena fuera");
  comprobar(registro.errores.filter((e) => !/XNNPACK/.test(e)).length === 0, `sin errores${registro.errores.length ? ": " + registro.errores.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}

{
  // Escritorio (ratón, ≥ 900 px): la tasa con dos manos empieza encendida, y el botón la apaga
  const { ctx, pag } = await abrir({ w: 1440, h: 900, consulta: "?delegado=cpu", tactil: false });
  await pag.getByRole("button", { name: "Activar cámara" }).click();
  const boton = pag.getByRole("button", { name: "Tasa con dos manos" });
  await boton.waitFor({ timeout: 60_000 });
  comprobar((await boton.getAttribute("aria-pressed")) === "true", "escritorio: la tasa con dos manos empieza encendida");
  await boton.click();
  comprobar((await boton.getAttribute("aria-pressed")) === "false" && /Muévela con el control/.test(await pag.locator(".descenso__tasa").innerText()), "escritorio: el botón la apaga");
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
  await pag.locator(".descenso__escena").waitFor();
  await pag.getByRole("button", { name: "Soltar" }).click();
  await pag.waitForTimeout(600);
  await pag.evaluate(() => scrollTo(0, 0));
  const r = await pag.evaluate(() => {
    const doc = document.documentElement;
    const desborde = doc.scrollWidth > doc.clientWidth + 1;
    const pequenos = [...document.querySelectorAll(".descenso button, .descenso a, .descenso input[type=range], .descenso .segmentado label, .descenso__escena")]
      .filter((el) => el.offsetParent !== null)
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter(({ el, r }) => (r.width < 44 || r.height < 44) && !el.classList.contains("ayuda-video__circulo"))
      .map(({ el, r }) => `${el.tagName.toLowerCase()}.${[...el.classList].join(".")} «${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 20)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
    const esc = document.querySelector(".descenso__escena").getBoundingClientRect();
    const lec = document.querySelector(".descenso__lectura").getBoundingClientRect();
    const acc = document.querySelector(".descenso__acciones").getBoundingClientRect();
    return { desborde, pequenos, escenaVisible: esc.top >= 0 && esc.bottom <= innerHeight, errorVisible: lec.top >= 0 && lec.bottom <= innerHeight && acc.bottom <= innerHeight, alto: Math.round(esc.height), aspecto: esc.width / esc.height };
  });
  comprobar(!r.desborde, `${w}×${h}: sin desborde horizontal`);
  comprobar(r.pequenos.length === 0, `${w}×${h}: objetivos ≥ 44 px${r.pequenos.length ? ": " + r.pequenos.join(", ") : ""}`);
  comprobar(r.escenaVisible && r.errorVisible, `${w}×${h}: el mapa (${r.alto} px de alto), «Soltar» y el error se ven sin desplazar`);
  comprobar(Math.abs(r.aspecto - 4 / 3) < 0.05, `${w}×${h}: el mapa tiene la proporción 4:3 del dominio (${r.aspecto.toFixed(3)})`);
  await ctx.close();
}

// ---------------------------------------------------------------------------
console.log("\nF. Pantalla ancha y pantalla completa (con el dedo)");
for (const [w, h] of [
  [1440, 900],
  [1280, 720],
]) {
  const { ctx, pag, registro } = await abrir({ w, h });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".descenso__escena").waitFor();
  await pag.waitForTimeout(300);
  const r = await pag.evaluate(() => {
    const esc = document.querySelector(".descenso__escena").getBoundingClientRect();
    const lat = document.querySelector(".descenso__columna-panel").getBoundingClientRect();
    const lec = document.querySelector(".descenso__lectura").getBoundingClientRect();
    return { pct: esc.width / innerWidth, ancho: Math.round(esc.width), alto: Math.round(esc.height), dentro: esc.top >= 0 && esc.bottom <= innerHeight, lateral: lat.left >= esc.right, errorVisible: lec.bottom <= innerHeight };
  });
  comprobar(r.pct >= 0.5 && r.dentro, `${w}×${h}: mapa de ${r.ancho}×${r.alto} px (${Math.round(r.pct * 100)} % del ancho), entero a la vista`);
  comprobar(r.lateral && r.errorVisible, `${w}×${h}: controles en la columna lateral, el error a la vista`);
  if (w === 1440) {
    await pag.mouse.wheel(0, 700);
    await pag.waitForTimeout(300);
    const t1 = await pag.evaluate(() => [scrollY, document.querySelector(".descenso__escena").getBoundingClientRect().top]);
    await pag.mouse.wheel(0, 400);
    await pag.waitForTimeout(300);
    const t2 = await pag.evaluate(() => [scrollY, document.querySelector(".descenso__escena").getBoundingClientRect().top]);
    comprobar(t2[0] > t1[0] && Math.abs(t2[1] - t1[1]) < 1, `sticky: la página baja ${Math.round(t2[0] - t1[0])} px y el mapa no se mueve`);
    await pag.evaluate(() => scrollTo(0, 0));
    const antes = (await estado(pag)).mapa.pintados;
    await pag.getByRole("button", { name: "Pantalla completa" }).click();
    await pag.waitForTimeout(600);
    const f = await pag.evaluate(() => {
      const visor = document.querySelector(".descenso__visor");
      const esc = document.querySelector(".descenso__escena").getBoundingClientRect();
      return {
        nativa: document.fullscreenElement === visor,
        simulada: visor.classList.contains("descenso__visor--simulada"),
        llena: Math.max(esc.width / innerWidth, esc.height / innerHeight) > 0.98,
        flotante: document.querySelector(".descenso__flotante")?.textContent ?? "",
      };
    });
    comprobar((f.nativa || f.simulada) && f.llena, `pantalla completa (${f.nativa ? "nativa" : "simulada"}): el mapa llena la pantalla`);
    comprobar(/Error .* pasos .* tasa/.test(f.flotante), `en pantalla completa se ven error, pasos y tasa: «${f.flotante}»`);
    const s = await estado(pag);
    comprobar(s.mapa.pintados === antes + 1, `al cambiar de tamaño el mapa se pinta una vez más (${s.mapa.ultimoMs} ms), no en cada fotograma`);
    await pag.getByRole("button", { name: "Salir de pantalla completa" }).click();
    await pag.waitForTimeout(400);
    comprobar(await pag.evaluate(() => !document.fullscreenElement && !document.querySelector(".descenso__visor--completa")), "«Salir» vuelve a la vista normal");
  }
  comprobar(registro.errores.length === 0, `${w}×${h}: sin errores en la consola`);
  await ctx.close();
}
{
  const { ctx, pag } = await abrir({ w: 414, h: 896 });
  await pag.getByRole("button", { name: "Jugar con el dedo" }).click();
  await pag.locator(".descenso__escena").waitFor();
  comprobar(!(await pag.locator(".descenso__completa").isVisible()), "414 px: sin botón de pantalla completa (como en Recta)");
  await ctx.close();
}

await nav.close();
console.log(fallos.length ? `\n${fallos.length} fallos:\n- ${fallos.join("\n- ")}` : "\nTodo bien.");
process.exit(fallos.length ? 1 : 0);
