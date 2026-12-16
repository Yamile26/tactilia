// Piezas comunes de las pruebas e2e de las misiones guiadas (Filtros, Recta,
// Descenso). Cada módulo pone su flujo guiado completo y su configuración;
// aquí están el servidor, abrir la página y las pruebas que son iguales en
// todos: saltar y explorar, pistas, movimiento reducido, 5 anchos, sin
// cámara y sin localStorage.
//
// Usa el build de pruebas (los eventos van a la consola) y la cámara falsa
// de Chromium. Google queda bloqueado: nada sale a la red.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

export const CAPTURAS = process.env.CAPTURAS || "/tmp";
export const ANCHOS = [
  [360, 740],
  [414, 896],
  [768, 1024],
  [1024, 768],
  [1440, 900],
];
const ARGS_GPU = ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"];
const ARGS_CAMARA = ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", ...ARGS_GPU];

export const fallos = [];
export const comprobar = (ok, texto) => {
  console.log(`  ${ok ? "✓" : "✗"} ${texto}`);
  if (!ok) fallos.push(texto);
  return ok;
};

/** Eventos de un nombre, con sus datos */
export const eventosDe = (eventos, nombre) =>
  eventos.filter((e) => e.includes(` ${nombre} `)).map((e) => ({ descartado: e.includes("descartado"), datos: JSON.parse(e.slice(e.indexOf("{"))) }));

export const barra = (pag) => pag.locator("aside.mision");
export const texto = (pag) => pag.locator(".mision__texto");
/** Lo enfocado no está dentro de la guía (la guía no roba el foco) */
export const focoFuera = (pag) => pag.evaluate(() => !document.activeElement?.closest(".mision, .mision-chip"));
/** El control resaltado ahora (espera a que aparezca) */
export const resaltado = (pag, selector, timeout = 10_000) => pag.locator(`${selector}[data-mision-resalte]`).waitFor({ timeout });

/**
 * Prepara una prueba de misión: servidor, navegador y abrir().
 * cfg: { modulo (id de analytics), ruta, puerto, pasos (cuántos), quiz (¿tiene quiz previo?) }
 */
export async function preparar(cfg) {
  const BASE = `http://localhost:${cfg.puerto}`;
  const servidor = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "preview", "--outDir", "dist-pruebas", "--port", String(cfg.puerto), "--strictPort"],
    { stdio: "pipe" },
  );
  process.on("exit", () => servidor.kill()); // también si la prueba se cae
  await new Promise((ok, mal) => {
    servidor.stdout.on("data", (d) => String(d).includes(String(cfg.puerto)) && ok());
    servidor.on("exit", () => mal(new Error("vite preview no arrancó (¿falta npm run build:pruebas?)")));
  });
  const nav = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ARGS_CAMARA });
  let sinDispositivo = null;

  /**
   * Abre el módulo. Por defecto la intro y el quiz previo ya se vieron (tienen
   * sus pruebas) y la guía no: es la primera visita para la guía.
   */
  async function abrir({ w = 414, h = 896, intro = false, almacen = true, reducido = false, camara = true } = {}) {
    if (!camara) sinDispositivo ??= await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ARGS_GPU });
    const ctx = await (camara ? nav : sinDispositivo).newContext({
      viewport: { width: w, height: h },
      permissions: camara ? ["camera"] : [],
      serviceWorkers: "block",
      hasTouch: true,
      reducedMotion: reducido ? "reduce" : "no-preference",
    });
    await ctx.addInitScript(
      ({ intro, almacen, modulo }) => {
        if (!almacen) {
          Object.defineProperty(window, "localStorage", { get() { throw new DOMException("bloqueado", "SecurityError"); } });
          return;
        }
        if (sessionStorage.getItem("prueba-iniciada")) return; // al recargar, se conserva lo guardado
        sessionStorage.setItem("prueba-iniciada", "1");
        localStorage.setItem("tactilia-metricas", "aceptadas");
        if (!intro) {
          localStorage.setItem(`tactilia-intro-vista-${modulo}`, "1");
          localStorage.setItem(`tactilia-quiz-pre-${modulo}`, "saltado");
        }
      },
      { intro, almacen, modulo: cfg.modulo },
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
    await pag.goto(BASE + cfg.ruta);
    return { ctx, pag, eventos, errores };
  }

  const esperarPaso = (pag, n, timeout = 30_000) =>
    pag.locator(".mision__paso").filter({ hasText: `Paso ${n} de ${cfg.pasos}` }).waitFor({ timeout });

  async function cerrar() {
    await nav.close();
    await sinDispositivo?.close();
    servidor.kill();
  }

  return { abrir, esperarPaso, cerrar };
}

/** Pasa la intro y el quiz previo (si lo hay) de una primera visita */
export async function pasarIntroYQuiz(pag, cfg) {
  await pag.locator("#boton-entendido").waitFor();
  comprobar((await barra(pag).count()) === 0, "con la intro abierta no hay guía");
  await pag.locator("#boton-entendido").click();
  if (cfg.quiz) {
    await pag.getByRole("button", { name: "Saltar", exact: true }).waitFor();
    comprobar((await barra(pag).count()) === 0, "con el quiz previo no hay guía");
    await pag.getByRole("button", { name: "Saltar", exact: true }).click();
  }
}

/** Comprueba los eventos de una vuelta completa de la guía */
export function comprobarEventosCompleta(eventos, cfg) {
  const iniciadas = eventosDe(eventos, "guide_started");
  const pasos = eventosDe(eventos, "guide_step_completed").map((e) => e.datos.step);
  const completada = eventosDe(eventos, "guide_completed");
  const esperados = Array.from({ length: cfg.pasos }, (_, i) => i + 1);
  comprobar(iniciadas.length === 1 && iniciadas[0].datos.module === cfg.modulo && !iniciadas[0].descartado, `guide_started(${cfg.modulo}), una vez, con consentimiento`);
  comprobar(JSON.stringify(pasos) === JSON.stringify(esperados), `guide_step_completed con step ${esperados.join(", ")} (${pasos.join(", ")})`);
  comprobar(
    pasos.length === 0 || eventosDe(eventos, "guide_step_completed").every((e) => e.datos.module === cfg.modulo),
    `guide_step_completed con module ${cfg.modulo}`,
  );
  comprobar(completada.length === 1 && Number.isInteger(completada[0].datos.seconds), `guide_completed con seconds = ${completada[0]?.datos.seconds}`);
  comprobar(eventosDe(eventos, "guide_skipped").length === 0, "sin guide_skipped");
}

/** Tras la felicitación: libre; la segunda visita también; «Ver la guía otra vez» la reinicia */
export async function comprobarFinalYSegundaVisita(pag, eventos, errores, h) {
  // El resalte se quita en el efecto que sigue a la felicitación: se espera un momento
  const sinResaltes = await pag.waitForFunction(() => !document.querySelector("[data-mision-resalte]"), null, { timeout: 2000 }).then(() => true, () => false);
  comprobar(sinResaltes, "sin resaltes al terminar");
  await barra(pag).waitFor({ state: "detached", timeout: 12_000 });
  comprobar(true, "la felicitación se va sola: modo libre");
  await pag.reload();
  await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 30_000 });
  await pag.waitForTimeout(1000);
  comprobar((await barra(pag).count()) === 0, "segunda visita: empieza en modo libre");
  await pag.locator("#boton-instrucciones").click();
  await pag.getByRole("button", { name: "Ver la guía otra vez" }).click();
  await h.esperarPaso(pag, 1, 5000);
  comprobar((await pag.locator(".intro").count()) === 0, "«Ver la guía otra vez» cierra la intro y empieza en el paso 1");
  comprobar(eventosDe(eventos, "guide_started").length === 2, "guide_started otra vez");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
}

/** Pruebas iguales en todos los módulos. m: { cfg, h (de preparar), alPaso2(pag), objetivo2, usar2(pag), visor, sinCamara(pag, eventos) } */
export function pruebasComunes(m) {
  const { cfg, h } = m;

  async function saltarYExplorar() {
    console.log("\n2. «Saltar guía» y «Explorar por mi cuenta» (360 × 740)");
    const { ctx, pag, eventos } = await h.abrir({ w: 360, h: 740 });
    await h.esperarPaso(pag, 1, 10_000);
    await pag.getByRole("button", { name: "Explorar por mi cuenta" }).click();
    await pag.getByRole("button", { name: "Seguir la guía" }).waitFor();
    comprobar((await barra(pag).count()) === 0, "«Explorar por mi cuenta» la esconde y deja «Seguir la guía»");
    const chip = await pag.getByRole("button", { name: "Seguir la guía" }).boundingBox();
    comprobar(chip.height >= 44 && chip.width >= 44, `«Seguir la guía» de ${Math.round(chip.width)}×${Math.round(chip.height)}`);
    comprobar((await pag.locator("[data-mision-resalte]").count()) === 0, "sin resalte mientras explora");
    await m.alPaso2(pag);
    await pag.waitForTimeout(1500);
    await pag.getByRole("button", { name: "Seguir la guía" }).click();
    await h.esperarPaso(pag, 2, 5000);
    comprobar(true, "explorando se siguió marcando: al volver está en el paso 2");
    const ex = eventosDe(eventos, "guide_skipped");
    comprobar(ex.length === 1 && ex[0].datos.exit_method === "explore" && ex[0].datos.step === 1 && ex[0].datos.module === cfg.modulo, "guide_skipped(step 1, exit_method explore)");

    await pag.getByRole("button", { name: "Saltar guía" }).click();
    await pag.waitForTimeout(300);
    comprobar((await barra(pag).count()) === 0 && (await pag.getByRole("button", { name: "Seguir la guía" }).count()) === 0, "«Saltar guía» la cierra del todo");
    const sk = eventosDe(eventos, "guide_skipped").at(-1);
    comprobar(sk?.datos.exit_method === "skip" && sk.datos.step === 2, "guide_skipped(step 2, exit_method skip)");
    await pag.reload();
    await pag.locator('[data-mision="activar-camara"]').waitFor({ timeout: 30_000 });
    await pag.waitForTimeout(1000);
    comprobar((await barra(pag).count()) === 0, "al volver, modo libre");
    await ctx.close();
  }

  async function pistas() {
    console.log("\n3. Pistas por inactividad");
    const { ctx, pag, eventos } = await h.abrir();
    await resaltado(pag, '[data-mision="activar-camara"]');
    const t0 = Date.now();
    await pag.locator(".mision__pista").waitFor({ timeout: 12_000 });
    const s1 = (Date.now() - t0) / 1000;
    const p1 = await pag.locator(".mision__pista").textContent();
    comprobar(s1 >= 6 && s1 <= 10, `primera pista a los ${s1.toFixed(1)} s sin acción: «${p1.trim()}»`);
    await pag.locator(".mision__pista", { hasNotText: p1.replace(/^Pista\s*/, "") }).waitFor({ timeout: 12_000 });
    const p2 = await pag.locator(".mision__pista").textContent();
    comprobar(p2 !== p1, `segunda pista, distinta: «${p2.trim()}»`);
    await pag.waitForTimeout(10_000);
    const hs = eventosDe(eventos, "guide_hint_shown");
    comprobar(hs.length === 2 && hs.every((e) => e.datos.step === 1 && e.datos.module === cfg.modulo), `sin tercera: ${hs.length} guide_hint_shown(step 1)`);
    comprobar(/Pista:/.test(await pag.locator("[data-mision-anuncio]").textContent()), "la pista se anuncia");
    await m.alPaso2(pag);
    await h.esperarPaso(pag, 2);
    comprobar((await pag.locator(".mision__pista").count()) === 0, "paso nuevo: sin pistas");
    await ctx.close();
  }

  async function reducido() {
    console.log("\n4. Movimiento reducido");
    for (const red of [false, true]) {
      const { ctx, pag } = await h.abrir({ reducido: red });
      await m.alPaso2(pag);
      await h.esperarPaso(pag, 2);
      await resaltado(pag, m.objetivo2);
      await pag.waitForTimeout(500);
      const r = await pag.evaluate(() => {
        const d = document.querySelector(".mision__demo");
        const cv = d.querySelector("canvas");
        const px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
        let pintados = 0;
        for (let i = 3; i < px.length; i += 4) if (px[i] > 0) pintados++;
        const resalte = getComputedStyle(document.querySelector("[data-mision-resalte]"));
        return { etiqueta: d.tagName, animando: d.dataset.animando, pintados, destello: resalte.animationName, contorno: resalte.outlineStyle, entrada: getComputedStyle(document.querySelector(".mision")).animationName };
      });
      if (red) {
        comprobar(r.etiqueta === "DIV" && r.animando === "false" && r.pintados > 100, `reducido: demostración fija (dibujo con flechas, ${r.pintados} px pintados)`);
        comprobar(r.destello === "none" && r.contorno === "solid", "reducido: el resalte es un contorno fijo, sin destello");
        comprobar(r.entrada === "none", "reducido: la barra entra sin animación");
      } else {
        comprobar(r.etiqueta === "BUTTON" && r.animando === "true" && r.pintados > 100, "con movimiento: la demostración se anima (y es un botón para repetirla)");
        comprobar(r.destello === "mision-destello", "con movimiento: el resalte destella");
      }
      await ctx.close();
    }
  }

  async function anchos() {
    console.log("\n5. Cinco anchos");
    for (const [w, hh] of ANCHOS) {
      const { ctx, pag } = await h.abrir({ w, h: hh });
      await m.alPaso2(pag);
      await h.esperarPaso(pag, 2);
      await resaltado(pag, m.objetivo2);
      await pag.waitForTimeout(1200); // desplazamiento suave hasta el control
      const r = await pag.evaluate((visor) => {
        const p = [];
        const b = document.querySelector("aside.mision").getBoundingClientRect();
        if (document.documentElement.scrollWidth > innerWidth + 1) p.push(`desborde horizontal ${document.documentElement.scrollWidth}`);
        if (b.left < 0 || b.right > innerWidth || b.bottom > innerHeight) p.push("la barra se sale de la pantalla");
        for (const el of document.querySelectorAll("aside.mision button")) {
          const r = el.getBoundingClientRect();
          if (!r.width && !r.height) continue; // oculto (la demostración espera mientras se ve la pregunta)
          if (r.width < 43.5 || r.height < 43.5) p.push(`pequeño: ${el.textContent.trim() || el.getAttribute("aria-label")} ${Math.round(r.width)}×${Math.round(r.height)}`);
        }
        for (const el of document.querySelectorAll("aside.mision p")) if (el.scrollWidth > el.clientWidth + 1) p.push(`cortado: ${el.textContent.slice(0, 20)}`);
        // El control resaltado se ve entero: la barra no lo tapa
        const objetivo = document.querySelector("[data-mision-resalte]");
        const o = objetivo.getBoundingClientRect();
        const encima = [o.top + 4, o.bottom - 4].map((y) => document.elementFromPoint(o.left + o.width / 2, y));
        if (!encima.every((e) => e && objetivo.contains(e))) p.push(`el control resaltado no se ve entero (${Math.round(o.top)}–${Math.round(o.bottom)}, barra en ${Math.round(b.top)})`);
        // Y la imagen principal (cámara, gráfico o mapa), si está en pantalla, no queda debajo de la barra
        const v = document.querySelector(visor)?.getBoundingClientRect();
        if (v && v.bottom > 0 && v.top < b.top) {
          const y = Math.min(v.bottom - 4, b.top - 4);
          const e = document.elementFromPoint(v.left + v.width / 2, y);
          if (e?.closest(".mision")) p.push("la barra tapa la imagen principal");
        }
        return { p, alto: Math.round(b.height), pct: Math.round((b.height / innerHeight) * 100) };
      }, m.visor);
      await pag.screenshot({ path: `${CAPTURAS}/mision-${cfg.modulo}-${w}.png` });
      comprobar(r.p.length === 0, `${w}×${hh}: barra de ${r.alto} px (${r.pct} % del alto)${r.p.length ? " — " + r.p.join("; ") : ""}`);
      if (w < 768) comprobar(r.pct <= 35, `${w}×${hh}: compacta (≤ 35 % del alto)`);
      await m.usar2(pag).then(
        () => comprobar(true, `${w}×${hh}: se puede usar el control del paso 2 con la barra delante`),
        (e) => comprobar(false, `${w}×${hh}: control del paso 2 tapado: ${String(e).split("\n")[0]}`),
      );
      await ctx.close();
    }
  }

  async function sinCamara() {
    console.log("\n6. Sin cámara (sin dispositivo ni permiso)");
    const { ctx, pag, eventos, errores } = await h.abrir({ camara: false });
    await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
    await m.sinCamara(pag, eventos);
    comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
    await ctx.close();
  }

  async function sinAlmacen() {
    console.log("\n7. Sin localStorage");
    const { ctx, pag, errores } = await h.abrir({ almacen: false });
    await pasarIntroYQuiz(pag, cfg);
    await h.esperarPaso(pag, 1, 10_000);
    comprobar(true, "la guía aparece (cada visita cuenta como la primera)");
    await pag.getByRole("button", { name: "Saltar guía" }).focus();
    await pag.keyboard.press("Enter");
    await pag.waitForTimeout(300);
    comprobar((await barra(pag).count()) === 0, "con el teclado: Enter en «Saltar guía» la cierra");
    comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
    await ctx.close();
  }

  return { saltarYExplorar, pistas, reducido, anchos, sinCamara, sinAlmacen };
}

// ---------- Capa de sentido ----------

/** Mide la barra: alto, % del alto y problemas (desborde, botones pequeños, texto cortado, control resaltado tapado) */
export const medirBarra = (pag) =>
  pag.evaluate(() => {
    const p = [];
    const b = document.querySelector("aside.mision").getBoundingClientRect();
    if (document.documentElement.scrollWidth > innerWidth + 1) p.push("desborde horizontal");
    for (const el of document.querySelectorAll("aside.mision button")) {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue; // oculto (la demostración espera mientras se ve la pregunta)
      if (r.width < 43.5 || r.height < 43.5) p.push(`pequeño: ${el.textContent.trim()} ${Math.round(r.width)}×${Math.round(r.height)}`);
      if (el.scrollWidth > el.clientWidth + 1) p.push(`texto cortado: ${el.textContent.trim()}`);
    }
    for (const el of document.querySelectorAll("aside.mision p")) if (el.scrollWidth > el.clientWidth + 1) p.push(`cortado: ${el.textContent.slice(0, 20)}`);
    const objetivo = document.querySelector("[data-mision-resalte]");
    if (objetivo) {
      const o = objetivo.getBoundingClientRect();
      // Un control alto (el gráfico, el mapa) basta con que se vea su parte de arriba y una buena parte
      const ys = o.height > 200 ? [o.top + 8, Math.min(o.bottom, b.top) - 8] : [o.top + 4, o.bottom - 4];
      const encima = ys.map((y) => document.elementFromPoint(o.left + o.width / 2, y));
      const visible = Math.min(o.bottom, b.top) - Math.max(o.top, 0);
      if (!encima.every((e) => e && objetivo.contains(e)) || visible < Math.min(o.height, 160)) p.push(`el control resaltado no se ve (${Math.round(o.top)}–${Math.round(o.bottom)}, barra en ${Math.round(b.top)})`);
    }
    return { p, alto: Math.round(b.height), pct: Math.round((b.height / innerHeight) * 100) };
  });

/**
 * La capa de sentido de un módulo, sin cámara (como sin dispositivo ni permiso), a 360 × 740:
 * propósito y analogía en la intro, «qué acaba de pasar» (y que se va solo), la pregunta
 * (≤ 35 % del alto, control a la vista), otra respuesta, el resultado real, y con movimiento
 * reducido, sin responder. s: { proposito, analogia (RegExp), alternativa(pag), hastaPregunta(pag),
 * pasoPregunta, otra (texto del botón), verResultado(pag), resultado, explicacion (RegExp),
 * hacerSinResponder(pag), ultimo (¿la pregunta es del último paso?) }
 */
export function pruebaSentido(cfg, h, s) {
  return async function sentido() {
    console.log("\n9. Capa de sentido, sin cámara (360 × 740)");
    let { ctx, pag, eventos, errores } = await h.abrir({ w: 360, h: 740, camara: false, intro: true });
    await pag.locator("#boton-entendido").waitFor();
    comprobar(s.proposito.test((await pag.locator(".intro__proposito").textContent()) ?? ""), "intro: propósito con un ejemplo real");
    comprobar(s.analogia.test((await pag.locator(".intro__analogia").textContent()) ?? ""), "intro: analogía con el nombre técnico al final");
    await pasarIntroYQuiz(pag, cfg);
    await h.esperarPaso(pag, 1, 10_000);
    comprobar(s.proposito.test((await pag.locator(".mision__idea").textContent()) ?? ""), "paso 1: la idea es el propósito");
    await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
    await resaltado(pag, '[data-mision="sin-camara"]', 15_000);
    await s.alternativa(pag);
    await h.esperarPaso(pag, 2, 5000);
    await pag.mouse.move(2, 2);
    await pag.locator(".mision__logro").waitFor({ timeout: 3000 });
    comprobar(/\S/.test(await pag.locator("[data-mision-sentido]").textContent()), "«qué acaba de pasar» del paso 1, anunciado");
    const t0 = Date.now();
    await pag.locator(".mision__logro").waitFor({ state: "detached", timeout: 10_000 });
    const seg = (Date.now() - t0) / 1000;
    comprobar(seg >= 5 && seg <= 8.5, `se va solo a los ~7 s (${seg.toFixed(1)} s)`);

    await s.hastaPregunta(pag);
    await h.esperarPaso(pag, s.pasoPregunta, 10_000);
    const pregunta = pag.locator(".mision__prediccion");
    await pregunta.waitFor({ timeout: 5000 });
    await pag.waitForTimeout(1300); // desplazamiento suave hasta el control
    let m = await medirBarra(pag);
    await pag.screenshot({ path: `${CAPTURAS}/sentido-${cfg.modulo}-pregunta-360.png` });
    comprobar(m.p.length === 0, `con la pregunta: barra de ${m.alto} px (${m.pct} %)${m.p.length ? " — " + m.p.join("; ") : ""}`);
    comprobar(m.pct <= 35, "con la pregunta, ≤ 35 % del alto");
    comprobar(/Predice: /.test(await pag.locator("[data-mision-sentido]").textContent()), "la pregunta se anuncia");
    await pregunta.getByRole("button", { name: s.otra, exact: true }).click();
    const tarjeta = pag.locator(".mision__resultado");
    await tarjeta.waitFor({ timeout: 3000 });
    comprobar(await enFoco(pag, "mision__resultado"), "al responder, el foco pasa a la tarjeta");
    const pr = eventosDe(eventos, "prediction_answered");
    comprobar(
      pr.length === 1 && pr[0].datos.module === cfg.modulo && pr[0].datos.step === s.pasoPregunta && pr[0].datos.correct === false && !pr[0].descartado,
      `otra respuesta: prediction_answered(${cfg.modulo}, step ${s.pasoPregunta}, correct false)`,
    );

    await s.verResultado(pag);
    await tarjeta.filter({ hasText: s.resultado }).waitFor({ timeout: 40_000 });
    await pag.waitForTimeout(1300);
    const tt = (await tarjeta.textContent()) ?? "";
    comprobar(s.explicacion.test(tt) && /Tu respuesta/.test(tt) && tt.includes(`${s.otra}.`), `resultado real y explicación: «${tt.replace(/\s+/g, " ").trim()}»`);
    comprobar(!/Bien pensado/.test(tt), "sin nota ni nada negativo");
    m = await medirBarra(pag);
    await pag.screenshot({ path: `${CAPTURAS}/sentido-${cfg.modulo}-resultado-360.png` });
    comprobar(m.p.length === 0, `con el resultado: barra de ${m.alto} px (${m.pct} %)${m.p.length ? " — " + m.p.join("; ") : ""}`);
    comprobar(m.pct <= 35, "con el resultado, ≤ 35 % del alto");
    if (!s.ultimo) {
      await tarjeta.getByRole("button", { name: "Seguir" }).click();
      await tarjeta.waitFor({ state: "detached", timeout: 2000 });
      comprobar(await enFoco(pag, "mision__texto"), "«Seguir»: el foco pasa a la instrucción");
    }
    comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
    await ctx.close();

    // Movimiento reducido y sin responder: la pregunta se va al hacer el paso, sin evento
    ({ ctx, pag, eventos } = await h.abrir({ camara: false, reducido: true }));
    await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
    await resaltado(pag, '[data-mision="sin-camara"]', 15_000);
    await s.alternativa(pag);
    await h.esperarPaso(pag, 2, 5000);
    comprobar((await pag.locator(".mision__logro").evaluate((el) => getComputedStyle(el).animationName)) === "none", "movimiento reducido: «qué acaba de pasar» sin animación");
    await s.hastaPregunta(pag);
    await pag.locator(".mision__prediccion").waitFor({ timeout: 10_000 });
    await s.hacerSinResponder(pag);
    await pag.waitForTimeout(600);
    comprobar(
      (await pag.locator(".mision__prediccion, .mision__resultado").count()) === 0 && eventosDe(eventos, "prediction_answered").length === 0,
      "sin responder: al hacer el paso, la pregunta se va y no hay prediction_answered",
    );
    await ctx.close();
  };
}

/** ¿Llega el foco a un elemento con esa clase? (se mueve en el cuadro siguiente) */
const enFoco = (pag, clase) =>
  pag
    .waitForFunction((c) => document.activeElement?.classList.contains(c), clase, { timeout: 1000 })
    .then(() => true)
    .catch(() => false);

/** «Lo que descubriste» antes del quiz final: 3 puntos, vida real, idea; recap_viewed al verse; «Cerrar» lleva al quiz */
export async function comprobarResumen(pag, eventos, modulo) {
  const resumen = pag.locator(".cierre .descubriste");
  await resumen.waitFor({ state: "attached", timeout: 5000 });
  const antes = await pag.evaluate(() => {
    const r = document.querySelector(".cierre .descubriste");
    const q = document.querySelector(".cierre .quiz");
    return Boolean(r && q && r.compareDocumentPosition(q) & Node.DOCUMENT_POSITION_FOLLOWING);
  });
  const rt = (await resumen.textContent()) ?? "";
  comprobar(antes && (await resumen.locator("li").count()) === 3 && /Dónde se usa en la vida real/.test(rt) && /La idea en una frase/.test(rt), "«Lo que descubriste» justo antes del quiz final, con 3 puntos, vida real e idea");
  await resumen.scrollIntoViewIfNeeded();
  await pag.waitForTimeout(600);
  const v = eventosDe(eventos, "recap_viewed");
  comprobar(v.length === 1 && v[0].datos.module === modulo, `recap_viewed(${modulo}) al verse, una vez`);
  await resumen.getByRole("button", { name: "Cerrar «Lo que descubriste»" }).click();
  await resumen.waitFor({ state: "detached", timeout: 2000 });
  await pag.waitForTimeout(300);
  comprobar(await pag.evaluate(() => document.activeElement?.closest(".quiz") !== null), "al cerrarlo, el foco pasa al quiz final");
}

/** Corre las pruebas elegidas en la línea de órdenes (o todas) y sale con el resultado */
export async function correr(pruebas, h) {
  const elegidas = process.argv.slice(2).filter((a) => a in pruebas);
  try {
    for (const [nombre, prueba] of Object.entries(pruebas)) if (!elegidas.length || elegidas.includes(nombre)) await prueba();
  } catch (e) {
    fallos.push(String(e));
    console.error(e);
  } finally {
    await h.cerrar();
  }
  console.log(fallos.length ? `\n${fallos.length} FALLOS` : "\nTodo bien");
  process.exit(fallos.length ? 1 : 0);
}
