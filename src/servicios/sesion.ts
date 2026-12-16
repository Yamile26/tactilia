/* TáctilIA · sesión anónima.
 *
 * Cada dispositivo entra con un usuario anónimo de Firebase Auth (sin nombre,
 * correo ni contraseña). Firebase lo recuerda en el navegador, así que la
 * misma persona conserva su uid entre visitas.
 *
 * Al entrar, asegura el documento users/{uid} en Firestore:
 *   { creadoEn, ultimaVisita, version }   (ningún dato personal)
 * Las reglas (firestore.rules) solo dejan a cada usuario crear y leer el
 * suyo, con exactamente esos campos.
 *
 * La sesión es funcional (guardará el progreso de los módulos); no depende
 * del consentimiento de métricas. Si falla, la app sigue funcionando.
 * App.tsx la inicia en cualquier ruta salvo /privacidad: visitar solo esa
 * página no crea un identificador.
 */
import { obtenerAuth, obtenerDb } from "./firebase";

export interface Sesion {
  uid: string;
  /** true si el documento users/{uid} se creó en esta visita */
  nuevo: boolean;
}

const VERSION_DOCUMENTO = 1;

let promesa: Promise<Sesion | null> | null = null;

/** La sesión que ya se está iniciando en esta visita, o null si no se pidió (no crea ninguna) */
export function sesionEnCurso(): Promise<Sesion | null> | null {
  return promesa;
}

/** Inicia (una sola vez) la sesión anónima y su documento; null sin Firebase o si falla */
export function iniciarSesion(): Promise<Sesion | null> {
  promesa ??= (async () => {
    const auth = await obtenerAuth();
    const db = await obtenerDb();
    if (!auth || !db) return null;
    const { signInAnonymously } = await import("firebase/auth");
    const { doc, getDoc, setDoc, updateDoc, serverTimestamp } = await import("firebase/firestore");

    // Espera a que Firebase recupere la sesión guardada antes de crear otra
    await auth.authStateReady();
    const usuario = auth.currentUser ?? (await signInAnonymously(auth)).user;

    const ref = doc(db, "users", usuario.uid);
    const existe = (await getDoc(ref)).exists();
    if (existe) {
      await updateDoc(ref, { ultimaVisita: serverTimestamp() });
    } else {
      await setDoc(ref, { creadoEn: serverTimestamp(), ultimaVisita: serverTimestamp(), version: VERSION_DOCUMENTO });
    }
    if (import.meta.env.DEV) {
      console.info(`[sesion] usuario anónimo ${usuario.uid} · documento users/${usuario.uid} ${existe ? "actualizado" : "creado"}`);
    }
    return { uid: usuario.uid, nuevo: !existe };
  })().catch((error) => {
    console.warn("[sesion] No se pudo iniciar la sesión anónima:", error?.code ?? error);
    promesa = null; // sin conexión al abrir: se reintenta la próxima vez que se necesite (p. ej. al enviar la opinión)
    return null;
  });
  return promesa;
}
