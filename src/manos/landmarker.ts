/* Crear el Hand Landmarker de MediaPipe: común al Web Worker y al hilo
 * principal. GPU (WebGL2 dentro del wasm) y, si falla al crear o en la primera
 * inferencia, CPU. */
import type { HandLandmarker } from "@mediapipe/tasks-vision";

export type Delegado = "GPU" | "CPU";
export type Vision = typeof import("@mediapipe/tasks-vision");

export interface Creado {
  landmarker: HandLandmarker;
  delegado: Delegado;
  /** La primera inferencia (compila shaders o prepara el grafo), en ms */
  calentamientoMs: number;
}

export interface Pedido {
  urlCargador: string;
  urlWasm: string;
  modelo: Uint8Array;
  numManos: number;
  preferido: Delegado;
}

async function crearCon(vision: Vision, p: Pedido, delegado: Delegado, lienzo: () => HTMLCanvasElement | OffscreenCanvas): Promise<Creado> {
  const landmarker = await vision.HandLandmarker.createFromOptions(
    { wasmLoaderPath: p.urlCargador, wasmBinaryPath: p.urlWasm },
    {
      // Una copia: si la GPU falla, la CPU necesita el modelo intacto
      baseOptions: { modelAssetBuffer: p.modelo.slice(), delegate: delegado },
      runningMode: "VIDEO",
      numHands: p.numManos,
      minHandDetectionConfidence: 0.6,
      minHandPresenceConfidence: 0.6,
      minTrackingConfidence: 0.5,
    },
  );
  // Calentamiento con un cuadro vacío: si la GPU va a fallar, que sea aquí
  const c = lienzo();
  c.width = 64;
  c.height = 48;
  (c.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D).fillRect(0, 0, 64, 48);
  const t0 = performance.now();
  try {
    landmarker.detectForVideo(c, t0);
  } catch (e) {
    landmarker.close();
    throw e;
  }
  return { landmarker, delegado, calentamientoMs: Math.round(performance.now() - t0) };
}

export async function crearLandmarker(vision: Vision, p: Pedido, lienzo: () => HTMLCanvasElement | OffscreenCanvas): Promise<Creado> {
  if (p.preferido === "GPU") {
    try {
      return await crearCon(vision, p, "GPU", lienzo);
    } catch (e) {
      console.warn("[manos] la GPU no pudo con el detector; se usa la CPU", e);
    }
  }
  return crearCon(vision, p, "CPU", lienzo);
}

/** Lo que vuelve de una inferencia: solo los puntos (x, y, z normalizados al cuadro) */
export type ManosDetectadas = { x: number; y: number; z: number }[][];

export const soloPuntos = (manos: { x: number; y: number; z: number }[][]): ManosDetectadas =>
  manos.map((m) => m.map(({ x, y, z }) => ({ x, y, z })));
