/* TáctilIA · motor de las misiones guiadas (sin React: se prueba con node --test).
 *
 * Una misión es una lista de pasos. Cada paso sabe, mirando el estado real
 * del módulo, si ya se hizo (`hecho`). El motor avanza solo, en orden: si la
 * persona hizo antes la acción de un paso posterior, ese paso se marca en
 * cuanto le toca. Nunca avanza por tiempo.
 *
 * El tiempo solo se usa para las pistas: si pasan ~8 s sin acción en un paso,
 * se ofrece una pista más concreta. Como mucho 2 por paso, sin repetir.
 */

/** Gestos o acciones con mini demostración animada */
export type Demo = "tocar" | "mantener" | "deslizar" | "arrastrar" | "pellizco" | "palma";

export interface PasoMision<E> {
  /** Identificador estable (para los textos y las pruebas) */
  id: string;
  /** La idea con un ejemplo cotidiano; el nombre técnico, al final y entre paréntesis */
  idea?: string;
  /** Lo que hay que hacer ahora: una sola instrucción */
  texto: string;
  /** Selector CSS del control que hay que usar: se resalta */
  objetivo?: string;
  /** Mini demostración del gesto, si es nuevo */
  demo?: Demo;
  /** Pistas por inactividad, de menos a más concretas (2 como mucho) */
  pistas: readonly string[];
  /** ¿Se hizo? `inicio` es el estado del módulo cuando empezó la guía */
  hecho(actual: E, inicio: E): boolean;
  /** Si ahora no se puede hacer (sin cámara, cargando…), qué decir en su lugar */
  espera?(actual: E): string | null;
}

export interface Mision<E> {
  pasos: readonly PasoMision<E>[];
  /** Felicitación corta al terminar */
  final: string;
}

export interface EstadoMision {
  /** Paso actual (índice); igual a pasos.length al terminar */
  paso: number;
  /** Pistas ya mostradas en el paso actual */
  pistas: number;
}

export const MAX_PISTAS = 2;
export const INACTIVIDAD_MS = 8000;

export const estadoInicial = (): EstadoMision => ({ paso: 0, pistas: 0 });

export const terminada = <E>(m: Mision<E>, e: EstadoMision) => e.paso >= m.pasos.length;

/**
 * Avanza todos los pasos que ya están hechos, en orden. Devuelve el estado
 * nuevo y los índices de los pasos completados ahora (vacío si no cambió).
 */
export function avanzar<E>(m: Mision<E>, e: EstadoMision, actual: E, inicio: E): { estado: EstadoMision; completados: number[] } {
  const completados: number[] = [];
  let paso = e.paso;
  while (paso < m.pasos.length && m.pasos[paso].hecho(actual, inicio)) completados.push(paso++);
  if (!completados.length) return { estado: e, completados };
  return { estado: { paso, pistas: 0 }, completados };
}

/** Lo que se pide en el paso actual: la espera (si no se puede ahora) o la instrucción */
export function esperaActual<E>(m: Mision<E>, e: EstadoMision, actual: E): string | null {
  return m.pasos[e.paso]?.espera?.(actual) ?? null;
}

/**
 * ¿Toca mostrar una pista? Sí si lleva `msSinAccion` ≥ umbral sin hacer nada,
 * quedan pistas por mostrar en este paso y no está esperando (sin cámara,
 * cargando): entonces la pista no ayudaría.
 */
export function tocaPista<E>(m: Mision<E>, e: EstadoMision, actual: E, msSinAccion: number, umbral = INACTIVIDAD_MS): boolean {
  const p = m.pasos[e.paso];
  if (!p || msSinAccion < umbral) return false;
  if (e.pistas >= Math.min(MAX_PISTAS, p.pistas.length)) return false;
  return !esperaActual(m, e, actual);
}

/** Marca una pista más como mostrada (la siguiente, nunca una repetida) */
export const mostrarPista = (e: EstadoMision): EstadoMision => ({ ...e, pistas: e.pistas + 1 });

/** La pista visible ahora (la última mostrada), o null */
export function pistaActual<E>(m: Mision<E>, e: EstadoMision): string | null {
  const p = m.pasos[e.paso];
  return p && e.pistas > 0 ? (p.pistas[Math.min(e.pistas, p.pistas.length) - 1] ?? null) : null;
}

/** Todos los textos de una misión, para revisarlos (docs/guia-textos.md y su prueba) */
export function textosDe<E>(m: Mision<E>, estadosDeEspera: E[] = []): string[] {
  const t: string[] = [];
  for (const p of m.pasos) {
    if (p.idea) t.push(p.idea);
    t.push(p.texto, ...p.pistas);
    for (const s of estadosDeEspera) {
      const x = p.espera?.(s);
      if (x) t.push(x);
    }
  }
  t.push(m.final);
  return [...new Set(t)];
}

/** Palabras de la frase más larga (las frases se cortan en . ! ? y :) */
export function palabrasFraseMasLarga(texto: string): number {
  return Math.max(
    0,
    ...texto
      .split(/[.!?:]+(?=\s|$)/)
      .map((f) => f.replace(/[«»()¡¿,;—]/g, " ").trim())
      .filter(Boolean)
      .map((f) => f.split(/\s+/).length),
  );
}
