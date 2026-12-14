/* Web Worker del detector de manos: la inferencia corre aquí y no ocupa el
 * hilo de la interfaz. Recibe cuadros ya reducidos (ImageBitmap) y devuelve
 * solo los 21 puntos de cada mano. Nada sale del dispositivo.
 *
 * Mensajes (protocolo en ./motor.ts):
 *   crear   → listo | error
 *   cuadro  → resultado | fallo
 *   manos   (cambia cuántas manos busca)
 *   cerrar  (luego el hilo principal lo termina)
 */
import * as vision from "@mediapipe/tasks-vision";
import { crearLandmarker, soloPuntos, type Creado } from "./landmarker";
import type { AlHilo, AlTrabajador } from "./motor";

let actual: Creado | null = null;
// Con los tipos del DOM (no los de WebWorker), postMessage de un worker se escribe así
const responder = (m: AlHilo) => (self as unknown as Worker).postMessage(m);

self.addEventListener("message", async (e: MessageEvent<AlTrabajador>) => {
  const m = e.data;
  if (m.tipo === "crear") {
    try {
      actual = await crearLandmarker(vision, m.pedido, () => new OffscreenCanvas(64, 48));
      responder({ tipo: "listo", delegado: actual.delegado, calentamientoMs: actual.calentamientoMs });
    } catch (err) {
      responder({ tipo: "error", mensaje: String(err) });
    }
  } else if (m.tipo === "cuadro") {
    const imagen = m.imagen;
    if (!actual) {
      imagen.close();
      return responder({ tipo: "fallo", id: m.id, mensaje: "sin detector" });
    }
    const t0 = performance.now();
    try {
      const r = actual.landmarker.detectForVideo(imagen, m.ts);
      responder({ tipo: "resultado", id: m.id, manos: soloPuntos(r.landmarks), ms: performance.now() - t0 });
    } catch (err) {
      responder({ tipo: "fallo", id: m.id, mensaje: String(err) });
    } finally {
      imagen.close();
    }
  } else if (m.tipo === "manos") {
    void actual?.landmarker.setOptions({ numHands: m.numManos });
  } else if (m.tipo === "cerrar") {
    actual?.landmarker.close();
    actual = null;
  }
});
