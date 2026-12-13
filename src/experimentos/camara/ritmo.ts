/* Ritmo de inferencia y vigilante de «¿Qué ve la cámara?». Funciones puras:
 * se prueban en tests/unit/ritmo.test.ts.
 *
 * - Con WebGL la red corre en la GPU: hasta ~10 predicciones por segundo.
 * - Con wasm o cpu corre en el hilo de la interfaz y cada inferencia tarda
 *   mucho más: se predice de 1 a 3 veces por segundo, y la inferencia nunca
 *   ocupa más de 2/3 del hilo (tocar y desplazar siguen respondiendo).
 * - Mientras se enseña se va lo más rápido que se pueda sin ahogar la
 *   interfaz: cada cuadro es un ejemplo posible.
 * - El vigilante solo salta si una inferencia tarda muchísimo más de lo
 *   normal para ESE dispositivo, y nunca en el calentamiento.
 */

export type Backend = "webgl" | "wasm" | "cpu";

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Un backend es lento si no es WebGL o si una inferencia pasa de 250 ms */
export const esLento = (backend: Backend, mediaMs: number) => backend !== "webgl" || mediaMs > 250;

/** Milisegundos entre el inicio de una inferencia y el de la siguiente */
export function intervaloMs(backend: Backend, mediaMs: number, ensenando: boolean): number {
  if (!esLento(backend, mediaMs)) return acotar(mediaMs * 1.3, 100, 1000); // ~10 por segundo como mucho
  if (ensenando) return acotar(mediaMs * 1.5, 200, 2500);
  // Lento: de 1 a 3 predicciones por segundo. Si una inferencia pasa de
  // ~670 ms, baja de 1 por segundo para no ocupar más de 2/3 del hilo.
  return acotar(mediaMs * 1.5, 333, 2500);
}

/** Mínimo del vigilante: con wasm/cpu una inferencia normal ya puede tardar 1–2 s */
const MINIMO_VIGILANTE: Record<Backend, number> = { webgl: 5000, wasm: 15000, cpu: 20000 };

/**
 * Tiempo máximo que una inferencia puede tardar antes de darla por colgada:
 * 8 veces lo típico en este dispositivo, con un mínimo generoso por backend.
 * Sin medidas todavía (calentamiento, compilación de shaders o de wasm), no
 * hay límite: Infinity.
 */
export function limiteVigilanteMs(backend: Backend, mediaMs: number, muestras: number): number {
  if (muestras === 0) return Infinity;
  return Math.max(MINIMO_VIGILANTE[backend], mediaMs * 8);
}

/** Media móvil de la duración de las inferencias */
export const actualizarMedia = (media: number, muestras: number, ms: number) => (muestras === 0 ? ms : media * 0.8 + ms * 0.2);

/** Texto de la nota «va más lento», con la cadencia real redondeada a medio segundo */
export function textoCadencia(intervalo: number): string {
  // Menos de 0,75 s: «unas 3 veces por segundo» es más fiel que «cada ~0,5 s»
  if (intervalo < 750) return `unas ${Math.round(1000 / intervalo)} veces por segundo`;
  const s = Math.round(intervalo / 500) / 2;
  return `cada ~${s.toLocaleString("es")} s`;
}

export type Fallo = "colgado" | "error" | "memoria";

/** ¿El error parece de memoria? Solo entonces se habla de memoria. */
export function tipoDeError(e: unknown): Fallo {
  const texto = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /out of memory|could not allocate|allocation failed|\bOOM\b/i.test(texto)
    ? "memoria"
    : "error";
}
