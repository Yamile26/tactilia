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
export type Demo = "tocar" | "mantener" | "deslizar" | "arrastrar" | "pellizco" | "palma" | "lienzo";

/** Lo que puede cambiar de un paso según el estado (p. ej., con la cámara o con el dedo) */
export interface VariantePaso {
  texto?: string;
  demo?: Demo;
  objetivo?: string;
  pistas?: readonly string[];
}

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
  /** Otra instrucción, demo, control o pistas según el estado (con la mano en vez del dedo) */
  segun?(actual: E): VariantePaso | null;
  /** «Qué acaba de pasar»: al completarse, une la acción con la idea (causa y efecto) */
  logro?: string;
  /** «Predice antes de ver»: una pregunta en este paso (uno por misión como mucho) */
  prediccion?: Prediccion<E>;
}

/** Una opción de la predicción: un botón */
export interface OpcionPrediccion {
  id: string;
  texto: string;
}

/**
 * Pregunta de «predice antes de ver». No es un quiz: no da nota ni penaliza.
 * Lo que pasa es una regla del algoritmo (siempre igual): por eso `correcta`
 * es fija; `resultado` lo muestra con el estado real del módulo.
 */
export interface Prediccion<E> {
  pregunta: string;
  /** 2 o 3 opciones */
  opciones: readonly OpcionPrediccion[];
  correcta: string;
  /** Tras responder, mientras el resultado aún no se ve: qué hacer para verlo */
  esperando: string;
  /** Lo que pasó de verdad, leído del módulo (null: todavía no se ve) */
  resultado(actual: E): string | null;
  /** Una frase que explica el resultado */
  explicacion: string;
}

/** Pantalla «Lo que descubriste», justo antes del quiz final */
export interface Resumen {
  /** 3 puntos cortos */
  puntos: readonly [string, string, string];
  /** Dónde se usa en la vida real (una frase) */
  vidaReal: string;
  /** La idea central en una sola frase */
  idea: string;
}

/** Cómo se ve el paso ahora: la instrucción, la demo, el control y las pistas que tocan */
export interface VistaPaso {
  idea?: string;
  texto: string;
  demo?: Demo;
  objetivo?: string;
  pistas: readonly string[];
}

export interface Mision<E> {
  pasos: readonly PasoMision<E>[];
  /** Felicitación corta al terminar */
  final: string;
  /** Para qué sirve, con un ejemplo real: va en la intro y como idea del primer paso */
  proposito?: string;
  /** Analogía cotidiana del concepto central; el nombre técnico al final, entre paréntesis */
  analogia?: string;
  resumen?: Resumen;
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

/** El paso `i` tal como se ve con el estado `actual` (con su variante, si la hay) */
export function vistaPaso<E>(m: Mision<E>, i: number, actual: E): VistaPaso {
  const p = m.pasos[Math.min(i, m.pasos.length - 1)];
  const v = p.segun?.(actual) ?? {};
  return {
    // El primer paso dice para qué sirve todo (el propósito), si la misión lo tiene
    idea: p === m.pasos[0] && m.proposito ? m.proposito : p.idea,
    texto: v.texto ?? p.texto,
    demo: v.demo ?? p.demo,
    objetivo: v.objetivo ?? p.objetivo,
    pistas: v.pistas ?? p.pistas,
  };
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
  if (!m.pasos[e.paso] || msSinAccion < umbral) return false;
  if (e.pistas >= Math.min(MAX_PISTAS, vistaPaso(m, e.paso, actual).pistas.length)) return false;
  return !esperaActual(m, e, actual);
}

/** Marca una pista más como mostrada (la siguiente, nunca una repetida) */
export const mostrarPista = (e: EstadoMision): EstadoMision => ({ ...e, pistas: e.pistas + 1 });

/** La pista visible ahora (la última mostrada), o null */
export function pistaActual<E>(m: Mision<E>, e: EstadoMision, actual: E): string | null {
  if (!m.pasos[e.paso] || e.pistas <= 0) return null;
  const { pistas } = vistaPaso(m, e.paso, actual);
  return pistas[Math.min(e.pistas, pistas.length) - 1] ?? null;
}

// ---------- Capa de sentido: qué acaba de pasar y «predice antes de ver» ----------

/** «Qué acaba de pasar» de los pasos recién completados: el del último que lo tenga */
export function logroDe<E>(m: Mision<E>, completados: readonly number[]): string | null {
  for (let i = completados.length - 1; i >= 0; i--) {
    const l = m.pasos[completados[i]]?.logro;
    if (l) return l;
  }
  return null;
}

/** Índice del paso con la pregunta de predicción (-1: la misión no tiene) */
export const pasoPrediccion = <E>(m: Mision<E>) => m.pasos.findIndex((p) => p.prediccion);

/** Lo que se respondió a la predicción; `cerrada`: ya se leyó el resultado («Seguir») */
export interface RespuestaPrediccion {
  opcion: string;
  cerrada: boolean;
}

/**
 * Qué se ve de la predicción:
 * - «pregunta» en su paso, antes de responder (si se hace el paso sin responder, ya no se pregunta: se vio);
 * - «resultado» tras responder, en su paso y el siguiente, hasta «Seguir» (o hasta completar el siguiente);
 * - null en otro caso.
 */
export function vistaPrediccion<E>(m: Mision<E>, e: EstadoMision, r: RespuestaPrediccion | null): "pregunta" | "resultado" | null {
  const i = pasoPrediccion(m);
  if (i < 0) return null;
  if (!r) return e.paso === i ? "pregunta" : null;
  return !r.cerrada && e.paso >= i && e.paso <= i + 1 ? "resultado" : null;
}

/** ¿La opción elegida es lo que pasa de verdad? (Solo para métricas: en pantalla no hay nota) */
export function acierta<E>(m: Mision<E>, opcion: string): boolean {
  return m.pasos[pasoPrediccion(m)]?.prediccion?.correcta === opcion;
}

/** Textos de la capa de sentido (frases de ~15 palabras como mucho), para revisarlos */
export function textosSentido<E>(m: Mision<E>): string[] {
  const t: string[] = [];
  if (m.proposito) t.push(m.proposito);
  if (m.analogia) t.push(m.analogia);
  for (const p of m.pasos) {
    if (p.logro) t.push(p.logro);
    const q = p.prediccion;
    if (q) t.push(q.pregunta, ...q.opciones.map((o) => o.texto), q.esperando, q.explicacion);
  }
  if (m.resumen) t.push(...m.resumen.puntos, m.resumen.vidaReal, m.resumen.idea);
  return [...new Set(t)];
}

/**
 * Todos los textos de una misión, para revisarlos (docs/guia-textos.md y su
 * prueba). `muestras`: estados con los que se ven las esperas y las variantes.
 */
export function textosDe<E>(m: Mision<E>, muestras: E[] = []): string[] {
  const t: string[] = [];
  for (const p of m.pasos) {
    if (p.idea) t.push(p.idea);
    t.push(p.texto, ...p.pistas);
    for (const s of muestras) {
      const x = p.espera?.(s);
      if (x) t.push(x);
      const v = p.segun?.(s);
      if (v?.texto) t.push(v.texto);
      if (v?.pistas) t.push(...v.pistas);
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
