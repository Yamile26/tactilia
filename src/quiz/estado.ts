/* Qué pasó con el quiz previo de cada módulo, recordado entre visitas (si
 * hay localStorage; si no, se vuelve a ofrecer en cada visita). */
import type { IdModuloAnalytics } from "../servicios/analytics";
import { guardarLocal, leerLocal } from "../servicios/almacen";

export type ResultadoPrevio = { score: number; total: number } | "saltado";

const clave = (m: IdModuloAnalytics) => `tactilia-quiz-pre-${m}`;

export function leerPrevio(m: IdModuloAnalytics): ResultadoPrevio | null {
  const v = leerLocal(clave(m));
  if (v === "saltado") return "saltado";
  try {
    const o = v ? JSON.parse(v) : null;
    return o && Number.isInteger(o.score) && Number.isInteger(o.total) ? { score: o.score, total: o.total } : null;
  } catch {
    return null;
  }
}

export function guardarPrevio(m: IdModuloAnalytics, r: ResultadoPrevio): void {
  guardarLocal(clave(m), r === "saltado" ? r : JSON.stringify(r));
}
