// Misión guiada de «Recta con la mano» (regresión lineal), de punta a punta:
//   1. flujo guiado completo con el dedo (intro → quiz → 5 pasos detectados
//      por el estado real → felicitación → libre; recordada; «Ver la guía
//      otra vez»);
//   2-7. saltar y explorar, pistas, movimiento reducido, 5 anchos, sin cámara
//      (pasa a «Jugar con el dedo») y sin localStorage (mision-comun.mjs);
//   8. con la cámara: las instrucciones y la demostración cambian al pellizco.
//
//   npm run build:pruebas && npm run test:mision-recta
//   CAPTURAS=/ruta npm run test:mision-recta     (dónde guardar las capturas)
import { comprobar, comprobarEventosCompleta, comprobarFinalYSegundaVisita, correr, eventosDe, focoFuera, pasarIntroYQuiz, preparar, pruebaSentido, pruebasComunes, resaltado, texto } from "./mision-comun.mjs";

const cfg = { modulo: "linear_regression", ruta: "/modulo/recta", puerto: 4200, pasos: 5, quiz: true };
const h = await preparar(cfg);

/** Punto de la escena (px de la página) para unas coordenadas de datos (mismos márgenes que grafico.ts) */
const enDatos = (pag, x, y) =>
  pag.evaluate(
    ([x, y]) => {
      const r = document.querySelector(".recta__escena").getBoundingClientRect();
      const M = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 };
      return { x: r.left + M.izquierda + (x / 10) * (r.width - M.izquierda - M.derecha), y: r.top + M.arriba + (1 - y / 10) * (r.height - M.arriba - M.abajo) };
    },
    [x, y],
  );
async function tocar(pag, x, y) {
  const p = await enDatos(pag, x, y);
  await pag.mouse.click(p.x, p.y);
  await pag.waitForTimeout(80);
}
const puntos = (pag) => pag.evaluate(() => window.__recta?.().puntos.length ?? 0);

const conDedo = (pag) => pag.locator('[data-mision="sin-camara"]').click({ timeout: 30_000 });
/** Toca el gráfico y comprueba que puso un punto (la barra no lo tapa) */
async function usarGrafico(pag) {
  const antes = await puntos(pag);
  await tocar(pag, 5, 6);
  if ((await puntos(pag)) !== antes + 1) throw new Error("el toque no puso un punto");
}

async function flujoCompleto() {
  console.log("\n1. Flujo guiado completo con el dedo (414 × 896, primera visita: intro y quiz incluidos)");
  const { ctx, pag, eventos, errores } = await h.abrir({ intro: true });
  await pasarIntroYQuiz(pag, cfg);
  await h.esperarPaso(pag, 1, 10_000);
  comprobar(true, "tras la intro y el quiz aparece «Paso 1 de 5»");
  await resaltado(pag, '[data-mision="activar-camara"]');
  comprobar(/«Jugar con el dedo»/.test(await texto(pag).textContent()), "el paso 1 ofrece la cámara o el dedo");

  await conDedo(pag);
  await h.esperarPaso(pag, 2);
  await resaltado(pag, '[data-mision="grafico"]');
  comprobar(/Toca el gráfico para poner 5 puntos/.test(await texto(pag).textContent()), "con el dedo: paso 2, «Toca el gráfico», gráfico resaltado");
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("tocar un punto de la imagen"), "con la demostración de tocar el lienzo");
  comprobar(await focoFuera(pag), "el foco no se fue a la guía");

  for (const [x, y] of [[1, 3], [3, 4], [5, 5], [7, 6.5], [9, 8]]) await tocar(pag, x, y);
  await h.esperarPaso(pag, 3, 5000);
  await resaltado(pag, '[data-mision="modo-recta"]');
  comprobar(true, "5 puntos: paso 3, «Mover recta» resaltado");

  await pag.getByText("Mover recta", { exact: true }).click();
  await h.esperarPaso(pag, 4, 5000);
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("arrastrar con el dedo"), "modo recta: paso 4, con la demostración de arrastrar");

  const a = await enDatos(pag, 5, 5);
  const b = await enDatos(pag, 5, 6);
  await pag.mouse.move(a.x, a.y);
  await pag.mouse.down();
  await pag.mouse.move(b.x, b.y, { steps: 5 });
  await pag.mouse.up();
  await h.esperarPaso(pag, 5, 5000);
  await resaltado(pag, '[data-mision="optimo"]');
  comprobar(true, "recta arrastrada con el dedo: paso 5, «Ajuste óptimo» resaltado");

  // Con el teclado: Enter sobre «Ajuste óptimo»
  await pag.locator('[data-mision="optimo"]').focus();
  await pag.keyboard.press("Enter");
  await texto(pag).filter({ hasText: "¡Lo lograste!" }).waitFor({ timeout: 5000 });
  comprobar(true, "«Ajuste óptimo» con el teclado: felicitación");
  comprobar(await pag.evaluate(() => document.activeElement?.dataset.mision === "optimo"), "el foco sigue en «Ajuste óptimo»");

  comprobarEventosCompleta(eventos, cfg);
  await comprobarFinalYSegundaVisita(pag, eventos, errores, h);
  await ctx.close();
}

async function conMano() {
  console.log("\n8. Con la cámara: las instrucciones hablan del pellizco");
  const { ctx, pag, errores } = await h.abrir();
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
  await h.esperarPaso(pag, 2);
  comprobar(/Junta pulgar e índice en el aire/.test(await texto(pag).textContent()), "paso 2: «Junta pulgar e índice en el aire…»");
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("pellizco"), "con la demostración del pellizco");
  // El dedo sigue sirviendo con la cámara encendida
  for (const [x, y] of [[1, 3], [3, 4], [5, 5], [7, 6.5], [9, 8]]) await tocar(pag, x, y);
  await h.esperarPaso(pag, 3, 5000);
  comprobar(true, "con la cámara encendida, tocar también pone los puntos");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();
}

const comunes = pruebasComunes({
  cfg,
  h,
  alPaso2: conDedo,
  objetivo2: '[data-mision="grafico"]',
  usar2: usarGrafico,
  visor: ".recta__escena",
  async sinCamara(pag, eventos) {
    await texto(pag).filter({ hasText: "Sin cámara, toca «Jugar con el dedo»" }).waitFor({ timeout: 15_000 });
    await resaltado(pag, '[data-mision="sin-camara"]');
    comprobar(true, "sin cámara: pide «Jugar con el dedo» y lo resalta");
    await pag.waitForTimeout(9000);
    comprobar(eventosDe(eventos, "guide_hint_shown").length === 0, "sin pistas que hablen de la cámara");
    await conDedo(pag);
    await h.esperarPaso(pag, 2, 5000);
    await pag.getByRole("button", { name: "Datos de ejemplo" }).click();
    await h.esperarPaso(pag, 3, 5000);
    comprobar(true, "«Datos de ejemplo» también cuenta como poner los puntos");
  },
});

/** Del paso 2 al 5: 5 puntos, «Mover recta» y arrastrarla */
async function hastaOptimo(pag) {
  for (const [x, y] of [[1, 3], [3, 4], [5, 5], [7, 6.5], [9, 8]]) await tocar(pag, x, y);
  await h.esperarPaso(pag, 3, 5000);
  await pag.getByText("Mover recta", { exact: true }).click();
  await h.esperarPaso(pag, 4, 5000);
  const a = await enDatos(pag, 5, 5);
  const b = await enDatos(pag, 5, 6);
  await pag.mouse.move(a.x, a.y);
  await pag.mouse.down();
  await pag.mouse.move(b.x, b.y, { steps: 5 });
  await pag.mouse.up();
}
const optimo = (pag) => pag.locator('[data-mision="optimo"]').click();

const sentido = pruebaSentido(cfg, h, {
  proposito: /recta que mejor predice, como el precio de una casa/,
  analogia: /Como un promedio.*\(mínimos cuadrados\)/,
  alternativa: conDedo,
  hastaPregunta: hastaOptimo,
  pasoPregunta: 5,
  otra: "Sí, un poco",
  verResultado: optimo,
  resultado: "el más bajo posible con estos puntos",
  explicacion: /cualquier otra recta falla más/,
  hacerSinResponder: optimo,
  ultimo: true,
});

await correr({ flujoCompleto, ...comunes, conMano, sentido }, h);
