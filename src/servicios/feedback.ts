/* TáctilIA · opinión sobre un módulo («¿Qué tal estuvo?»).
 *
 * Se guarda en Firestore, feedback/{id}, SOLO cuando la persona pulsa
 * «Enviar»: es un envío voluntario y no depende del consentimiento de
 * métricas. Documento (ver firestore.rules):
 *   { uid, modulo, rating (1–5), comentario? (≤ 500), creadoEn (servidor), version: 1 }
 *
 * El id lo elige el cliente una vez por formulario: reintentar no duplica
 * (si el primer intento sigue en cola, se espera ese mismo; las reglas no
 * permiten sobrescribir un documento que ya existe). */
import type { IdModuloAnalytics } from "./analytics";
import { firebaseConfigurado, obtenerDb } from "./firebase";
import { documentoFeedback } from "./documentoFeedback";
import { iniciarSesion } from "./sesion";

export { MAX_COMENTARIO, nuevoIdFeedback } from "./documentoFeedback";

/** Módulos que firestore.rules acepta en feedback/{id}. Los demás no muestran
 *  «¿Qué tal estuvo?» hasta que se publiquen unas reglas que los incluyan. */
export const OPINION_ACEPTADA: readonly IdModuloAnalytics[] = ["convolution", "knn", "linear_regression", "gradient_descent"];

const VERSION = 1;
/** Sin respuesta en este tiempo, se avisa (el envío puede seguir en cola) */
const LIMITE_MS = 12_000;

export interface DatosFeedback {
  modulo: IdModuloAnalytics;
  rating: number;
  comentario: string;
}

export type MotivoFallo = "sin_conexion" | "sin_servicio" | "rechazado" | "tiempo";

export class ErrorFeedback extends Error {
  constructor(readonly motivo: MotivoFallo) {
    super(motivo);
  }
}

declare global {
  interface Window {
    /** Solo en el build de pruebas (VITE_PRUEBAS=1): sustituye a Firestore */
    __feedbackPrueba?: (doc: Record<string, unknown>) => Promise<void>;
  }
}

const envios = new Map<string, Promise<void>>();

export function enviarFeedback(id: string, datos: DatosFeedback): Promise<void> {
  if (!navigator.onLine) return Promise.reject(new ErrorFeedback("sin_conexion"));
  let envio = envios.get(id);
  if (!envio) {
    envio = escribir(id, documentoFeedback(datos));
    envios.set(id, envio);
    envio.catch(() => envios.delete(id)); // si falló, el próximo intento escribe de nuevo
  }
  return new Promise<void>((ok, mal) => {
    const t = setTimeout(() => mal(new ErrorFeedback("tiempo")), LIMITE_MS);
    envio.then(
      () => (clearTimeout(t), ok()),
      (e) => (clearTimeout(t), mal(e)),
    );
  });
}

async function escribir(id: string, doc: ReturnType<typeof documentoFeedback>): Promise<void> {
  if (import.meta.env.VITE_PRUEBAS === "1" && window.__feedbackPrueba) {
    return window.__feedbackPrueba({ id, ...doc, version: VERSION });
  }
  if (!firebaseConfigurado) throw new ErrorFeedback("sin_servicio");
  const sesion = await iniciarSesion();
  const db = await obtenerDb();
  if (!sesion || !db) throw new ErrorFeedback(navigator.onLine ? "sin_servicio" : "sin_conexion");
  const { doc: ref, setDoc, serverTimestamp } = await import("firebase/firestore");
  try {
    await setDoc(ref(db, "feedback", id), { uid: sesion.uid, ...doc, creadoEn: serverTimestamp(), version: VERSION });
  } catch (e) {
    const codigo = (e as { code?: string }).code;
    console.error("[feedback] no se pudo guardar", e);
    throw new ErrorFeedback(codigo === "permission-denied" ? "rechazado" : codigo === "unavailable" ? "sin_conexion" : "sin_servicio");
  }
}
