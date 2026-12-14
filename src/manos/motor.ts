/* El motor del detector de manos (MediaPipe Hand Landmarker), en diferido.
 *
 * Dónde corre:
 *  - «trabajador» (lo normal): en un Web Worker. El hilo principal solo
 *    reduce el cuadro (createImageBitmap, fuera del hilo) y lo pasa; la
 *    interfaz no se frena aunque la inferencia tarde.
 *  - «hilo»: en el hilo principal, si no hay OffscreenCanvas (Safari anterior
 *    a la 16.4) o con ?hilo=principal para comparar.
 *
 * Descarga: nada hasta que alguien elige usar la mano. El modelo y el wasm
 * salen de /modelos/ en nuestro dominio (recursos.ts), en paralelo y con
 * progreso por bytes. El wasm se pasa como blob: una sola descarga aunque no
 * haya service worker. Los bytes quedan en memoria mientras el módulo está
 * abierto (al volver a la pestaña se rehace sin red); liberarArchivos() los
 * suelta al salir.
 *
 * Delegado: GPU y, si falla, CPU (landmarker.ts). Para probar: ?delegado=cpu.
 * Nada sale del dispositivo: ni el video ni los puntos de la mano.
 */
import { crearLandmarker, type Delegado, type ManosDetectadas, type Pedido, type Vision } from "./landmarker";
import { MODELO, URL_MODELO, urlWasm, WASM, type VarianteWasm } from "./recursos";

export type { Delegado } from "./landmarker";
export type ModoMotor = "trabajador" | "hilo";

/** Mensajes con el worker */
export type AlTrabajador =
  | { tipo: "crear"; pedido: Pedido }
  | { tipo: "cuadro"; id: number; imagen: ImageBitmap; ts: number }
  | { tipo: "manos"; numManos: number }
  | { tipo: "cerrar" };
export type AlHilo =
  | { tipo: "listo"; delegado: Delegado; calentamientoMs: number }
  | { tipo: "error"; mensaje: string }
  | { tipo: "resultado"; id: number; manos: ManosDetectadas; ms: number }
  | { tipo: "fallo"; id: number; mensaje: string };

/** Safari anterior a la 17 tiene OffscreenCanvas, pero MediaPipe no lo usa ahí (sin WebGL en él) y en un worker no hay otro lienzo */
function safariViejo(ua = navigator.userAgent): boolean {
  if (!ua.includes("Safari") || ua.includes("Chrome") || ua.includes("Android")) return false;
  const v = /Version\/(\d+)/.exec(ua);
  return !v || Number(v[1]) < 17;
}

export function modoMotor(): ModoMotor {
  if (new URLSearchParams(location.search).get("hilo") === "principal") return "hilo";
  const puede = typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined" && typeof createImageBitmap === "function";
  return puede && !safariViejo() ? "trabajador" : "hilo";
}

export function delegadoPedido(): Delegado {
  return new URLSearchParams(location.search).get("delegado")?.toLowerCase() === "cpu" ? "CPU" : "GPU";
}

const VARIANTE: Record<ModoMotor, VarianteWasm> = { trabajador: "modulo", hilo: "clasico" };

// ---------- Descarga ----------

export interface ProgresoManos {
  recibidos: number;
  total: number;
}

export interface Archivos {
  modo: ModoMotor;
  modelo: Uint8Array;
  urlWasm: string;
  /** Solo en el hilo principal: la biblioteca (en el worker va dentro de él) */
  vision: Vision | null;
}

export class ErrorDescarga extends Error {}

let archivos: Archivos | null = null;
let descargando: Promise<Archivos> | null = null;
let oyenteProgreso: (p: ProgresoManos) => void = () => {};

async function leer(url: string, alLeer: (n: number) => void): Promise<Uint8Array> {
  const r = await fetch(url);
  if (!r.ok) throw new ErrorDescarga(`${url}: HTTP ${r.status}`);
  if (!r.body) {
    const b = new Uint8Array(await r.arrayBuffer());
    alLeer(b.byteLength);
    return b;
  }
  const lector = r.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    total += value.byteLength;
    alLeer(value.byteLength);
  }
  const salida = new Uint8Array(total);
  let i = 0;
  for (const t of trozos) {
    salida.set(t, i);
    i += t.byteLength;
  }
  return salida;
}

/** Descarga (una vez por visita al módulo) el modelo y el wasm. El total son
 *  los bytes sin comprimir: así el progreso no depende de gzip. */
export function descargarArchivos(modo: ModoMotor, alProgreso: (p: ProgresoManos) => void): Promise<Archivos> {
  if (archivos?.modo === modo) {
    alProgreso({ recibidos: 1, total: 1 });
    return Promise.resolve(archivos);
  }
  // Si la descarga ya estaba en marcha (se ocultó la pestaña y se volvió), el progreso va al oyente nuevo
  oyenteProgreso = alProgreso;
  if (descargando) return descargando;
  const variante = VARIANTE[modo];
  const total = MODELO.bytes + WASM[variante].bytesBinario;
  let recibidos = 0;
  const sumar = (n: number) => {
    recibidos += n;
    oyenteProgreso({ recibidos: Math.min(recibidos, total), total });
  };
  descargando = Promise.all([
    modo === "hilo" ? import("@mediapipe/tasks-vision") : Promise.resolve(null),
    leer(URL_MODELO, sumar),
    leer(urlWasm(variante, "binario"), sumar),
  ]).then(
    ([vision, modelo, wasm]) => {
      const url = URL.createObjectURL(new Blob([wasm as BlobPart], { type: "application/wasm" }));
      archivos = { modo, modelo, urlWasm: url, vision };
      descargando = null;
      return archivos;
    },
    (e) => {
      descargando = null;
      throw e instanceof ErrorDescarga ? e : new ErrorDescarga(String(e), { cause: e });
    },
  );
  return descargando;
}

/** Al salir del módulo: suelta el modelo y el wasm de la memoria */
export function liberarArchivos() {
  if (archivos) URL.revokeObjectURL(archivos.urlWasm);
  archivos = null;
}

// ---------- Motor ----------

export interface Motor {
  modo: ModoMotor;
  delegado: Delegado;
  calentamientoMs: number;
  /** Reduce el cuadro actual del video a ancho × alto y busca manos */
  detectar(video: HTMLVideoElement, ancho: number, alto: number, ts: number): Promise<{ manos: ManosDetectadas; ms: number }>;
  fijarManos(n: number): void;
  cerrar(): void;
}

function pedido(a: Archivos, numManos: number, preferido: Delegado): Pedido {
  const v = VARIANTE[a.modo];
  // El cargador va con dirección absoluta: el worker no resuelve rutas relativas a la página
  return { urlCargador: new URL(urlWasm(v, "cargador"), location.href).href, urlWasm: a.urlWasm, modelo: a.modelo, numManos, preferido };
}

function motorEnHilo(a: Archivos, numManos: number, preferido: Delegado): Promise<Motor> {
  const lienzo = document.createElement("canvas");
  const ctx = lienzo.getContext("2d", { alpha: false })!;
  return crearLandmarker(a.vision!, pedido(a, numManos, preferido), () => document.createElement("canvas")).then((c) => ({
    modo: "hilo",
    delegado: c.delegado,
    calentamientoMs: c.calentamientoMs,
    detectar(video, ancho, alto, ts) {
      if (lienzo.width !== ancho || lienzo.height !== alto) {
        lienzo.width = ancho;
        lienzo.height = alto;
      }
      ctx.drawImage(video, 0, 0, ancho, alto);
      const t0 = performance.now();
      try {
        const r = c.landmarker.detectForVideo(lienzo, ts);
        return Promise.resolve({ manos: r.landmarks, ms: performance.now() - t0 });
      } catch (e) {
        return Promise.reject(e);
      }
    },
    fijarManos: (n) => void c.landmarker.setOptions({ numHands: n }),
    cerrar: () => c.landmarker.close(),
  }));
}

function motorEnTrabajador(a: Archivos, numManos: number, preferido: Delegado): Promise<Motor> {
  const w = new Worker(new URL("./trabajador.ts", import.meta.url), { type: "module", name: "manos" });
  const enviar = (m: AlTrabajador, transferir: Transferable[] = []) => w.postMessage(m, transferir);
  const pendientes = new Map<number, { ok(r: { manos: ManosDetectadas; ms: number }): void; mal(e: Error): void }>();
  let siguiente = 1;
  let cerrado = false;

  return new Promise<Motor>((ok, mal) => {
    w.addEventListener("error", (e) => {
      const err = new Error(`worker: ${e.message || "no arrancó"}`);
      for (const p of pendientes.values()) p.mal(err);
      pendientes.clear();
      mal(err);
    });
    w.addEventListener("message", (e: MessageEvent<AlHilo>) => {
      const m = e.data;
      if (m.tipo === "listo") {
        ok({
          modo: "trabajador",
          delegado: m.delegado,
          calentamientoMs: m.calentamientoMs,
          async detectar(video, ancho, alto, ts) {
            const imagen = await createImageBitmap(video, { resizeWidth: ancho, resizeHeight: alto, resizeQuality: "low" });
            if (cerrado) {
              imagen.close();
              throw new Error("cerrado");
            }
            const id = siguiente++;
            return new Promise((ok2, mal2) => {
              pendientes.set(id, { ok: ok2, mal: mal2 });
              enviar({ tipo: "cuadro", id, imagen, ts }, [imagen]);
            });
          },
          fijarManos: (n) => enviar({ tipo: "manos", numManos: n }),
          cerrar() {
            cerrado = true;
            enviar({ tipo: "cerrar" });
            // Un momento para que cierre el grafo (libera la GPU) y luego fuera el worker entero
            setTimeout(() => w.terminate(), 200);
            for (const p of pendientes.values()) p.mal(new Error("cerrado"));
            pendientes.clear();
          },
        });
      } else if (m.tipo === "error") {
        w.terminate();
        mal(new Error(m.mensaje));
      } else {
        const p = pendientes.get(m.id);
        pendientes.delete(m.id);
        if (m.tipo === "resultado") p?.ok({ manos: m.manos, ms: m.ms });
        else p?.mal(new Error(m.mensaje));
      }
    });
    // Copia del modelo, transferida: el original se queda para rehacer el motor sin red
    const datos = pedido(a, numManos, preferido);
    const copia = datos.modelo.slice();
    enviar({ tipo: "crear", pedido: { ...datos, modelo: copia } }, [copia.buffer]);
  });
}

export function crearMotor(a: Archivos, numManos: number, preferido = delegadoPedido()): Promise<Motor> {
  return a.modo === "trabajador" ? motorEnTrabajador(a, numManos, preferido) : motorEnHilo(a, numManos, preferido);
}
