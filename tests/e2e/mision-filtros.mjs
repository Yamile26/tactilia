// Misión guiada de «Filtros en vivo» (convolución), de punta a punta:
//   1. flujo guiado completo con la cámara falsa (intro → quiz → 5 pasos
//      detectados por el estado real → felicitación → libre; recordada;
//      «Ver la guía otra vez»);
//   9. capa de sentido sin cámara (pruebaSentido): propósito, «qué pasó», la
//      predicción de «Bordes» y su resultado real; «Lo que descubriste» en el 1;
//   2-7. saltar y explorar, pistas, movimiento reducido, 5 anchos, sin cámara
//      (pasa a «Probar sin cámara»; con la imagen de ejemplo, «Congelar» se
//      marca solo) y sin localStorage (tests/e2e/mision-comun.mjs).
//
//   npm run build:pruebas && npm run test:mision-filtros
//   CAPTURAS=/ruta npm run test:mision-filtros     (dónde guardar las capturas)
import { comprobar, comprobarEventosCompleta, comprobarFinalYSegundaVisita, comprobarResumen, correr, eventosDe, focoFuera, pasarIntroYQuiz, preparar, pruebaSentido, pruebasComunes, resaltado, texto } from "./mision-comun.mjs";

const cfg = { modulo: "convolution", ruta: "/modulo/filtros", puerto: 4199, pasos: 5, quiz: true };
const h = await preparar(cfg);

const activarCamara = async (pag) => {
  await pag.locator('[data-mision="activar-camara"]').click({ timeout: 30_000 });
};
const presetBordes = (pag) => pag.getByRole("button", { name: "Bordes", exact: true }).click({ timeout: 5000 });
const sumar = (pag) => pag.getByRole("button", { name: /^Restar 0,25/ }).click({ timeout: 5000 }); // con «Bordes», el centro ya está en 2 (el máximo)

async function flujoCompleto() {
  console.log("\n1. Flujo guiado completo (414 × 896, primera visita: intro y quiz incluidos)");
  const { ctx, pag, eventos, errores } = await h.abrir({ intro: true });
  await pasarIntroYQuiz(pag, cfg);
  await h.esperarPaso(pag, 1, 10_000);
  comprobar(true, "tras la intro y el quiz aparece «Paso 1 de 5»");
  await resaltado(pag, '[data-mision="activar-camara"]');
  comprobar(/desenfocan o dan nitidez, como en una app de fotos/.test(await pag.locator(".mision__idea").textContent()), "la idea del paso 1 es el propósito");

  await activarCamara(pag);
  await h.esperarPaso(pag, 2);
  await resaltado(pag, '[data-mision="presets"]');
  comprobar(true, "cámara encendida: paso 2, «Filtros listos» resaltado");
  comprobar(await focoFuera(pag), "el foco no se fue a la guía");

  await presetBordes(pag);
  await h.esperarPaso(pag, 3, 5000);
  await resaltado(pag, '[data-mision="cuadricula"]');
  comprobar(true, "filtro listo tocado: paso 3, la cuadrícula resaltada");

  await sumar(pag);
  await h.esperarPaso(pag, 4, 5000);
  await resaltado(pag, '[data-mision="congelar"]');
  comprobar(true, "número cambiado con −: paso 4, «Congelar imagen» resaltado");

  await pag.locator('[data-mision="congelar"]').click();
  await h.esperarPaso(pag, 5, 5000);
  await resaltado(pag, '[data-mision="imagen"]');
  comprobar((await pag.locator(".mision__demo").getAttribute("aria-label"))?.includes("tocar un punto de la imagen"), "imagen congelada: paso 5, con la demostración de tocar la imagen");

  // Con el teclado: flechas sobre la imagen quieta eligen un píxel
  await pag.locator('[data-mision="imagen"]').focus();
  await pag.keyboard.press("ArrowRight");
  await texto(pag).filter({ hasText: "¡Lo lograste!" }).waitFor({ timeout: 5000 });
  comprobar(true, "píxel elegido con el teclado: felicitación");
  comprobar(await pag.evaluate(() => document.activeElement?.dataset.mision === "imagen"), "el foco sigue en la imagen");

  comprobarEventosCompleta(eventos, cfg);
  // Bordes y un número cambiado completan el módulo: «Lo que descubriste» antes del quiz final
  await comprobarResumen(pag, eventos, cfg.modulo);
  await comprobarFinalYSegundaVisita(pag, eventos, errores, h);
  await ctx.close();
}

const comunes = pruebasComunes({
  cfg,
  h,
  alPaso2: activarCamara,
  objetivo2: '[data-mision="presets"]',
  usar2: presetBordes,
  visor: ".filtros__imagenes",
  async sinCamara(pag, eventos) {
    await texto(pag).filter({ hasText: "Sin cámara, toca «Probar sin cámara»" }).waitFor({ timeout: 15_000 });
    await resaltado(pag, '[data-mision="sin-camara"]');
    comprobar(true, "sin cámara: pide «Probar sin cámara» y lo resalta");
    await pag.waitForTimeout(9000);
    comprobar(eventosDe(eventos, "guide_hint_shown").length === 0, "sin pistas que hablen de la cámara");
    await pag.locator('[data-mision="sin-camara"]').click();
    await h.esperarPaso(pag, 2, 5000);
    await presetBordes(pag);
    await h.esperarPaso(pag, 3, 5000);
    await sumar(pag);
    await h.esperarPaso(pag, 5, 5000);
    comprobar((await pag.locator(".mision__marcas li[data-hecho]").count()) === 4, "con la imagen de ejemplo (ya quieta), «Congelar» se marca solo: paso 5");
    await pag.locator('[data-mision="imagen"]').click();
    await texto(pag).filter({ hasText: "¡Lo lograste!" }).waitFor({ timeout: 5000 });
    comprobar(true, "tocar la imagen termina la guía, sin cámara");
  },
});

const sentido = pruebaSentido(cfg, h, {
  proposito: /desenfocan o dan nitidez, como en una app de fotos/,
  analogia: /ventanita de 3 × 3.*\(convolución\)/,
  alternativa: (pag) => pag.locator('[data-mision="sin-camara"]').click(),
  hastaPregunta: async () => {}, // la pregunta es del paso 2
  pasoPregunta: 2,
  otra: "Blanca",
  verResultado: presetBordes,
  resultado: "lo liso se ve negro",
  explicacion: /Los números de «Bordes» suman 0/,
  hacerSinResponder: (pag) => pag.getByRole("button", { name: "Desenfoque", exact: true }).click(),
  ultimo: false,
});

await correr({ flujoCompleto, ...comunes, sentido }, h);
