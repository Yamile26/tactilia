/* TáctilIA · métricas de uso.
 *
 * track(evento, datos) es la única puerta: el resto de la app no conoce
 * Firebase. Analytics está APAGADO por defecto: no se carga ni deja cookies
 * hasta que la persona acepta en el aviso de consentimiento. Los eventos de
 * antes de aceptar se descartan (no se guardan para después). Si luego elige
 * «Ahora no», la recogida se desactiva al momento.
 *
 * Modo tester (?tester=1, ver ./tester.ts): propiedad de usuario tester="1"
 * y traffic_type="internal" en cada evento, para excluir las pruebas.
 *
 * Privacidad: la app la usan estudiantes. Nunca mandes nombres, correos,
 * textos escritos, fotos ni dibujos: solo qué se usó y cómo (ids de módulo,
 * conteos, tiempos, aciertos).
 */
import type { Analytics } from "firebase/analytics";
import { alCambiarConsentimiento, metricasAceptadas } from "./consentimiento";
import { analyticsConfigurado, obtenerApp } from "./firebase";
import { esTester } from "./tester";

/** Catálogo de eventos: el nombre y la forma de sus datos */
export interface EventosTactilIA {
  /** Se abrió un experimento desde la portada */
  modulo_abierto: { modulo: string };
  /** Se pausó o reanudó el fondo animado */
  fondo_pausado: { pausado: boolean };
  /** Se entró a un módulo */
  module_started: { module: IdModuloAnalytics };
  /** Resultado de pedir la cámara */
  camera_permission: { result: ResultadoCamara };
  /** Se aplicó un filtro listo */
  preset_used: { preset: string };
  /** Se completó la actividad del módulo. Convolución: editar la cuadrícula y usar un filtro listo.
   *  k-NN: dos clases con 5 ejemplos o más y una predicción vista.
   *  Recta: 5 puntos o más y la recta movida por la persona hasta un error cercano al mínimo.
   *  Descenso: la bolita llegó al fondo del valle simple, se salió del mapa con una tasa alta
   *  y terminó un recorrido en el paisaje de varios valles. */
  module_completed: { module: IdModuloAnalytics; seconds: number };
  /** k-NN: se añadió una clase con «Añadir clase» (classes: cuántas hay ahora) */
  class_added: { classes: number };
  /** k-NN: se soltó «Mantén pulsado para enseñar» (total: ejemplos guardados entre todas las clases) */
  examples_added: { total: number };
  /** k-NN: se cambió k (se envía tras 0,6 s sin cambios) */
  k_changed: { value: number };
  /** Se mostró la introducción de un módulo (sola la primera vez, o al reabrirla) */
  intro_viewed: { module: IdModuloAnalytics };
  /** Se cerró la introducción con «Entendido, empezar» o Escape (seconds: tiempo abierta) */
  intro_dismissed: { module: IdModuloAnalytics; seconds: number };
  /** Se reabrió con «Ver instrucciones» */
  intro_reopened: { module: IdModuloAnalytics };
  /** Quiz previo respondido (score: aciertos de total) */
  quiz_pre_score: { module: IdModuloAnalytics; score: number; total: number };
  /** Quiz final respondido, tras completar el módulo (seconds: lo que tardó en responderlo) */
  quiz_post_score: { module: IdModuloAnalytics; score: number; total: number; seconds: number };
  /** Se pulsó «Saltar» en el quiz previo */
  quiz_skipped: { module: IdModuloAnalytics };
  /** Se envió la valoración (el comentario nunca va a Analytics) */
  feedback_sent: { module: IdModuloAnalytics; rating: number };
  /** Se compartió (module: home en la portada; method: native, copy o whatsapp) */
  share_clicked: { module: IdModuloAnalytics | "home"; method: MetodoCompartir };
  /** La app se abrió desde un enlace con utm_source (p. ej. share) */
  app_open: { source: string };
  /** Recta: se pusieron puntos (total: cuántos hay; se envía tras 1,5 s sin poner más) */
  points_added: { total: number };
  /** Recta: se soltó la recta tras moverla (source: con qué; se envía tras 1,5 s sin moverla) */
  line_moved: { source: FuenteRecta };
  /** Recta: se pulsó «Ajuste óptimo» (points: cuántos puntos había) */
  best_fit_clicked: { points: number };
  /** Descenso: se soltó la bolita para que baje sola (source: palma abierta, botón o teclado) */
  ball_released: { level: NivelDescenso; learning_rate: number; source: FuenteSoltar };
  /** Descenso: se cambió la tasa de aprendizaje (se envía tras 1,5 s sin cambios) */
  learning_rate_changed: { value: number; source: FuenteTasa };
  /** Descenso: la bolita se salió del mapa (la tasa era demasiado alta) */
  diverged: { level: NivelDescenso; learning_rate: number; steps: number };
  /** Descenso: se cambió de nivel (1: valle simple, 2: varios valles) */
  level_changed: { level: NivelDescenso };
  /** Misión guiada: empezó (la primera visita, o con «Ver la guía otra vez») */
  guide_started: { module: IdModuloAnalytics };
  /** Misión guiada: se completó un paso (step: 1, 2, 3…), detectado por el estado del módulo */
  guide_step_completed: { module: IdModuloAnalytics; step: number };
  /** Misión guiada: apareció una pista por inactividad en ese paso (2 por paso como mucho) */
  guide_hint_shown: { module: IdModuloAnalytics; step: number };
  /** Misión guiada: se dejó en ese paso (exit_method: skip = «Saltar guía», explore = «Explorar por mi cuenta») */
  guide_skipped: { module: IdModuloAnalytics; step: number; exit_method: SalidaGuia };
  /** Misión guiada: se completaron todos los pasos (seconds: desde que empezó la guía) */
  guide_completed: { module: IdModuloAnalytics; seconds: number };
  /** «Predice antes de ver» respondida (step: el paso de la guía; correct: si eligió lo que pasa de verdad). No es nota */
  prediction_answered: { module: IdModuloAnalytics; step: number; correct: boolean };
  /** Se vio «Lo que descubriste» (la mitad en pantalla), antes del quiz final. Una vez por visita */
  recap_viewed: { module: IdModuloAnalytics };
}

/** Cómo se dejó la guía: «Saltar guía» o «Explorar por mi cuenta» (se puede seguir después) */
export type SalidaGuia = "skip" | "explore";

export type IdModuloAnalytics = "convolution" | "knn" | "linear_regression" | "gradient_descent";
/** Con qué se movió la recta: la mano, el dedo, o los controles (teclado y deslizadores) */
export type FuenteRecta = "hand" | "touch" | "controls";
/** Descenso: nivel del paisaje */
export type NivelDescenso = 1 | 2;
/** Descenso: con qué se soltó la bolita */
export type FuenteSoltar = "hand" | "button" | "keyboard";
/** Descenso: con qué se cambió la tasa (las dos manos o el control deslizante y sus botones) */
export type FuenteTasa = "hands" | "slider";
export type MetodoCompartir = "native" | "copy" | "whatsapp";
export type ResultadoCamara = "granted" | "denied" | "no_camera" | "unsupported" | "in_use" | "error";

export type NombreEvento = keyof EventosTactilIA;

let analytics: Analytics | null = null;
let iniciando: Promise<Analytics | null> | null = null;

function iniciar(): Promise<Analytics | null> {
  iniciando ??= (async () => {
    const app = await obtenerApp();
    if (!app) return null;
    const { initializeAnalytics, isSupported, setUserProperties } = await import("firebase/analytics");
    if (!(await isSupported())) return null;
    // Sin señales de Google ni personalización de anuncios: solo métricas de uso
    analytics = initializeAnalytics(app, {
      config: { allow_google_signals: false, allow_ad_personalization_signals: false },
    });
    // Explícito para todos ("0" o "1"): así se puede filtrar "tester = 0"
    setUserProperties(analytics, { tester: esTester() ? "1" : "0" });
    return analytics;
  })().catch((error) => {
    if (import.meta.env.DEV) console.warn("[analytics] No se pudo iniciar:", error);
    iniciando = null;
    return null;
  });
  return iniciando;
}

async function aplicarConsentimiento() {
  if (!analyticsConfigurado) return;
  if (metricasAceptadas()) {
    const a = analytics ?? (await iniciar());
    if (!a) return;
    const { setAnalyticsCollectionEnabled } = await import("firebase/analytics");
    setAnalyticsCollectionEnabled(a, true);
  } else if (analytics) {
    // Ya estaba activo y ahora dice «Ahora no»: se apaga sin recargar
    const { setAnalyticsCollectionEnabled } = await import("firebase/analytics");
    setAnalyticsCollectionEnabled(analytics, false);
  }
}

alCambiarConsentimiento(() => void aplicarConsentimiento());
void aplicarConsentimiento();

/** Registra un evento de uso si hay consentimiento. Nunca lanza errores ni bloquea. */
export function track<E extends NombreEvento>(evento: E, datos: EventosTactilIA[E]): void {
  const aceptadas = metricasAceptadas();
  // En desarrollo y en el build de pruebas (VITE_PRUEBAS=1), a la consola: así se verifican los eventos
  if (import.meta.env.DEV || import.meta.env.VITE_PRUEBAS === "1")
    console.debug(`[track] ${aceptadas ? "" : "(descartado: sin consentimiento) "}${evento}`, JSON.stringify(datos));
  if (!analyticsConfigurado || !aceptadas) return;
  void iniciar().then(async (a) => {
    if (!a || !metricasAceptadas()) return;
    const { logEvent } = await import("firebase/analytics");
    logEvent(a, evento as string, esTester() ? { ...datos, traffic_type: "internal" } : datos);
  });
}
