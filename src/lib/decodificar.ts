// TáctilIA · efecto «decodificar»: caracteres de código que se asientan,
// de izquierda a derecha, en el texto real.
//
// Adaptado de «Text Decode» (ericts-text-decode) de ericts-ui / @erictsai83
// en 21st.dev: https://21st.dev/@erictsai83/components/ericts-text-decode
//   - el texto real va en un span .solo-lector (lo lee el lector de pantalla);
//   - una copia invisible fija el tamaño, y la capa visible (aria-hidden) va
//     encima en la misma celda de un inline-grid: el efecto nunca cambia el
//     ancho ni el alto (sin saltos de maquetación);
//   - las mutaciones de texto se limitan a 25 por segundo con un solo reloj,
//     sin renders de React por cuadro.
// Cambios propios: el texto final se garantiza también si la pestaña se
// oculta a mitad (temporizador de respaldo), retraso opcional, y con
// movimiento reducido el texto aparece directo.
//
// animarDecodificado() es el núcleo: lo usan <TextoDecodificado /> (React) y
// decodificar() (las guías visuales en HTML).

import { movimientoReducido } from "./movimiento";

export interface OpcionesDecodificar {
  /** Duración total en ms, incluido el último carácter */
  duracion?: number;
  /** Caracteres de relleno mientras se decodifica */
  caracteres?: string;
  /** Espera antes de empezar, en ms (para escalonar) */
  retraso?: number;
}

export const DECODIFICAR_POR_DEFECTO = { duracion: 900, caracteres: "01<>/{}", retraso: 0 } as const;

const segmentador =
  typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter("es", { granularity: "grapheme" }) : null;
const grafemas = (texto: string): string[] =>
  segmentador ? Array.from(segmentador.segment(texto), (s) => s.segment) : Array.from(texto);

/**
 * Anima `capa` desde caracteres revueltos hasta `texto`.
 * Devuelve una función que corta el efecto y deja el texto final.
 */
export function animarDecodificado(capa: HTMLElement, texto: string, opciones: OpcionesDecodificar = {}): () => void {
  // ?? y no spread: React pasa las props que faltan como undefined
  const duracion = opciones.duracion ?? DECODIFICAR_POR_DEFECTO.duracion;
  const caracteres = opciones.caracteres ?? DECODIFICAR_POR_DEFECTO.caracteres;
  const retraso = opciones.retraso ?? DECODIFICAR_POR_DEFECTO.retraso;
  capa.textContent = texto;
  if (!texto || movimientoReducido() || !(duracion > 0)) return () => {};

  const letras = grafemas(texto);
  const alfabeto = grafemas(caracteres);
  if (!alfabeto.length) return () => {};

  let cuadro = 0;
  let ultimoTic = -1;
  let inicio = 0;
  let terminado = false;
  const revuelto = (fijas: number) =>
    letras
      .map((l, i) => (i < fijas || !l.trim() ? l : alfabeto[Math.floor(Math.random() * alfabeto.length)]))
      .join("");

  const dibujar = (ahora: number) => {
    if (!inicio) inicio = ahora;
    const progreso = (ahora - inicio) / duracion;
    if (progreso >= 1) return terminar();
    const tic = Math.floor((ahora - inicio) / 40); // 25 cambios por segundo
    if (tic !== ultimoTic) {
      ultimoTic = tic;
      capa.textContent = revuelto(Math.floor(progreso * letras.length));
    }
    cuadro = requestAnimationFrame(dibujar);
  };

  // Mientras espera su turno ya se ve revuelto (con el ancho final)
  capa.textContent = revuelto(0);
  const empezar = setTimeout(() => (cuadro = requestAnimationFrame(dibujar)), retraso);
  // Si la pestaña se oculta, rAF se detiene: el texto final llega igual
  const respaldo = setTimeout(() => terminar(), retraso + duracion + 400);

  function terminar() {
    if (terminado) return;
    terminado = true;
    clearTimeout(empezar);
    clearTimeout(respaldo);
    cancelAnimationFrame(cuadro);
    capa.textContent = texto;
  }
  return terminar;
}

/** Versión para HTML plano (guías): arma la estructura dentro de `el` y anima */
export function decodificar(el: HTMLElement, opciones: OpcionesDecodificar = {}): () => void {
  const texto = el.textContent?.trim() ?? "";
  if (!texto) return () => {};
  let capa = el.querySelector<HTMLElement>(":scope > .decodificar > .decodificar__capa");
  if (!capa) {
    const caja = document.createElement("span");
    caja.className = "decodificar";
    const lector = document.createElement("span");
    lector.className = "solo-lector";
    lector.textContent = texto;
    const medida = document.createElement("span");
    medida.className = "decodificar__medida";
    medida.setAttribute("aria-hidden", "true");
    medida.textContent = texto;
    capa = document.createElement("span");
    capa.className = "decodificar__capa";
    capa.setAttribute("aria-hidden", "true");
    caja.append(lector, medida, capa);
    el.replaceChildren(caja);
  }
  return animarDecodificado(capa, texto, opciones);
}
