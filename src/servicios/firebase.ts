/* TáctilIA · Firebase.
 *
 * Lee la configuración de las variables VITE_FIREBASE_* (ver .env.example).
 * Sin configuración, Firebase no se carga ni se inicializa: la app funciona
 * igual y obtenerApp() devuelve null.
 *
 * El SDK se importa bajo demanda (import dinámico): no pesa en la carga
 * inicial de la portada.
 */
import type { FirebaseApp, FirebaseOptions } from "firebase/app";

const env = import.meta.env;

const config: FirebaseOptions = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
  measurementId: env.VITE_FIREBASE_MEASUREMENT_ID || undefined,
};

/** Lo mínimo para inicializar la app web */
const OBLIGATORIAS = ["apiKey", "authDomain", "projectId", "appId"] as const;

export const firebaseConfigurado = OBLIGATORIAS.every((k) => Boolean(config[k]));

/** true si además hay ID de medición (Google Analytics) */
export const analyticsConfigurado = firebaseConfigurado && Boolean(config.measurementId);

let promesa: Promise<FirebaseApp | null> | null = null;

/** La app de Firebase, inicializada una sola vez; null si no hay configuración */
export function obtenerApp(): Promise<FirebaseApp | null> {
  if (!firebaseConfigurado) return Promise.resolve(null);
  promesa ??= import("firebase/app").then(({ initializeApp, getApps, getApp }) =>
    getApps().length ? getApp() : initializeApp(config),
  );
  return promesa;
}

/** Autenticación (se carga bajo demanda) */
export async function obtenerAuth() {
  const app = await obtenerApp();
  if (!app) return null;
  const { getAuth } = await import("firebase/auth");
  return getAuth(app);
}

/** Firestore (se carga bajo demanda) */
export async function obtenerDb() {
  const app = await obtenerApp();
  if (!app) return null;
  const { getFirestore } = await import("firebase/firestore");
  return getFirestore(app);
}

if (import.meta.env.DEV && !firebaseConfigurado) {
  console.info("[firebase] Sin configuración (VITE_FIREBASE_*): Firebase y las métricas están apagados.");
}
