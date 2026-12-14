/* Regresión lineal de «Recta con la mano». Funciones puras, con pruebas
 * (tests/unit/recta.test.ts).
 *
 * La recta se guarda como un punto por el que pasa (el pivote, px y py) y su
 * pendiente m: así «mover la recta» y «girarla» son dos gestos distintos.
 * El corte con el eje y sale de ahí: b = py − m·px.
 */

export interface Punto {
  x: number;
  y: number;
}

export interface Recta {
  px: number;
  py: number;
  m: number;
}

/** Los datos viven en [0, 10] × [0, 10] */
export const DOMINIO = 10;
/** Pendiente máxima (en valor absoluto): más empinada ya no se distingue en la escena */
export const M_MAX = 10;
export const MAX_PUNTOS = 30;

export const corte = (r: Recta) => r.py - r.m * r.px;
export const evaluar = (r: Recta, x: number) => r.m * x + corte(r);
export const limitarM = (m: number) => Math.max(-M_MAX, Math.min(M_MAX, m));
export const enDominio = (v: number) => Math.max(0, Math.min(DOMINIO, v));

/** Error cuadrático medio: el promedio de los residuos al cuadrado */
export function mse(puntos: readonly Punto[], r: Recta): number {
  if (!puntos.length) return 0;
  return puntos.reduce((s, p) => s + (p.y - evaluar(r, p.x)) ** 2, 0) / puntos.length;
}

/** Residuo de cada punto: cuánto se equivoca la recta (dato − predicción) */
export function residuos(puntos: readonly Punto[], r: Recta): number[] {
  return puntos.map((p) => p.y - evaluar(r, p.x));
}

/** La recta de mínimos cuadrados, con el pivote en el centro de los datos (por ahí pasa siempre).
 *  null si no hay dos puntos con x distinta. */
export function minimosCuadrados(puntos: readonly Punto[]): Recta | null {
  const n = puntos.length;
  if (n < 2) return null;
  const mx = puntos.reduce((s, p) => s + p.x, 0) / n;
  const my = puntos.reduce((s, p) => s + p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of puntos) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
  }
  if (sxx < 1e-9) return null;
  return { px: mx, py: my, m: sxy / sxx };
}

/** Recta que pasa por el pivote y por otro punto (el que marca la pendiente) */
export function pendienteHacia(pivote: Punto, otro: Punto, mAnterior: number): number {
  const dx = otro.x - pivote.x;
  const dy = otro.y - pivote.y;
  if (Math.abs(dx) < 0.05) return Math.abs(dy) < 0.05 ? mAnterior : dy * dx >= 0 ? M_MAX : -M_MAX;
  return limitarM(dy / dx);
}

/** La recta y = m·x + b, con el pivote en su punto más cercano al centro del gráfico (dentro del dominio en x) */
export function rectaDesdeMB(m: number, b: number): Recta {
  const c = DOMINIO / 2;
  const px = enDominio((c + m * (c - b)) / (1 + m * m));
  return { px, py: m * px + b, m };
}

/** ¿Lo bastante cerca del mínimo? Un 25 % por encima, o 0,1 de error si el mínimo es casi 0 */
export const cercaDelMinimo = (error: number, minimo: number) => error <= minimo * 1.25 + 0.1;

/** Mezcla entre dos rectas para la animación del «Ajuste óptimo» (t de 0 a 1, ya suavizado) */
export function mezclar(a: Recta, b: Recta, t: number): Recta {
  return { px: a.px + (b.px - a.px) * t, py: a.py + (b.py - a.py) * t, m: a.m + (b.m - a.m) * t };
}

export const suavizar = (t: number) => 1 - (1 - t) ** 3;

/** Datos de ejemplo: una tendencia con ruido (semilla fija: siempre los mismos) */
export function datosEjemplo(): Punto[] {
  let s = 7;
  const azar = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  return Array.from({ length: 8 }, (_, i) => {
    const x = 1 + i * 1.15;
    return { x: Math.round(x * 10) / 10, y: Math.round(enDominio(0.7 * x + 1.5 + (azar() - 0.5) * 2.4) * 10) / 10 };
  });
}

/** Número con coma decimal, como se escribe en español */
export const formatear = (v: number, decimales = 2) =>
  v.toLocaleString("es", { minimumFractionDigits: decimales, maximumFractionDigits: decimales }).replace("-", "−");
