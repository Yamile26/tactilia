// Misión guiada de «Bajar la montaña» (descenso de gradiente), de punta a punta:
//   1. flujo guiado completo con el dedo (intro → quiz → 5 pasos detectados
//      por el estado real → felicitación → libre; recordada; «Ver la guía
//      otra vez»);
//   2-7. saltar y explorar, pistas, movimiento reducido, 5 anchos, sin cámara
//      (pasa a «Jugar con el dedo»; mover con el teclado) y sin localStorage
//      (mision-comun.mjs);
//   8. con la cámara: las instrucciones cambian al pellizco y a la palma.
//
//   npm run build:pruebas && npm run test:mision-descenso
//   CAPTURAS=/ruta npm run test:mision-descenso     (dónde guardar las capturas)
import { comprobar, comprobarEventosCompleta, comprobarFinalYSegundaVisita, correr, eventosDe, focoFuera, pasarIntroYQuiz, preparar, pruebaSentido, pruebasComunes, resaltado, texto } from "./mision-comun.mjs";

const cfg = { modulo: "gradient_descent", ruta: "/modulo/descenso", puerto: 4201, pasos: 5, quiz: true };
const h = await preparar(cfg);

/** Punto de la escena (px de la página) para unos parámetros (a, b): mismos márgenes que mapa.ts */
const enMapa = (pag, a, b) =>
  pag.evaluate(
    ([a, b]) => {
      const r = document.querySelector(".descenso__escena").getBoundingClientRect();
      const M = { izquierda: 30, derecha: 12, arriba: 12, abajo: 28 };
      return { x: r.left + M.izquierda + ((a + 4) / 8) * (r.width - M.izquierda - M.derecha), y: r.top + M.arriba + ((3 - b) / 6) * (r.height - M.arriba - M.abajo) };
    },
    [a, b],
  );
async function arrastrar(pag, desde, hasta) {
  const p = await enMapa(pag, ...desde);
  const q = await enMapa(pag, ...hasta);
  await pag.mouse.move(p.x, p.y);
  await pag.mouse.down();
  await pag.mouse.move(q.x, q.y, { steps: 6 });
  await pag.mouse.up();
  await pag.waitForTimeout(80);
}
const bolita = (pag) => pag.evaluate(() => window.__descenso?.().bolita);

const conDedo = (pag) => pag.locator('[data-mision="sin-camara"]').click({ timeout: 30_000 });
/** Arrastra la bolita y comprueba que se movió (la barra no tapa el mapa) */
async function usarMapa(pag) {
  const antes = await bolita(pag);
  await arrastrar(pag, [-1, 1], [1, 0.5]);
  const despues = await bolita(pag);
  if (Math.abs(despues.a - antes.a) < 0.5) throw new Error("el arrastre no movió la bolita");
}

async function flujoCompleto() {
  console.log("\n1. Flujo guiado completo con el dedo (414 × 896, primera visita: intro y quiz incluidos)");
  const { ctx, pag, eventos, errores } = await h.abrir({ intro: true });
  await pasarIntroYQuiz(pag, cfg);
  await h.esperarPaso(pag, 1, 10_000);
  comprobar(true, "tras la intro y el quiz aparece «Paso 1 de 5»");
  await resaltado(pag, '[data-mision="activar-camara"]');

  await conDedo(pag);
  await h.esperarPaso(pag, 2);
  await resaltado(pag, '[data-mision="mapa"]');
  comprobar(/Arrastra la bolita/.test(await texto(pag).textContent()), "con el dedo: paso 2, «Arrastra la bolita», mapa resaltado");
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("arrastrar con el dedo"), "con la demostración de arrastrar");
  comprobar(await focoFuera(pag), "el foco no se fue a la guía");

  await arrastrar(pag, [-2.5, 2], [-1, 1]);
  await h.esperarPaso(pag, 3, 5000);
  await resaltado(pag, '[data-mision="soltar"]');
  comprobar(true, "bolita arrastrada: paso 3, «Soltar» resaltado");

  await pag.locator('[data-mision="soltar"]').click();
  await h.esperarPaso(pag, 4, 5000);
  await resaltado(pag, '[data-mision="tasa"]');
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("deslizar el control"), "soltada: paso 4, el control de la tasa resaltado, con su demostración");

  await pag.getByRole("button", { name: "Subir la tasa" }).click();
  await h.esperarPaso(pag, 5, 5000);
  await resaltado(pag, '[data-mision="soltar"]');
  comprobar(true, "tasa cambiada con +: paso 5, «Soltar» resaltado otra vez");

  // «Reiniciar» y soltar con el teclado: un recorrido nuevo con la nueva tasa
  await pag.getByRole("button", { name: "Reiniciar" }).click();
  // La etiqueta sigue a la lectura (8 veces por segundo): hasta que diga «Soltar», el botón aún pausa
  await pag.locator('[data-mision="soltar"]', { hasText: "Soltar" }).waitFor({ timeout: 2000 });
  await pag.locator('[data-mision="soltar"]').focus();
  await pag.keyboard.press("Enter");
  await texto(pag).filter({ hasText: "¡Lo lograste!" }).waitFor({ timeout: 5000 });
  comprobar(true, "suelta otra vez con la nueva tasa (teclado): felicitación");
  comprobar(await pag.evaluate(() => document.activeElement?.dataset.mision === "soltar"), "el foco sigue en el botón");

  comprobarEventosCompleta(eventos, cfg);
  await comprobarFinalYSegundaVisita(pag, eventos, errores, h);
  await ctx.close();
}

async function conMano() {
  console.log("\n8. Con la cámara: las instrucciones hablan del pellizco y de la palma");
  const { ctx, pag, errores } = await h.abrir();
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
  await h.esperarPaso(pag, 2);
  comprobar(/Pellizca y mueve la mano/.test(await texto(pag).textContent()), "paso 2: «Pellizca y mueve la mano…»");
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("pellizco"), "con la demostración del pellizco");
  await arrastrar(pag, [-2.5, 2], [-1, 1]);
  await h.esperarPaso(pag, 3, 5000);
  comprobar(/Abre la mano para soltar/.test(await texto(pag).textContent()), "paso 3: «Abre la mano para soltar la bolita.»");
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("abrir la mano"), "con la demostración de la palma");
  comprobar(errores.length === 0, `sin errores${errores.length ? ": " + errores.join(" | ") : ""}`);
  await ctx.close();
}

const comunes = pruebasComunes({
  cfg,
  h,
  alPaso2: conDedo,
  objetivo2: '[data-mision="mapa"]',
  usar2: usarMapa,
  visor: ".descenso__escena",
  async sinCamara(pag, eventos) {
    await texto(pag).filter({ hasText: "Sin cámara, toca «Jugar con el dedo»" }).waitFor({ timeout: 15_000 });
    await resaltado(pag, '[data-mision="sin-camara"]');
    comprobar(true, "sin cámara: pide «Jugar con el dedo» y lo resalta");
    await pag.waitForTimeout(9000);
    comprobar(eventosDe(eventos, "guide_hint_shown").length === 0, "sin pistas que hablen de la cámara");
    await conDedo(pag);
    await h.esperarPaso(pag, 2, 5000);
    await pag.locator('[data-mision="mapa"]').focus();
    await pag.keyboard.press("ArrowRight");
    await h.esperarPaso(pag, 3, 5000);
    comprobar(true, "mover la bolita con las flechas también cuenta");
  },
});

const soltar = (pag) => pag.locator('[data-mision="soltar"]').click();
const sentido = pruebaSentido(cfg, h, {
  proposito: /idea con que se entrenan muchas IA, como las que traducen textos/,
  analogia: /bajar una montaña con niebla.*\(descenso de gradiente\)/,
  alternativa: conDedo,
  // Paso 2: llevar la bolita a otro lugar (desde ahí, con la tasa inicial, llega al fondo)
  hastaPregunta: (pag) => arrastrar(pag, [-2.5, 2], [-1, 1]),
  pasoPregunta: 3,
  otra: "Vuelve a subir",
  verResultado: soltar,
  resultado: "Llegó a un fondo y se quedó quieta.",
  explicacion: /en el fondo, la pendiente es casi 0/,
  hacerSinResponder: soltar,
  ultimo: false,
});

await correr({ flujoCompleto, ...comunes, conMano, sentido }, h);
