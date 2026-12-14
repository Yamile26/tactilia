/* Gestos de una mano a partir de sus 21 puntos (MediaPipe Hand Landmarker).
 * Funciones puras, con pruebas (tests/unit/manos.test.ts).
 *
 * Puntos: 0 muñeca · pulgar 1–4 · índice 5–8 · medio 9–12 · anular 13–16 ·
 * meñique 17–20 (en cada dedo: nudillo, articulación media, distal y punta).
 *
 * Las distancias se miden en 2D corrigiendo el aspecto de la imagen (x e y
 * vienen normalizadas por el ancho y el alto) y relativas al tamaño de la
 * mano: así el umbral vale igual cerca o lejos de la cámara.
 */

export interface Punto3 {
  x: number;
  y: number;
  z?: number;
}

export type Gesto = "pellizco" | "palma" | "puno" | "ninguno";

export const MUNECA = 0;
export const PULGAR_PUNTA = 4;
export const INDICE_NUDILLO = 5;
export const INDICE_PUNTA = 8;
export const MEDIO_NUDILLO = 9;
const DEDOS = [
  { media: 6, punta: 8 },
  { media: 10, punta: 12 },
  { media: 14, punta: 16 },
  { media: 18, punta: 20 },
];

/** Pellizco con histéresis: entra por debajo de ENTRA y sale por encima de SALE
 *  (en unidades del tamaño de la mano). Sin la banda entre los dos, el
 *  pellizco parpadea justo en el límite. */
export const UMBRAL_PELLIZCO = { entra: 0.3, sale: 0.45 } as const;

/** Las 21 marcas de una mano: el índice es el número de punto */
export type Mano = readonly Punto3[];

/** Distancia en 2D con x corregida por el aspecto (ancho / alto) */
export function distancia(a: Punto3, b: Punto3, aspecto = 1): number {
  return Math.hypot((a.x - b.x) * aspecto, a.y - b.y);
}

/** Tamaño de la mano: de la muñeca al nudillo del dedo medio (estable al abrir y cerrar los dedos) */
export function tamanoMano(m: Mano, aspecto = 1): number {
  return distancia(m[MUNECA], m[MEDIO_NUDILLO], aspecto);
}

/** Distancia pulgar–índice en tamaños de mano */
export function razonPellizco(m: Mano, aspecto = 1): number {
  const t = tamanoMano(m, aspecto);
  return t > 1e-6 ? distancia(m[PULGAR_PUNTA], m[INDICE_PUNTA], aspecto) / t : Infinity;
}

/** ¿Pellizco? `antes` es el estado anterior (histéresis) */
export function pellizco(m: Mano, antes: boolean, aspecto = 1): boolean {
  const r = razonPellizco(m, aspecto);
  return antes ? r < UMBRAL_PELLIZCO.sale : r < UMBRAL_PELLIZCO.entra;
}

/** Dedos (índice a meñique) estirados: la punta queda claramente más lejos de la muñeca que la articulación media */
function estirados(m: Mano, aspecto: number): number {
  const w = m[MUNECA];
  return DEDOS.filter((d) => distancia(w, m[d.punta], aspecto) > distancia(w, m[d.media], aspecto) * 1.15).length;
}

/** Dedos doblados: la punta queda más cerca de la muñeca que la articulación media */
function doblados(m: Mano, aspecto: number): number {
  const w = m[MUNECA];
  return DEDOS.filter((d) => distancia(w, m[d.punta], aspecto) < distancia(w, m[d.media], aspecto)).length;
}

/** Puño: los cuatro dedos doblados y la punta del índice a la altura del nudillo.
 *  Lo segundo lo separa del pellizco, donde el índice se curva pero su punta
 *  sale por delante del nudillo para tocar el pulgar. */
export function esPuno(m: Mano, aspecto = 1): boolean {
  const w = m[MUNECA];
  return doblados(m, aspecto) === 4 && distancia(w, m[INDICE_PUNTA], aspecto) < distancia(w, m[INDICE_NUDILLO], aspecto) * 1.1;
}

/** Palma abierta: los cuatro dedos estirados y el pulgar separado del índice */
export function esPalma(m: Mano, aspecto = 1): boolean {
  return estirados(m, aspecto) === 4 && razonPellizco(m, aspecto) > UMBRAL_PELLIZCO.sale;
}

/** El gesto de la mano. El puño gana al pellizco (en el puño el pulgar suele tocar el índice). */
export function gesto(m: Mano, pellizcando: boolean, aspecto = 1): Gesto {
  if (esPuno(m, aspecto)) return "puno";
  if (pellizcando) return "pellizco";
  if (esPalma(m, aspecto)) return "palma";
  return "ninguno";
}
