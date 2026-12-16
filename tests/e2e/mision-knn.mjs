// Misión guiada de «¿Qué ve la cámara?» (k-NN), de punta a punta:
//   1. flujo guiado completo (intro → quiz → 4 pasos detectados por el estado
//      real → felicitación → modo libre; recordada; «Ver la guía otra vez»);
//   2. «Saltar guía» y «Explorar por mi cuenta» / «Seguir la guía»;
//   3. pistas por inactividad (2 como mucho, sin repetir);
//   4. movimiento reducido (demostración fija con flechas, sin destello);
//   5. 5 anchos (no tapa el video, objetivos de 44 px, sin desborde);
//   6. sin cámara (lo dice, sin pistas, se salta con el teclado);
//   7. sin localStorage;
//   8. capa de sentido: propósito, analogía, «qué acaba de pasar», «predice
//      antes de ver» (sin responder, con otra respuesta) y «Lo que descubriste».
// Usa el build de pruebas (los eventos van a la consola) y la cámara falsa
// de Chromium. Google queda bloqueado: nada sale a la red.
//
//   npm run build:pruebas && npm run test:mision-knn
//   CAPTURAS=/ruta npm run test:mision-knn     (dónde guardar las capturas)
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const PUERTO = 4198;
const BASE = `http://localhost:${PUERTO}`;
const RUTA = `${BASE}/modulo/camara`;
const CAPTURAS = process.env.CAPTURAS || "/tmp";
const ANCHOS = [
  [360, 740],
  [414, 896],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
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
process.on("exit", () => servidor.kill()); // también si la prueba se cae
await new Promise((ok, mal) => {
  servidor.stdout.on("data", (d) => String(d).includes(String(PUERTO)) && ok());
  servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build:pruebas?)")));
});

const ARGS_CAMARA = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ARGS_CAMARA });

/**
 * Abre el módulo. Por defecto la intro y el quiz previo ya se vieron (tienen
 * sus pruebas) y la guía no: es la primera visita para la guía.
 */
async function abrir({ w = 414, h = 896, intro = false, almacen = true, reducido = false, navegador = nav, camara = true, aceptar = true } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: w, height: h },
    permissions: camara ? ["camera"] : [],
    serviceWorkers: "block",
    reducedMotion: reducido ? "reduce" : "no-preference",
  });
  await ctx.addInitScript(
    ({ intro, almacen, aceptar }) => {
      if (!almacen) {
        Object.defineProperty(window, "localStorage", { get() { throw new DOMException("bloqueado", "SecurityError"); } });
        return;
      }
      if (sessionStorage.getItem("prueba-iniciada")) return; // al recargar, se conserva lo guardado
      sessionStorage.setItem("prueba-iniciada", "1");
      if (aceptar) localStorage.setItem("tactilia-metricas", "aceptadas");
      if (!intro) {
        localStorage.setItem("tactilia-intro-vista-knn", "1");
        localStorage.setItem("tactilia-quiz-pre-knn", "saltado");
      }
    },
    { intro, almacen, aceptar },
  );
  await ctx.route(/googleapis|google-analytics|googletagmanager|firebaseinstallations|gstatic/, (r) => r.abort());
  const pag = await ctx.newPage();
  const eventos = [];
  const errores = [];
  pag.on("console", (m) => {
    if (m.text().startsWith("[track]")) eventos.push(m.text());
    if (m.type() === "error" && !/Failed to load resource|Failed to fetch|ERR_FAILED|firebase|googleapis|installations/i.test(m.text())) errores.push(m.text());
  });
  // Firebase no llega a Google (bloqueado aquí): ese «Failed to fetch» es de la prueba
  pag.on("pageerror", (e) => !/Failed to fetch/.test(String(e)) && errores.push(String(e)));
  await pag.goto(RUTA);
  return { ctx, pag, eventos, errores };
}

/** Eventos de un nombre, con sus datos */
const eventosDe = (eventos, nombre) =>
  eventos.filter((e) => e.includes(` ${nombre} `)).map((e) => ({ descartado: e.includes("descartado"), datos: JSON.parse(e.slice(e.indexOf("{"))) }));

const barra = (pag) => pag.locator("aside.mision");
const textoPaso = (pag) => pag.locator(".mision__paso");
const esperarPaso = (pag, n, timeout = 120_000) => textoPaso(pag).filter({ hasText: `Paso ${n} de 4` }).waitFor({ timeout });

/** Lo enfocado no está dentro de la guía (la guía no roba el foco) */
const focoFuera = (pag) => pag.evaluate(() => !document.activeElement?.closest(".mision, .mision-chip"));

/** Mantiene pulsado «Enseñar» de la clase i hasta tener `n` ejemplos. hover() falla si la barra lo tapa. */
async function ensenar(pag, i, n) {
  const boton = pag.locator(".clase__ensenar").nth(i);
  await boton.scrollIntoViewIfNeeded();
  await boton.hover({ timeout: 5000 });
  await pag.mouse.down();
  await pag.waitForFunction(
    ({ i, n }) => parseInt(document.querySelectorAll(".clase__contador")[i]?.textContent ?? "0") >= n,
    { i, n },
    { timeout: 120_000 },
  );
  await pag.mouse.up();
}

// ---------- 1. Flujo guiado completo ----------
async function flujoCompleto() {
  console.log("\n1. Flujo guiado completo (414 × 896, primera visita: intro y quiz incluidos)");
  const { ctx, pag, eventos, errores } = await abrir({ intro: true });
  await pag.locator("#boton-entendido").waitFor();
  comprobar((await barra(pag).count()) === 0, "con la intro abierta no hay guía");
  const proposito = (await pag.locator(".intro__proposito").textContent()) ?? "";
  comprobar(/reconocer cosas, como una app que reconoce caras/.test(proposito), `intro: propósito con un ejemplo real («${proposito}»)`);
  comprobar(/dime con quién andas.*\(vecinos más cercanos, k-NN\)/.test((await pag.locator(".intro__analogia").textContent()) ?? ""), "intro: analogía con el nombre técnico al final");
  await pag.locator("#boton-entendido").click();
  await pag.getByRole("button", { name: "Saltar", exact: true }).waitFor();
  comprobar((await barra(pag).count()) === 0, "con el quiz previo no hay guía");
  await pag.getByRole("button", { name: "Saltar", exact: true }).click();

  await esperarPaso(pag, 1, 10_000);
  comprobar(true, "tras la intro y el quiz aparece «Paso 1 de 4»");
  await pag.locator('[data-mision="activar-camara"][data-mision-resalte]').waitFor({ timeout: 120_000 });
  comprobar(true, "«Activar cámara» resaltado");
  comprobar(/Toca «Activar cámara»/.test(await pag.locator(".mision__texto").textContent()), "instrucción del paso 1");
  comprobar((await pag.locator(".mision__idea").textContent()) === proposito, "paso 1: la idea es el propósito");
  comprobar((await pag.locator(".mision__demo canvas").count()) === 1, "con su demostración (tocar)");
  await pag.waitForTimeout(400);
  comprobar(/Paso 1 de 4: Toca «Activar cámara»/.test(await pag.locator("[data-mision-anuncio]").textContent()), "anunciado en la región viva educada");

  await pag.locator('[data-mision="activar-camara"]').click();
  await esperarPaso(pag, 2);
  comprobar((await pag.locator(".mision__marcas li[data-hecho]").count()) === 1, "cámara encendida: paso 2 y ✓ en el 1");
  await pag.locator('[data-mision="ensenar-0"][data-mision-resalte]').waitFor({ timeout: 5000 });
  comprobar(true, "resaltado el botón de enseñar de A");
  comprobar(await focoFuera(pag), "el foco no se fue a la guía");
  const logro1 = await pag.locator(".mision__logro").textContent().catch(() => "");
  comprobar(/Encendiste la cámara, así que ya puedo ver/.test(logro1), `«qué acaba de pasar» tras el paso 1: «${logro1.trim()}»`);
  comprobar((await pag.locator(".mision__idea").count()) === 0, "…en el lugar de la idea");
  comprobar(/Encendiste la cámara/.test(await pag.locator("[data-mision-sentido]").textContent()), "…y anunciado en la región viva del sentido");

  await ensenar(pag, 0, 5);
  await esperarPaso(pag, 3, 10_000);
  comprobar(true, "5 ejemplos en A: avanza solo al paso 3");
  // Predice antes de ver: la cámara aún no adivina (falta B)
  const pregunta = pag.locator(".mision__prediccion");
  await pregunta.waitFor({ timeout: 5000 });
  comprobar(/algo nuevo, como una taza, ¿qué diré\?/.test(await pregunta.textContent()), "paso 3: pregunta «predice antes de ver»");
  comprobar(/Me diste fotos del grupo A: así aprendo, viendo ejemplos/.test(await pregunta.textContent()), "…con «qué acaba de pasar» del paso 2 encima");
  comprobar((await pag.locator(".veredicto").count()) === 0 || !(await pag.locator(".veredicto").isVisible()), "…antes de que se vea ninguna respuesta");
  const opciones = await pregunta.getByRole("button").evaluateAll((bs) => bs.map((b) => ({ t: b.textContent.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
  comprobar(opciones.length === 3 && opciones.every((o) => o.w >= 44 && o.h >= 44), `3 botones de 44 px o más (${opciones.map((o) => `${o.t} ${Math.round(o.w)}×${Math.round(o.h)}`).join(", ")})`);
  comprobar(/Predice: Si me muestras algo nuevo/.test(await pag.locator("[data-mision-sentido]").textContent()), "la pregunta se anuncia");
  // Con el teclado: Tab hasta «A» o «B» y Enter
  await pregunta.getByRole("button", { name: "«A» o «B»" }).focus();
  await pag.keyboard.press("Enter");
  const tarjeta = pag.locator(".mision__resultado");
  await tarjeta.waitFor({ timeout: 3000 });
  comprobar(await pag.evaluate(() => document.activeElement?.classList.contains("mision__resultado")), "al responder, el foco pasa a la tarjeta (el botón desaparece)");
  comprobar(/Tu respuesta\s*«A» o «B»\./.test(await tarjeta.textContent()) && /Enseña el grupo B/.test(await tarjeta.textContent()), "tarjeta: tu respuesta y qué hacer para ver el resultado");
  comprobar(!/Bien pensado/.test(await tarjeta.textContent()), "sin «¡Bien pensado!» antes de ver el resultado");
  const pred = eventosDe(eventos, "prediction_answered");
  comprobar(pred.length === 1 && pred[0].datos.module === "knn" && pred[0].datos.step === 3 && pred[0].datos.correct === true && !pred[0].descartado, `prediction_answered(knn, step 3, correct true)`);

  await ensenar(pag, 1, 5);
  await esperarPaso(pag, 4, 10_000);
  comprobar((await pag.locator(".mision__marcas li[data-hecho]").count()) === 3, "5 ejemplos en B: paso 4 con 3 ✓");
  await tarjeta.filter({ hasText: "Ahora digo «" }).waitFor({ timeout: 10_000 });
  const tt = await tarjeta.textContent();
  comprobar(/Ahora digo «Clase [AB]»/.test(tt) && /Solo conozco tus grupos/.test(tt), `resultado real y su explicación: «${tt.replace(/\s+/g, " ").trim()}»`);
  comprobar(/¡Bien pensado!/.test(tt), "eligió lo que pasa: «¡Bien pensado!»");
  comprobar(/Ahora digo «Clase [AB]»\. Solo conozco/.test(await pag.locator("[data-mision-sentido]").textContent()), "el resultado se anuncia (una vez)");
  await tarjeta.getByRole("button", { name: "Seguir" }).click();
  await tarjeta.waitFor({ state: "detached", timeout: 2000 });
  comprobar(await pag.evaluate(() => document.activeElement?.classList.contains("mision__texto")), "«Seguir»: la tarjeta se va y el foco pasa a la instrucción");
  await pag.locator(".mision__idea").waitFor({ timeout: 9000 });
  comprobar(/vecinos más cercanos, k-NN/.test(await pag.locator(".mision__idea").textContent()), "vuelve la idea del paso 4");
  await pag.locator('[data-mision="control-k"][data-mision-resalte]').waitFor({ timeout: 5000 });
  comprobar(true, "resaltado el control k");

  // Con el teclado: enfocar el deslizador y subir k
  await pag.locator("#control-k").focus();
  await pag.keyboard.press("ArrowRight");
  await pag.locator(".mision__texto", { hasText: "¡Lo lograste!" }).waitFor({ timeout: 5000 });
  comprobar(true, "k cambiado con el teclado: felicitación");
  comprobar(/Cambiaste k: votan más o menos fotos/.test(await pag.locator(".mision__logro").textContent()), "con «qué acaba de pasar» del paso 4");
  comprobar(await pag.evaluate(() => document.activeElement?.id === "control-k"), "el foco sigue en el control k");
  const sinResaltes = await pag.waitForFunction(() => !document.querySelector("[data-mision-resalte]"), null, { timeout: 2000 }).then(() => true, () => false);
  comprobar(sinResaltes, "sin resaltes al terminar");

  const iniciadas = eventosDe(eventos, "guide_started");
  const pasos = eventosDe(eventos, "guide_step_completed").map((e) => e.datos.step);
  const completada = eventosDe(eventos, "guide_completed");
  comprobar(iniciadas.length === 1 && iniciadas[0].datos.module === "knn" && !iniciadas[0].descartado, "guide_started(knn), una vez, con consentimiento");
  comprobar(JSON.stringify(pasos) === "[1,2,3,4]", `guide_step_completed con step 1, 2, 3 y 4 (${pasos.join(", ")})`);
  comprobar(completada.length === 1 && Number.isInteger(completada[0].datos.seconds), `guide_completed con seconds = ${completada[0]?.datos.seconds}`);
  comprobar(eventosDe(eventos, "guide_skipped").length === 0, "sin guide_skipped");

  // «Lo que descubriste», justo antes del quiz final (el módulo se completó con A y B)
  const resumen = pag.locator(".cierre .descubriste");
  await resumen.waitFor({ state: "attached", timeout: 5000 });
  const orden = await pag.evaluate(() => {
    const r = document.querySelector(".cierre .descubriste");
    const q = document.querySelector(".cierre .quiz");
    return Boolean(r && q && r.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  comprobar(orden, "«Lo que descubriste» va justo antes del quiz final");
  const rt = await resumen.textContent();
  comprobar((await resumen.locator("li").count()) === 3 && /Dónde se usa en la vida real/.test(rt) && /La idea en una frase/.test(rt), "3 puntos, vida real e idea central");
  await resumen.scrollIntoViewIfNeeded();
  await pag.waitForTimeout(500);
  await resumen.scrollIntoViewIfNeeded();
  await pag.waitForTimeout(300);
  const vistos = eventosDe(eventos, "recap_viewed");
  comprobar(vistos.length === 1 && vistos[0].datos.module === "knn", "recap_viewed(knn) al verse, una vez");
  const cerrarR = resumen.getByRole("button", { name: "Cerrar «Lo que descubriste»" });
  const bc = await cerrarR.boundingBox();
  comprobar(bc.height >= 44 && bc.width >= 44, `«Cerrar» de ${Math.round(bc.width)}×${Math.round(bc.height)}`);
  await cerrarR.click();
  await resumen.waitFor({ state: "detached", timeout: 2000 });
  await pag.waitForTimeout(300);
  const foco = await pag.evaluate(() => {
    const a = document.activeElement;
    return a?.closest(".quiz") ? "quiz" : `${a?.tagName}.${a?.className} «${(a?.textContent ?? "").trim().slice(0, 30)}»`;
  });
  comprobar(foco === "quiz", `al cerrarlo, el foco pasa al quiz final (${foco})`);

  await barra(pag).waitFor({ state: "detached", timeout: 12_000 });
  comprobar(true, "la felicitación se va sola: modo libre");

  // Segunda visita: libre, con «Ver la guía otra vez» en el «?»
  await pag.reload();
  await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 120_000 });
  await pag.waitForTimeout(1000);
  comprobar((await barra(pag).count()) === 0, "segunda visita: empieza en modo libre");
  await pag.locator("#boton-instrucciones").click();
  await pag.getByRole("button", { name: "Ver la guía otra vez" }).click();
  await esperarPaso(pag, 1, 5000);
  comprobar((await pag.locator(".intro").count()) === 0, "«Ver la guía otra vez» cierra la intro y empieza en el paso 1");
  comprobar(eventosDe(eventos, "guide_started").length === 2, "guide_started otra vez");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();
}

// ---------- 2. Saltar y explorar ----------
async function saltarYExplorar() {
  console.log("\n2. «Saltar guía» y «Explorar por mi cuenta» (360 × 740)");
  let { ctx, pag, eventos } = await abrir({ w: 360, h: 740 });
  await esperarPaso(pag, 1, 10_000);
  await pag.getByRole("button", { name: "Explorar por mi cuenta" }).click();
  await pag.getByRole("button", { name: "Seguir la guía" }).waitFor();
  comprobar((await barra(pag).count()) === 0, "«Explorar por mi cuenta» la esconde y deja «Seguir la guía»");
  const chip = await pag.getByRole("button", { name: "Seguir la guía" }).boundingBox();
  comprobar(chip.height >= 44 && chip.width >= 44, `«Seguir la guía» de ${Math.round(chip.width)}×${Math.round(chip.height)}`);
  comprobar((await pag.locator("[data-mision-resalte]").count()) === 0, "sin resalte mientras explora");
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 120_000 });
  await pag.waitForTimeout(3000);
  await pag.getByRole("button", { name: "Seguir la guía" }).click();
  await esperarPaso(pag, 2, 5000);
  comprobar(true, "explorando se siguió marcando: al volver está en el paso 2");
  const ex = eventosDe(eventos, "guide_skipped");
  comprobar(ex.length === 1 && ex[0].datos.exit_method === "explore" && ex[0].datos.step === 1, `guide_skipped(step 1, exit_method explore)`);

  await pag.getByRole("button", { name: "Saltar guía" }).click();
  await pag.waitForTimeout(300);
  comprobar((await barra(pag).count()) === 0 && (await pag.getByRole("button", { name: "Seguir la guía" }).count()) === 0, "«Saltar guía» la cierra del todo");
  const sk = eventosDe(eventos, "guide_skipped").at(-1);
  comprobar(sk?.datos.exit_method === "skip" && sk.datos.step === 2, `guide_skipped(step 2, exit_method skip)`);
  await pag.reload();
  await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 120_000 });
  await pag.waitForTimeout(1000);
  comprobar((await barra(pag).count()) === 0, "al volver, modo libre");
  await ctx.close();
}

// ---------- 3. Pistas por inactividad ----------
async function pistas() {
  console.log("\n3. Pistas por inactividad");
  const { ctx, pag, eventos } = await abrir();
  await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 120_000 });
  const t0 = Date.now();
  await pag.locator(".mision__pista").waitFor({ timeout: 12_000 });
  const s1 = (Date.now() - t0) / 1000;
  const p1 = await pag.locator(".mision__pista").textContent();
  comprobar(s1 >= 6 && s1 <= 10, `primera pista a los ${s1.toFixed(1)} s sin acción: «${p1.trim()}»`);
  await pag.locator(".mision__pista", { hasNotText: p1.replace(/^Pista\s*/, "") }).waitFor({ timeout: 12_000 });
  const p2 = await pag.locator(".mision__pista").textContent();
  comprobar(p2 !== p1, `segunda pista, distinta: «${p2.trim()}»`);
  await pag.waitForTimeout(10_000);
  const h = eventosDe(eventos, "guide_hint_shown");
  comprobar(h.length === 2 && h.every((e) => e.datos.step === 1), `sin tercera: ${h.length} guide_hint_shown(step 1)`);
  comprobar(/Pista:/.test(await pag.locator("[data-mision-anuncio]").textContent()), "la pista se anuncia");

  // Actuar reinicia la cuenta; un paso nuevo empieza sin pistas
  await pag.locator('[data-mision="activar-camara"]').click();
  await esperarPaso(pag, 2);
  comprobar((await pag.locator(".mision__pista").count()) === 0, "paso nuevo: sin pistas");
  await pag.mouse.move(5, 5);
  await pag.waitForTimeout(5000);
  await pag.mouse.down();
  await pag.mouse.up();
  await pag.waitForTimeout(5000);
  comprobar((await pag.locator(".mision__pista").count()) === 0, "un toque a los 5 s reinicia la cuenta: sin pista a los 10 s");
  await ctx.close();
}

// ---------- 4. Movimiento reducido ----------
async function reducido() {
  console.log("\n4. Movimiento reducido");
  for (const red of [false, true]) {
    const { ctx, pag } = await abrir({ reducido: red });
    await pag.locator('[data-mision="activar-camara"][data-mision-resalte]').waitFor({ timeout: 120_000 });
    await pag.waitForTimeout(500);
    const r = await pag.evaluate(() => {
      const d = document.querySelector(".mision__demo");
      const cv = d.querySelector("canvas");
      const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
      let pintados = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] > 0) pintados++;
      const resalte = getComputedStyle(document.querySelector("[data-mision-resalte]"));
      return {
        etiqueta: d.tagName,
        animando: d.dataset.animando,
        pintados,
        destello: resalte.animationName,
        contorno: resalte.outlineStyle,
        entrada: getComputedStyle(document.querySelector(".mision")).animationName,
      };
    });
    if (red) {
      comprobar(r.etiqueta === "DIV" && r.animando === "false" && r.pintados > 100, `reducido: demostración fija (dibujo con flechas, ${r.pintados} px pintados)`);
      comprobar(r.destello === "none" && r.contorno === "solid", "reducido: el resalte es un contorno fijo, sin destello");
      comprobar(r.entrada === "none", "reducido: la barra entra sin animación");
    } else {
      comprobar(r.etiqueta === "BUTTON" && r.animando === "true" && r.pintados > 100, "con movimiento: la demostración se anima (y es un botón para repetirla)");
      comprobar(r.destello === "mision-destello", "con movimiento: el resalte destella");
      await pag.waitForFunction(() => document.querySelector(".mision__demo")?.dataset.animando === "false", null, { timeout: 15_000 });
      comprobar(true, "la demostración se detiene sola tras 3 vueltas (12 s)");
      await pag.locator(".mision__demo").click();
      const repite = await pag
        .waitForFunction(() => document.querySelector(".mision__demo")?.dataset.animando === "true", null, { timeout: 2000 })
        .then(() => true, () => false);
      comprobar(repite, "tocarla la repite");
    }
    await ctx.close();
  }
}

// ---------- 5. Cinco anchos ----------
async function anchos() {
  console.log("\n5. Cinco anchos");
  for (const [w, h] of ANCHOS) {
    const { ctx, pag } = await abrir({ w, h });
    await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 120_000 });
    await pag.locator('[data-mision="activar-camara"]').click();
    await esperarPaso(pag, 2);
    await pag.waitForTimeout(1200); // desplazamiento suave hasta el control
    const m = await pag.evaluate(() => {
      const p = [];
      const b = document.querySelector("aside.mision").getBoundingClientRect();
      const v = document.querySelector(".knn__visor").getBoundingClientRect();
      const cruzan = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
      if (cruzan(b, v)) p.push(`tapa el video (${Math.round(v.bottom)} > ${Math.round(b.top)})`);
      if (document.documentElement.scrollWidth > innerWidth + 1) p.push(`desborde horizontal ${document.documentElement.scrollWidth}`);
      if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) p.push("la barra se sale de la pantalla");
      for (const el of document.querySelectorAll("aside.mision button")) {
        const r = el.getBoundingClientRect();
        if (r.width < 43.5 || r.height < 43.5) p.push(`pequeño: ${el.textContent.trim() || el.getAttribute("aria-label")} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      for (const el of document.querySelectorAll("aside.mision p")) if (el.scrollWidth > el.clientWidth + 1) p.push(`cortado: ${el.textContent.slice(0, 20)}`);
      // El control resaltado se ve: ni la barra ni la franja fija del video lo tapan
      const objetivo = document.querySelector("[data-mision-resalte]");
      const o = objetivo.getBoundingClientRect();
      const encima = [o.top + 4, o.bottom - 4].map((y) => document.elementFromPoint(o.left + o.width / 2, y));
      if (!encima.every((e) => e && objetivo.contains(e))) p.push(`el control resaltado no se ve entero (${Math.round(o.top)}–${Math.round(o.bottom)}, barra en ${Math.round(b.top)})`);
      return { p, alto: Math.round(b.height), pct: Math.round((b.height / innerHeight) * 100) };
    });
    await pag.screenshot({ path: `${CAPTURAS}/mision-knn-${w}.png` });
    comprobar(m.p.length === 0, `${w}×${h}: barra de ${m.alto} px (${m.pct} % del alto)${m.p.length ? " — " + m.p.join("; ") : ""}`);
    if (w < 768) comprobar(m.pct <= 30, `${w}×${h}: compacta (≤ 30 % del alto)`);
    // El botón de enseñar sigue usable con la barra delante
    await ensenar(pag, 0, 2).then(
      () => comprobar(true, `${w}×${h}: se puede mantener pulsado el botón A (no queda tapado)`),
      (e) => comprobar(false, `${w}×${h}: botón A tapado: ${String(e).split("\n")[0]}`),
    );
    await ctx.close();
  }
}

// ---------- 6. Sin cámara ----------
async function sinCamara() {
  console.log("\n6. Sin cámara (sin dispositivo ni permiso)");
  const sin = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const { ctx, pag, eventos, errores } = await abrir({ navegador: sin, camara: false });
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 120_000 });
  await pag.locator(".mision__texto", { hasText: "Sin cámara no puedo aprender" }).waitFor({ timeout: 15_000 });
  comprobar(true, "dice que sin cámara no puede, y que se puede saltar");
  comprobar((await pag.locator("[data-mision-resalte]").count()) === 0 && (await pag.locator(".mision__demo").count()) === 0, "sin resalte ni demostración mientras no se puede");
  await pag.waitForTimeout(9500);
  comprobar((await pag.locator(".mision__pista").count()) === 0 && eventosDe(eventos, "guide_hint_shown").length === 0, "sin pistas (no ayudarían)");
  await pag.getByRole("button", { name: "Saltar guía" }).focus();
  await pag.keyboard.press("Enter");
  await pag.waitForTimeout(300);
  comprobar((await barra(pag).count()) === 0, "con el teclado: Enter en «Saltar guía» la cierra");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();
  await sin.close();
}

// ---------- 7. Sin localStorage ----------
async function sinAlmacen() {
  console.log("\n7. Sin localStorage");
  const { ctx, pag, errores } = await abrir({ almacen: false });
  await pag.locator("#boton-entendido").click();
  await pag.getByRole("button", { name: "Saltar", exact: true }).click();
  await esperarPaso(pag, 1, 10_000);
  comprobar(true, "la guía aparece (cada visita cuenta como la primera)");
  await pag.getByRole("button", { name: "Saltar guía" }).click();
  comprobar((await barra(pag).count()) === 0, "se puede saltar");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();
}

// ---------- 8. Capa de sentido ----------
/** Mide la barra: alto, % del alto de pantalla y problemas (tapa el video, botones pequeños, texto cortado) */
const medirBarra = (pag) =>
  pag.evaluate(() => {
    const p = [];
    const b = document.querySelector("aside.mision").getBoundingClientRect();
    const v = document.querySelector(".knn__visor").getBoundingClientRect();
    const cruzan = (a, c) => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom;
    if (cruzan(b, v)) p.push("tapa el video");
    if (document.documentElement.scrollWidth > innerWidth + 1) p.push("desborde horizontal");
    for (const el of document.querySelectorAll("aside.mision button")) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue; // oculto (la demostración espera mientras se ve la pregunta)
      if (r.width < 43.5 || r.height < 43.5) p.push(`pequeño: ${el.textContent.trim()} ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (el.scrollWidth > el.clientWidth + 1) p.push(`texto cortado: ${el.textContent.trim()}`);
    }
    for (const el of document.querySelectorAll("aside.mision p")) if (el.scrollWidth > el.clientWidth + 1) p.push(`cortado: ${el.textContent.slice(0, 20)}`);
    // El control resaltado se ve entero: ni la barra ni la franja fija del video lo tapan
    const objetivo = document.querySelector("[data-mision-resalte]");
    if (objetivo) {
      const o = objetivo.getBoundingClientRect();
      const encima = [o.top + 4, o.bottom - 4].map((y) => document.elementFromPoint(o.left + o.width / 2, y));
      if (!encima.every((e) => e && objetivo.contains(e))) p.push(`el control resaltado no se ve entero (${Math.round(o.top)}–${Math.round(o.bottom)}, barra en ${Math.round(b.top)})`);
    }
    return { p, alto: Math.round(b.height), pct: Math.round((b.height / innerHeight) * 100) };
  });

async function sentido() {
  console.log("\n8. Capa de sentido (360 × 740): «qué pasó» se va solo, otra respuesta, sin responder, movimiento reducido");
  let { ctx, pag, eventos, errores } = await abrir({ w: 360, h: 740 });
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 120_000 });
  await esperarPaso(pag, 2);
  await pag.mouse.move(5, 5);
  await pag.locator(".mision__logro").waitFor({ timeout: 3000 });
  const t0 = Date.now();
  await pag.locator(".mision__idea").waitFor({ timeout: 10_000 });
  const s = (Date.now() - t0) / 1000;
  comprobar(s >= 5 && s <= 8.5 && (await pag.locator(".mision__logro").count()) === 0, `«qué acaba de pasar» se va solo a los ~7 s (${s.toFixed(1)} s) y vuelve la idea`);
  comprobar(
    (await pag.locator(".mision__logro").evaluate((el) => getComputedStyle(el).animationName).catch(() => "ya no está")) === "ya no está",
    "ya no está en la barra",
  );

  await ensenar(pag, 0, 5);
  await esperarPaso(pag, 3, 10_000);
  await pag.locator(".mision__prediccion").waitFor({ timeout: 5000 });
  await pag.waitForTimeout(800);
  let m = await medirBarra(pag);
  await pag.screenshot({ path: `${CAPTURAS}/mision-knn-pregunta-360.png` });
  comprobar(m.p.length === 0, `con la pregunta: barra de ${m.alto} px (${m.pct} %)${m.p.length ? " — " + m.p.join("; ") : ""}`);
  comprobar(m.pct <= 36, "con la pregunta, no crece de más (≤ 36 % del alto; lo que cuenta: no tapa el video ni el botón B)");
  await pag.locator(".mision__prediccion").getByRole("button", { name: "«Taza»" }).click();
  const pred = eventosDe(eventos, "prediction_answered");
  comprobar(pred.length === 1 && pred[0].datos.correct === false && pred[0].datos.step === 3, "otra respuesta: prediction_answered con correct false");
  await ensenar(pag, 1, 5);
  await esperarPaso(pag, 4, 10_000);
  const tarjeta = pag.locator(".mision__resultado");
  await tarjeta.filter({ hasText: "Ahora digo «" }).waitFor({ timeout: 10_000 });
  await pag.waitForTimeout(800);
  const tt = await tarjeta.textContent();
  comprobar(/Tu respuesta\s*«Taza»\. Ahora digo/.test(tt) && /Ahora digo «Clase [AB]»/.test(tt) && /Solo conozco tus grupos/.test(tt), "muestra lo elegido, el resultado real y la explicación");
  comprobar(!/Bien pensado|incorrect|mal|error|falla/i.test(tt), "sin nota ni nada negativo");
  m = await medirBarra(pag);
  await pag.screenshot({ path: `${CAPTURAS}/mision-knn-resultado-360.png` });
  comprobar(m.p.length === 0, `con el resultado: barra de ${m.alto} px (${m.pct} %)${m.p.length ? " — " + m.p.join("; ") : ""}`);
  comprobar(m.pct <= 30, "con el resultado, compacta (≤ 30 % del alto)");
  comprobar(!(await pag.locator(".mision__texto").isVisible()), "en el móvil, la instrucción espera mientras se ve el resultado");
  await tarjeta.getByRole("button", { name: "Seguir" }).click();
  comprobar(await pag.locator(".mision__texto").isVisible(), "…y vuelve con «Seguir»");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();

  // Sin responder: al hacer el paso, la pregunta se va (ya se vio) y no hay evento
  ({ ctx, pag, eventos } = await abrir({ reducido: true }));
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 120_000 });
  await esperarPaso(pag, 2);
  comprobar(
    (await pag.locator(".mision__logro").evaluate((el) => getComputedStyle(el).animationName)) === "none",
    "movimiento reducido: «qué acaba de pasar» aparece sin animación",
  );
  await ensenar(pag, 0, 5);
  await esperarPaso(pag, 3, 10_000);
  await pag.locator(".mision__prediccion").waitFor({ timeout: 5000 });
  await ensenar(pag, 1, 5);
  await esperarPaso(pag, 4, 10_000);
  await pag.waitForTimeout(500);
  comprobar(
    (await pag.locator(".mision__prediccion, .mision__resultado").count()) === 0 && eventosDe(eventos, "prediction_answered").length === 0,
    "sin responder: al hacer el paso, la pregunta se va y no hay prediction_answered",
  );
  await ctx.close();
}

const PRUEBAS = { flujoCompleto, saltarYExplorar, pistas, reducido, anchos, sinCamara, sinAlmacen, sentido };
const elegidas = process.argv.slice(2).filter((a) => a in PRUEBAS);
try {
  for (const [nombre, prueba] of Object.entries(PRUEBAS)) if (!elegidas.length || elegidas.includes(nombre)) await prueba();
} catch (e) {
  fallos.push(String(e));
  console.error(e);
} finally {
  await nav.close();
  servidor.kill();
}
console.log(fallos.length ? `\n${fallos.length} FALLOS` : "\nTodo bien");
process.exit(fallos.length ? 1 : 0);
