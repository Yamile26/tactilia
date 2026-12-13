/* Motor de «¿Qué ve la cámara?»: TensorFlow.js + MobileNet + k-NN.
 *
 * Todo esto se descarga solo al entrar al módulo (la portada no lo paga):
 *  - las bibliotecas van en el chunk «tf-*» (vite.config.ts) y los pesos en
 *    public/modelos/. Ninguno entra al precaché de la PWA: el service worker
 *    los guarda la primera vez que se usan, así que se descargan una sola vez.
 *  - los pesos se piden en paralelo con las bibliotecas y con progreso por
 *    bytes.
 * Backend: WebGL; si no hay, wasm (con SIMD si se puede) y, por último, cpu.
 * Para probar: ?backend=wasm o ?backend=cpu.
 * Nada sale del dispositivo: ni las imágenes ni los vectores.
 */
import type { KNNClassifier } from "@tensorflow-models/knn-classifier";
import type { MobileNet } from "@tensorflow-models/mobilenet";
import type * as TF from "@tensorflow/tfjs-core";

/** Si cambia el modelo, cambia la carpeta: el service worker la cachea para siempre */
export const URL_MODELO = "/modelos/mobilenet-v1-025-f16/model.json";

export type Backend = "webgl" | "wasm" | "cpu";
export type Tf = typeof TF;

export type FaseCarga = "bibliotecas" | "pesos" | "preparando";
export interface ProgresoCarga {
  fase: FaseCarga;
  /** 0 a 1, del total */
  fraccion: number;
  /** Bytes de pesos recibidos y totales */
  recibidos: number;
  total: number;
}

export type ErrorMotor = "descarga" | "sin_backend";

export class ErrorDeMotor extends Error {
  constructor(
    readonly tipo: ErrorMotor,
    causa?: unknown,
  ) {
    super(tipo, { cause: causa });
  }
}

export interface Bibliotecas {
  tf: Tf;
  mobilenet: typeof import("@tensorflow-models/mobilenet");
  knn: typeof import("@tensorflow-models/knn-classifier");
}

/** Artefactos del modelo en memoria: permiten rehacerlo sin red (al volver a la pestaña) */
export type Artefactos = TF.io.ModelArtifacts;

interface ManifiestoPeso {
  paths: string[];
  weights: TF.io.WeightsManifestEntry[];
}

const BYTES: Record<string, number> = { float32: 4, int32: 4, float16: 2, uint16: 2, uint8: 1, bool: 1 };

function bytesDe(w: TF.io.WeightsManifestEntry) {
  const n = w.shape.reduce((a, b) => a * b, 1);
  return n * BYTES[w.quantization?.dtype ?? w.dtype];
}

/** Lee una respuesta contando bytes. */
async function leer(r: Response, alLeer: (n: number) => void): Promise<Uint8Array> {
  if (!r.body) {
    const b = new Uint8Array(await r.arrayBuffer());
    alLeer(b.byteLength);
    return b;
  }
  const lector = r.body.getReader();
  const trozos: Uint8Array[] = [];
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    alLeer(value.byteLength);
  }
  const total = trozos.reduce((a, t) => a + t.byteLength, 0);
  const salida = new Uint8Array(total);
  let i = 0;
  for (const t of trozos) {
    salida.set(t, i);
    i += t.byteLength;
  }
  return salida;
}

async function pedir(url: string, senal?: AbortSignal) {
  const r = await fetch(url, { signal: senal });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r;
}

/** Descarga model.json y los pesos, sin TensorFlow (va en paralelo con las bibliotecas). */
export async function descargarModelo(
  url: string,
  alProgreso: (recibidos: number, total: number) => void,
  senal?: AbortSignal,
): Promise<Artefactos> {
  const json = await (await pedir(url, senal)).json();
  const grupos = json.weightsManifest as ManifiestoPeso[];
  const base = url.slice(0, url.lastIndexOf("/") + 1);
  const especificaciones = grupos.flatMap((g) => g.weights);
  const total = especificaciones.reduce((a, w) => a + bytesDe(w), 0);
  let recibidos = 0;
  alProgreso(0, total);
  const partes: Uint8Array[] = [];
  for (const ruta of grupos.flatMap((g) => g.paths)) {
    const r = await pedir(base + ruta, senal);
    partes.push(
      await leer(r, (n) => {
        recibidos += n;
        alProgreso(Math.min(recibidos, total), total);
      }),
    );
  }
  const largo = partes.reduce((a, p) => a + p.byteLength, 0);
  if (largo !== total) throw new Error(`Pesos incompletos: ${largo} de ${total} bytes`);
  const pesos = new Uint8Array(largo);
  let i = 0;
  for (const p of partes) {
    pesos.set(p, i);
    i += p.byteLength;
  }
  return {
    modelTopology: json.modelTopology,
    format: json.format,
    generatedBy: json.generatedBy,
    convertedBy: json.convertedBy,
    signature: json.signature,
    userDefinedMetadata: json.userDefinedMetadata,
    modelInitializer: json.modelInitializer,
    weightSpecs: especificaciones,
    weightData: pesos.buffer,
  };
}

let bibliotecas: Promise<Bibliotecas> | null = null;

/** Importa TensorFlow.js, MobileNet y k-NN (una sola vez por visita a la app). */
export function importarBibliotecas(): Promise<Bibliotecas> {
  bibliotecas ??= Promise.all([
    import("@tensorflow/tfjs-core"),
    import("@tensorflow-models/mobilenet"),
    import("@tensorflow-models/knn-classifier"),
    import("@tensorflow/tfjs-backend-webgl"),
    import("@tensorflow/tfjs-backend-cpu"),
  ])
    .then(([tf, mobilenet, knn]) => ({ tf, mobilenet, knn }))
    .catch((e) => {
      bibliotecas = null; // que «Reintentar» lo pida de nuevo
      throw e;
    });
  return bibliotecas;
}

function backendPedido(): Backend | null {
  const b = new URLSearchParams(location.search).get("backend");
  return b === "webgl" || b === "wasm" || b === "cpu" ? b : null;
}

async function prepararWasm(tf: Tf) {
  const [{ setWasmPaths }, simple, simd, hilos] = await Promise.all([
    import("@tensorflow/tfjs-backend-wasm"),
    import("@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm.wasm?url"),
    import("@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-simd.wasm?url"),
    import("@tensorflow/tfjs-backend-wasm/dist/tfjs-backend-wasm-threaded-simd.wasm?url"),
  ]);
  // Los binarios salen de nuestro dominio (con hash), no de un CDN. Los hilos
  // necesitan aislamiento entre orígenes, que la app no tiene: no se usan.
  if (tf.getBackend() !== "wasm") {
    setWasmPaths({
      "tfjs-backend-wasm.wasm": simple.default,
      "tfjs-backend-wasm-simd.wasm": simd.default,
      "tfjs-backend-wasm-threaded-simd.wasm": hilos.default,
    });
  }
}

/** Elige backend: WebGL, wasm o cpu, el primero que funcione (sin los `excluidos`, que ya fallaron). */
export async function elegirBackend(tf: Tf, excluidos: readonly Backend[] = []): Promise<Backend> {
  const pedido = backendPedido();
  const orden: Backend[] = (pedido ? [pedido] : (["webgl", "wasm", "cpu"] as Backend[])).filter((b) => !excluidos.includes(b));
  for (const b of orden) {
    try {
      if (b === "wasm") await prepararWasm(tf);
      if (await tf.setBackend(b)) {
        await tf.ready();
        return b;
      }
    } catch (e) {
      if (import.meta.env.DEV) console.warn(`[motor] backend ${b} no disponible`, e);
    }
  }
  throw new ErrorDeMotor("sin_backend");
}

export interface Modelo {
  mobilenet: MobileNet;
  liberar(): void;
}

/** Crea MobileNet desde los artefactos en memoria y lo calienta (compila los shaders). */
export async function crearModelo(libs: Bibliotecas, artefactos: Artefactos): Promise<Modelo> {
  const mobilenet = await libs.mobilenet.load({
    version: 1,
    alpha: 0.25,
    modelUrl: libs.tf.io.fromMemory(artefactos),
    inputRange: [0, 1],
  });
  // Primera inferencia con el vector (la de load() solo calienta la salida de clases)
  const t = libs.tf.tidy(() => mobilenet.infer(libs.tf.zeros([224, 224, 3]) as TF.Tensor3D, true));
  await t.data();
  t.dispose();
  return {
    mobilenet,
    liberar() {
      // MobileNet no expone dispose(): su GraphModel sí
      (mobilenet as unknown as { model?: { dispose(): void } }).model?.dispose();
    },
  };
}

export type Clasificador = KNNClassifier;
