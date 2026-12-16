/* Estado de la misión guiada de un módulo: conecta el motor (./motor.ts) con
 * el estado real del módulo, las pistas por inactividad, lo que se recuerda
 * entre visitas y los eventos de uso. */
import { useCallback, useEffect, useRef, useState } from "react";
import { track, type IdModuloAnalytics } from "../servicios/analytics";
import {
  acierta,
  avanzar,
  estadoInicial,
  logroDe,
  mostrarPista,
  pasoPrediccion,
  terminada,
  tocaPista,
  type EstadoMision,
  type Mision,
  type RespuestaPrediccion,
} from "./motor";
import { guiaVista, marcarGuiaVista } from "./persistencia";

/**
 * guiada: la barra con el paso actual.
 * minimizada: «Explorar por mi cuenta»; queda «Seguir la guía» y los pasos se siguen marcando.
 * felicitando: terminó; la felicitación unos segundos y después libre.
 * libre: sin guía (la reabre «Ver la guía otra vez»).
 */
export type ModoMision = "guiada" | "minimizada" | "felicitando" | "libre";

const FELICITACION_MS = 8000;
/** Cada cuánto se mira si toca una pista (la espera real es la del motor: ~8 s) */
const REVISION_MS = 500;

export interface ControlMision<E> {
  modulo: IdModuloAnalytics;
  mision: Mision<E>;
  actual: E;
  modo: ModoMision;
  estado: EstadoMision;
  /** Se puede mostrar ahora (no hay intro ni quiz delante) */
  disponible: boolean;
  /** «Qué acaba de pasar» del último paso completado; `n` cambia con cada uno (la barra lo muestra unos segundos) */
  logro: { texto: string; n: number } | null;
  /** Lo respondido a «predice antes de ver» (null: aún no) */
  respuesta: RespuestaPrediccion | null;
  responder(opcion: string): void;
  /** «Seguir»: se leyó el resultado de la predicción */
  cerrarPrediccion(): void;
  saltar(): void;
  explorar(): void;
  reanudar(): void;
  /** «Ver la guía otra vez»: empieza de cero */
  reiniciar(): void;
  cerrar(): void;
}

export function useMision<E>(modulo: IdModuloAnalytics, mision: Mision<E>, actual: E, disponible: boolean): ControlMision<E> {
  const [modo, setModo] = useState<ModoMision>(() => (guiaVista(modulo) ? "libre" : "guiada"));
  const [estado, setEstado] = useState<EstadoMision>(estadoInicial);
  /** Cada «Ver la guía otra vez» empieza una vuelta nueva */
  const [vuelta, setVuelta] = useState(0);
  const [logro, setLogro] = useState<{ texto: string; n: number } | null>(null);
  const [respuesta, setRespuesta] = useState<RespuestaPrediccion | null>(null);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;
  const actualRef = useRef(actual);
  actualRef.current = actual;

  /** Estado del módulo al empezar esta vuelta de la guía (null: aún no empezó) */
  const inicio = useRef<E | null>(null);
  const desde = useRef(0);
  const enCurso = modo === "guiada" || modo === "minimizada";

  // Empieza cuando se ve por primera vez (tras la intro y el quiz)
  useEffect(() => {
    if (!enCurso || !disponible || inicio.current !== null) return;
    inicio.current = actualRef.current;
    desde.current = performance.now();
    marcarGuiaVista(modulo);
    track("guide_started", { module: modulo });
  }, [enCurso, disponible, modulo, vuelta]);

  // Avanza con el estado real del módulo, nunca por tiempo
  useEffect(() => {
    if (!enCurso || inicio.current === null) return;
    const { estado: nuevo, completados } = avanzar(mision, estadoRef.current, actual, inicio.current);
    if (!completados.length) return;
    for (const i of completados) track("guide_step_completed", { module: modulo, step: i + 1 });
    estadoRef.current = nuevo;
    setEstado(nuevo);
    const texto = logroDe(mision, completados);
    if (texto) setLogro((l) => ({ texto, n: (l?.n ?? 0) + 1 }));
    if (terminada(mision, nuevo)) {
      track("guide_completed", { module: modulo, seconds: Math.round((performance.now() - desde.current) / 1000) });
      setModo("felicitando");
    }
  });

  // ---------- Pistas por inactividad ----------
  const ultimaAccion = useRef(performance.now());
  const huella = JSON.stringify(actual);
  // Cualquier cambio del módulo o paso nuevo cuenta como acción
  useEffect(() => {
    ultimaAccion.current = performance.now();
  }, [huella, estado.paso]);
  useEffect(() => {
    const accion = () => (ultimaAccion.current = performance.now());
    document.addEventListener("pointerdown", accion, true);
    document.addEventListener("keydown", accion, true);
    return () => {
      document.removeEventListener("pointerdown", accion, true);
      document.removeEventListener("keydown", accion, true);
    };
  }, []);
  useEffect(() => {
    if (modo !== "guiada" || !disponible) return;
    // Al volver a verse (tras la intro, al reanudar), la cuenta empieza de nuevo
    ultimaAccion.current = performance.now();
    const id = window.setInterval(() => {
      const e = estadoRef.current;
      if (!tocaPista(mision, e, actualRef.current, performance.now() - ultimaAccion.current)) return;
      const nuevo = mostrarPista(e);
      estadoRef.current = nuevo;
      setEstado(nuevo);
      ultimaAccion.current = performance.now();
      track("guide_hint_shown", { module: modulo, step: e.paso + 1 });
    }, REVISION_MS);
    return () => clearInterval(id);
  }, [modo, disponible, mision, modulo]);

  // La felicitación se va sola (también tiene «Cerrar»)
  useEffect(() => {
    if (modo !== "felicitando" || !disponible) return;
    const id = window.setTimeout(() => setModo("libre"), FELICITACION_MS);
    return () => clearTimeout(id);
  }, [modo, disponible]);

  const pasoVisible = () => Math.min(estadoRef.current.paso, mision.pasos.length - 1) + 1;
  const saltar = useCallback(() => {
    track("guide_skipped", { module: modulo, step: pasoVisible(), exit_method: "skip" });
    setModo("libre");
  }, [modulo]);
  const explorar = useCallback(() => {
    track("guide_skipped", { module: modulo, step: pasoVisible(), exit_method: "explore" });
    setModo("minimizada");
  }, [modulo]);
  const reanudar = useCallback(() => setModo("guiada"), []);
  const reiniciar = useCallback(() => {
    inicio.current = null; // se vuelve a tomar al mostrarse
    const e = estadoInicial();
    estadoRef.current = e;
    setEstado(e);
    setLogro(null);
    setRespuesta(null);
    setVuelta((v) => v + 1);
    setModo("guiada");
  }, []);
  const cerrar = useCallback(() => setModo("libre"), []);

  // ---------- Predice antes de ver (sin nota: la respuesta solo va a las métricas) ----------
  const responder = useCallback(
    (opcion: string) => {
      track("prediction_answered", { module: modulo, step: pasoPrediccion(mision) + 1, correct: acierta(mision, opcion) });
      setRespuesta({ opcion, cerrada: false });
    },
    [modulo, mision],
  );
  const cerrarPrediccion = useCallback(() => setRespuesta((r) => (r ? { ...r, cerrada: true } : r)), []);

  return {
    modulo,
    mision,
    actual,
    modo,
    estado,
    disponible,
    logro,
    respuesta,
    responder,
    cerrarPrediccion,
    saltar,
    explorar,
    reanudar,
    reiniciar,
    cerrar,
  };
}
