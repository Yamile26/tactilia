/* Descenso de gradiente paso a paso, y lo que se le dice a la persona sobre
 * cada recorrido. Funciones puras, deterministas, con pruebas
 * (tests/unit/descenso.test.ts).
 *
 * Un paso: nuevo punto = punto − tasa × gradiente.
 */
import { dentroDelLimite, minimoCercano, normaGradiente, type Paisaje, type Punto } from "./paisajes.ts";

/** La tasa de aprendizaje va de TASA.min a TASA.max en escala logarítmica (cada «muesca» la multiplica igual) */
export const TASA = { min: 0.01, max: 2, inicial: 0.2 } as const;
/** Pasos por segundo de la animación */
export const PASOS_POR_SEGUNDO = 8;
/** Un recorrido termina solo tras tantos pasos */
export const MAX_PASOS = 400;
/** Gradiente tan chico que ya no se mueve: llegó al fondo */
export const GRADIENTE_FONDO = 0.01;
/** Por debajo de esta tasa avanza apenas (aviso «muy baja») */
export const TASA_BAJA = 0.03;

export function paso(paisaje: Paisaje, p: Punto, tasa: number): Punto {
  const g = paisaje.gradiente(p);
  return { a: p.a - tasa * g.da, b: p.b - tasa * g.db };
}

// ---------- Escala de la tasa ----------
/** 0–1 (posición del control) → tasa */
export function tasaDesdeFraccion(t: number): number {
  const f = Math.min(1, Math.max(0, t));
  return TASA.min * (TASA.max / TASA.min) ** f;
}
/** tasa → 0–1 */
export function fraccionDesdeTasa(tasa: number): number {
  const t = Math.log(tasa / TASA.min) / Math.log(TASA.max / TASA.min);
  return Math.min(1, Math.max(0, t));
}
/** Redondeo para mostrar y para el control: dos cifras significativas */
export function redondearTasa(tasa: number): number {
  const t = Math.min(TASA.max, Math.max(TASA.min, tasa));
  const e = Math.floor(Math.log10(t)) - 1;
  return Math.round(t / 10 ** e) * 10 ** e;
}

/** Distancia entre las dos manos (en anchos de la escena) que da la tasa mínima y la máxima */
export const MANOS = { cerca: 0.12, lejos: 0.75 } as const;
/** Manos separadas = tasa alta. La distancia se mide con x corregida por el aspecto de la escena. */
export function tasaDesdeManos(a: { x: number; y: number }, b: { x: number; y: number }, aspecto = 4 / 3): number {
  const d = Math.hypot((a.x - b.x) * aspecto, a.y - b.y) / aspecto; // en anchos de la escena
  return tasaDesdeFraccion((d - MANOS.cerca) / (MANOS.lejos - MANOS.cerca));
}

// ---------- Un recorrido ----------
export type Final = "fondo" | "fuera" | "pasos";
export type Diagnostico = "avanza" | "rebota" | "lenta" | Final;

export interface Recorrido {
  /** Posiciones, desde donde se soltó (incluida) */
  camino: Punto[];
  errores: number[];
  tasa: number;
  /** null mientras sigue */
  final: Final | null;
}

export function nuevoRecorrido(paisaje: Paisaje, desde: Punto, tasa: number): Recorrido {
  return { camino: [desde], errores: [paisaje.error(desde)], tasa, final: null };
}

/** Da un paso (si no terminó) y decide si terminó. Muta y devuelve el recorrido. */
export function avanzar(paisaje: Paisaje, r: Recorrido): Recorrido {
  if (r.final) return r;
  const p = r.camino[r.camino.length - 1];
  const q = paso(paisaje, p, r.tasa);
  const e = paisaje.error(q);
  r.camino.push(q);
  r.errores.push(e);
  if (!Number.isFinite(e) || !Number.isFinite(q.a) || !Number.isFinite(q.b) || !dentroDelLimite(q)) r.final = "fuera";
  else if (normaGradiente(paisaje.gradiente(q)) < GRADIENTE_FONDO) r.final = "fondo";
  else if (r.camino.length - 1 >= MAX_PASOS) r.final = "pasos";
  return r;
}

export const pasos = (r: Recorrido) => r.camino.length - 1;

/** ¿Rebota? En los últimos pasos, el desplazamiento cambia de sentido casi siempre (va y vuelve) */
export function rebota(r: Recorrido, ventana = 4): boolean {
  const c = r.camino;
  if (c.length < ventana + 2) return false;
  let vueltas = 0;
  for (let i = c.length - ventana; i < c.length; i++) {
    const d1 = { a: c[i - 1].a - c[i - 2].a, b: c[i - 1].b - c[i - 2].b };
    const d2 = { a: c[i].a - c[i - 1].a, b: c[i].b - c[i - 1].b };
    if (d1.a * d2.a + d1.b * d2.b < 0) vueltas++;
  }
  return vueltas >= ventana - 1;
}

/** ¿Avanza apenas? Con una tasa muy baja, tras unos pasos (cada paso es una fracción mínima del gradiente) */
export function lenta(r: Recorrido): boolean {
  return r.tasa <= TASA_BAJA && r.camino.length > 5;
}

export function diagnosticar(r: Recorrido): Diagnostico {
  if (r.final) return r.final;
  if (rebota(r)) return "rebota";
  if (lenta(r)) return "lenta";
  return "avanza";
}

/** Al terminar en el fondo: ¿en cuál mínimo? (el nivel 2 tiene mínimos locales) */
export function dondeTermino(paisaje: Paisaje, r: Recorrido) {
  return minimoCercano(paisaje, r.camino[r.camino.length - 1]);
}

/** Cuántos pasos hace falta para llegar al fondo (o cómo termina), sin animar. Para las pruebas y para elegir valores. */
export function simular(paisaje: Paisaje, desde: Punto, tasa: number): Recorrido {
  const r = nuevoRecorrido(paisaje, desde, tasa);
  while (!r.final) avanzar(paisaje, r);
  return r;
}

/** Número con coma decimal (es) */
export function formatear(v: number, decimales = 2): string {
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("es", { minimumFractionDigits: decimales, maximumFractionDigits: decimales });
}
