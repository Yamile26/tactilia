/**
 * Panel de depuración en pantalla, solo con ?debug=1 en la dirección: para leer
 * en el celular, sin chrome://inspect, cómo va el detector de manos.
 *
 * - Delegado (GPU/CPU) y modo (worker o hilo), inferencias/s, ms de la
 *   inferencia / del cuadro completo, nivel y ancho de entrada, manos vistas /
 *   seguidas y calentamiento del detector (de window.__manos).
 * - fps de la interfaz: con su propio contador (también sin cámara).
 * - Memoria: performance.memory (solo Chrome; es el heap de JS del hilo
 *   principal, no incluye el worker ni la GPU) y navigator.deviceMemory.
 * - Último error: el del detector, el de la cámara, o cualquier error o
 *   console.error de la página desde que se abrió el panel.
 *
 * No tapa los toques (pointer-events: none) y deja un hueco al final de la
 * página para que nada quede siempre debajo.
 */
import { useEffect, useState } from "react";
import "./depuracion.css";

export const DEPURACION = new URLSearchParams(location.search).get("debug") === "1";

interface MemoriaChrome {
  usedJSHeapSize: number;
  jsHeapSizeLimit: number;
}

interface Props {
  /** Estado de useManos (apagado, descargando, preparando, listo, error) o «sin cámara» */
  estado: string;
  /** Error de la cámara, si lo hay */
  errorCamara?: string | null;
}

/** Filas que ocupan todo el ancho (texto largo) */
const ANCHAS = new Set(["Memoria", "Error"]);

const mb = (b: number) => `${Math.round(b / 1e6)} MB`;

export function PanelDepuracion({ estado, errorCamara }: Props) {
  const [, setTick] = useState(0);
  const [fpsUi, setFpsUi] = useState(0);
  const [errorPagina, setErrorPagina] = useState<string | null>(null);

  // fps de la interfaz y refresco del panel (2 veces por segundo)
  useEffect(() => {
    let id = 0;
    let cuadros = 0;
    let desde = performance.now();
    const paso = (t: number) => {
      cuadros++;
      if (t - desde >= 500) {
        setFpsUi(Math.round((cuadros * 1000) / (t - desde)));
        setTick((n) => n + 1);
        cuadros = 0;
        desde = t;
      }
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, []);

  // Errores de la página: los que nadie atrapa y los que se escriben en la consola
  useEffect(() => {
    const guardar = (texto: string) => setErrorPagina(`${new Date().toLocaleTimeString("es")} ${texto}`.slice(0, 240));
    const alError = (e: ErrorEvent) => guardar(e.message || String(e.error));
    const alRechazo = (e: PromiseRejectionEvent) => guardar(`promesa: ${String(e.reason)}`);
    const original = console.error;
    console.error = (...args: unknown[]) => {
      guardar(args.map((a) => (a instanceof Error ? `${a.name}: ${a.message}` : String(a))).join(" "));
      original.apply(console, args);
    };
    addEventListener("error", alError);
    addEventListener("unhandledrejection", alRechazo);
    return () => {
      console.error = original;
      removeEventListener("error", alError);
      removeEventListener("unhandledrejection", alRechazo);
    };
  }, []);

  const s = window.__manos;
  const memoria = (performance as Performance & { memory?: MemoriaChrome }).memory;
  const ramEquipo = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const ultimoError = s?.ultimoError || errorCamara || errorPagina;

  const filas: [string, string][] = [
    ["Detector", `${estado}${s?.activo ? "" : s ? " (sin motor)" : ""}`],
    ["Delegado", s?.delegado ? `${s.delegado}, ${s.modo === "trabajador" ? "worker" : "hilo"}` : "—"],
    ["Inf/s", s ? String(s.inferenciasPorSegundo) : "—"],
    ["fps UI", String(fpsUi)],
    ["ms", s ? `${Math.round(s.msInferencia)} / ${Math.round(s.msCuadro)}` : "—"],
    ["Nivel", s ? `${s.nivel} (${s.anchoEntrada} px)` : "—"],
    ["Manos", s ? `${s.detectadas} / ${s.manos}` : "—"],
    ["Arranque", s?.calentamientoMs != null ? `${Math.round(s.calentamientoMs)} ms` : "—"],
    [
      "Memoria",
      [memoria ? `JS ${mb(memoria.usedJSHeapSize)} de ${mb(memoria.jsHeapSizeLimit)}` : "JS no disponible", ramEquipo ? `equipo ${ramEquipo} GB` : ""]
        .filter(Boolean)
        .join(" · "),
    ],
    ["Error", ultimoError ?? "ninguno"],
  ];

  return (
    <>
      <aside className="depuracion" aria-label="Depuración del detector de manos">
        <dl>
          {filas.map(([k, v]) => (
            <div key={k} className={ANCHAS.has(k) ? `depuracion__ancha${k === "Error" && ultimoError ? " depuracion__error" : ""}` : undefined}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </aside>
      <div className="depuracion__hueco" aria-hidden="true" />
    </>
  );
}
