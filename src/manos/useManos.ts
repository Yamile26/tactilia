/* Las manos como punteros: cámara → motor (worker) → seguimiento → punteros.
 *
 * - Descarga el detector solo cuando `habilitado` (quien eligió usar la mano).
 * - Una inferencia por cuadro nuevo de video, como mucho 30 por segundo, con
 *   la imagen reducida a 320 px de ancho, y un solo cuadro en vuelo (sin
 *   cola). El ritmo baja solo si la inferencia o la interfaz se resienten
 *   (ritmo.ts).
 * - Al ocultar la pestaña: cierra el motor (libera wasm, GPU y el worker). Al
 *   volver, lo rehace desde la memoria, sin red. Al salir del módulo: lo
 *   cierra y suelta también los archivos.
 * - Los punteros se entregan por cuadro a `alPunteros`, sin pasar por el
 *   estado de React.
 * - Herramientas: window.__manos (modo, delegado, ritmo, ms por inferencia, fps).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { videoAEscena, ZOOM_ESCENA } from "./geometria";
import { crearMotor, descargarArchivos, liberarArchivos, modoMotor, type Archivos, type Delegado, type ModoMotor, type Motor, type ProgresoManos } from "./motor";
import type { OyentePunteros } from "./puntero";
import { media, NIVELES, ritmoInicial, siguienteRitmo } from "./ritmo";
import { Seguimiento, type Deteccion } from "./seguimiento";

export type EstadoManos = "apagado" | "descargando" | "preparando" | "listo" | "error";
export type ErrorManos = "descarga" | "detector";

export interface EstadisticasManos {
  modo: ModoMotor;
  delegado: Delegado | null;
  nivel: number;
  anchoEntrada: number;
  inferenciasPorSegundo: number;
  /** Lo que tarda la inferencia en sí (en el worker o en el hilo) */
  msInferencia: number;
  /** Del cuadro pedido al resultado recibido (incluye reducir la imagen y el viaje al worker) */
  msCuadro: number;
  fpsUi: number;
  manos: number;
  /** Manos que vio el detector en el último cuadro (manos: las que se siguen, con la gracia) */
  detectadas: number;
  /** ¿Hay un motor creado ahora mismo? (con la pestaña oculta, no) */
  activo: boolean;
  calentamientoMs: number | null;
  ultimoError: string | null;
}

declare global {
  interface Window {
    __manos?: EstadisticasManos;
  }
}

interface Opciones {
  video: RefObject<HTMLVideoElement | null>;
  /** El elemento donde se ve la escena (para llevar los puntos a su tamaño) */
  escena: RefObject<HTMLElement | null>;
  habilitado: boolean;
  camaraActiva: boolean;
  espejo: boolean;
  /** Ampliación del video en la escena (geometria.ts); por omisión, ZOOM_ESCENA */
  zoom?: number;
  numManos: 1 | 2;
  alPunteros: OyentePunteros;
}

export function useManos({ video, escena, habilitado, camaraActiva, espejo, zoom = ZOOM_ESCENA, numManos, alPunteros }: Opciones) {
  const [estado, setEstado] = useState<EstadoManos>("apagado");
  const [progreso, setProgreso] = useState<ProgresoManos>({ recibidos: 0, total: 0 });
  const [error, setError] = useState<ErrorManos | null>(null);
  const [delegado, setDelegado] = useState<Delegado | null>(null);
  const [archivos, setArchivos] = useState<Archivos | null>(null);
  const [oculta, setOculta] = useState(() => document.hidden);
  const [intento, setIntento] = useState(0);
  const motor = useRef<Motor | null>(null);
  /** La GPU falló en plena inferencia: se rehace en CPU */
  const forzarCpu = useRef(false);
  const oyente = useRef(alPunteros);
  oyente.current = alPunteros;
  const espejoActual = useRef(espejo);
  espejoActual.current = espejo;
  const zoomActual = useRef(zoom);
  zoomActual.current = zoom;
  const modo = useRef<ModoMotor>(modoMotor());
  const stats = useRef<EstadisticasManos>({
    modo: modo.current,
    delegado: null,
    nivel: 0,
    anchoEntrada: NIVELES[0].ancho,
    inferenciasPorSegundo: 0,
    msInferencia: 0,
    msCuadro: 0,
    fpsUi: 0,
    manos: 0,
    detectadas: 0,
    activo: false,
    calentamientoMs: null,
    ultimoError: null,
  });

  useEffect(() => {
    window.__manos = stats.current;
    return () => {
      if (window.__manos === stats.current) delete window.__manos;
    };
  }, []);

  // Pestaña oculta: se cierra el motor (la cámara la apaga useCamara). Si hay
  // service worker, también se sueltan los bytes del modelo y del wasm: al
  // volver se releen de su caché, sin red. Sin él, se quedan en memoria para
  // no descargarlos otra vez.
  useEffect(() => {
    const alCambiar = () => {
      if (document.hidden && navigator.serviceWorker?.controller) {
        liberarArchivos();
        setArchivos(null);
      }
      setOculta(document.hidden);
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, []);

  // 1. Descarga (una vez por visita al módulo)
  useEffect(() => {
    if (!habilitado || archivos || oculta) return;
    let vigente = true;
    setEstado("descargando");
    setError(null);
    descargarArchivos(modo.current, (p) => vigente && setProgreso(p)).then(
      (a) => vigente && setArchivos(a),
      (e) => {
        if (!vigente) return;
        console.error("[manos] falló la descarga", e);
        stats.current.ultimoError = String(e);
        setEstado("error");
        setError("descarga");
      },
    );
    return () => {
      vigente = false;
    };
  }, [habilitado, archivos, intento, oculta]);

  // Al salir del módulo: fuera el motor y los archivos
  useEffect(
    () => () => {
      motor.current?.cerrar();
      motor.current = null;
      liberarArchivos();
    },
    [],
  );

  // 2. Motor: existe solo con la cámara encendida y la pestaña a la vista
  const numActual = useRef(numManos);
  const numPedido = useRef(numManos);
  numPedido.current = numManos;
  const quiereMotor = Boolean(archivos) && camaraActiva && !oculta;
  useEffect(() => {
    if (!quiereMotor || !archivos) return;
    let vigente = true;
    setEstado("preparando");
    const num = numPedido.current;
    crearMotor(archivos, num, forzarCpu.current ? "CPU" : undefined).then(
      (m) => {
        if (!vigente) return m.cerrar(); // llegó tarde: ya se ocultó o se salió
        motor.current = m;
        numActual.current = num;
        Object.assign(stats.current, { delegado: m.delegado, calentamientoMs: m.calentamientoMs, activo: true });
        setDelegado(m.delegado);
        setEstado("listo");
      },
      (e) => {
        if (!vigente) return;
        console.error("[manos] no se pudo crear el detector", e);
        stats.current.ultimoError = String(e);
        setEstado("error");
        setError("detector");
      },
    );
    return () => {
      vigente = false;
      motor.current?.cerrar();
      motor.current = null;
      stats.current.activo = false;
      oyente.current([]);
    };
    // numManos se cambia en caliente (abajo), sin rehacer el motor
  }, [quiereMotor, archivos, intento]);

  // Cambiar el número de manos rehace el grafo de MediaPipe: solo si de verdad cambia
  useEffect(() => {
    const m = motor.current;
    if (!m || estado !== "listo" || numActual.current === numManos) return;
    numActual.current = numManos;
    m.fijarManos(numManos);
  }, [numManos, estado]);

  // 3. Bucle: un cuadro en vuelo, al ritmo que permita el equipo
  useEffect(() => {
    if (estado !== "listo") return;
    const seguimiento = new Seguimiento();
    let ritmo = ritmoInicial();
    let msInf: number | null = null;
    let msCuadro: number | null = null;
    let ultimoCuadro = -1;
    let ultimaInferencia = 0;
    let ultimoTs = 0;
    let enVuelo = false;
    let vivo = true;
    const cuadrosUi: number[] = [];
    const marcas: number[] = [];
    let fallos = 0;
    let id = 0;

    const alFallar = (m: Motor, err: unknown) => {
      // El motor se cerró (pestaña oculta, salida): lo que estaba en vuelo no es un fallo
      if (!vivo || motor.current !== m) return;
      console.error(`[manos] falló la inferencia (${m.modo}, delegado ${m.delegado}, intento ${fallos + 1})`, err);
      stats.current.ultimoError = String(err);
      if (++fallos < 2) return; // un fallo suelto: se sigue con el próximo cuadro
      vivo = false;
      if (m.delegado === "GPU") {
        forzarCpu.current = true;
        setIntento((n) => n + 1); // se rehace el motor, ahora en CPU
      } else {
        setEstado("error");
        setError("detector");
      }
    };

    const paso = (ahora: number) => {
      if (!vivo) return;
      id = requestAnimationFrame(paso);
      // fps de la interfaz: cuadros del último segundo (los largos también cuentan: son la caída)
      cuadrosUi.push(ahora);
      while (cuadrosUi.length && ahora - cuadrosUi[0] > 1000) cuadrosUi.shift();
      const fpsUi = cuadrosUi.length > 1 && ahora - cuadrosUi[0] > 500 ? ((cuadrosUi.length - 1) * 1000) / (ahora - cuadrosUi[0]) : 60;
      stats.current.fpsUi = Math.round(fpsUi);

      const m = motor.current;
      const v = video.current;
      const e = escena.current;
      if (enVuelo || !m || !v || !e || v.readyState < 2 || !v.videoWidth) return;
      const nivel = NIVELES[ritmo.nivel];
      if (ahora - ultimaInferencia < 1000 / nivel.fps - 2) return;
      if (v.currentTime === ultimoCuadro) return; // solo cuadros nuevos
      ultimoCuadro = v.currentTime;
      ultimaInferencia = ahora;

      const ancho = nivel.ancho;
      const alto = Math.round((ancho * v.videoHeight) / v.videoWidth);
      const ts = Math.max(ahora, ultimoTs + 1);
      ultimoTs = ts;
      const aspecto = v.videoWidth / v.videoHeight;
      const tamVideo = { ancho: v.videoWidth, alto: v.videoHeight };
      enVuelo = true;
      m.detectar(v, ancho, alto, ts).then(
        ({ manos, ms }) => {
          enVuelo = false;
          if (!vivo || motor.current !== m) return;
          fallos = 0;
          const fin = performance.now();
          msInf = media(msInf, ms);
          msCuadro = media(msCuadro, fin - ahora);
          marcas.push(fin);
          while (marcas.length && fin - marcas[0] > 1000) marcas.shift();

          const r = e.getBoundingClientRect();
          const tamEscena = { ancho: r.width, alto: r.height };
          const opciones = { espejo: espejoActual.current, zoom: zoomActual.current };
          const detecciones: Deteccion[] = manos.map((mano) => {
            const puntos = mano.map((p) => ({ ...videoAEscena(p, tamVideo, tamEscena, opciones), z: p.z }));
            return { mano, aspecto, cursor: puntos[8], puntos };
          });
          const punteros = seguimiento.actualizar(detecciones, fin);
          oyente.current(punteros);

          // La carga se mide con lo que tarda el cuadro entero (en el hilo o en el worker)
          ritmo = siguienteRitmo(ritmo, { msInferencia: msCuadro, fpsUi: stats.current.fpsUi || 60, ahora: fin });
          // Una GPU débil (o por software) traba la interfaz aun al ritmo más bajo:
          // en el worker, la CPU no la toca (medido: 17 fps con GPU, 38–52 con CPU)
          if (ritmo.agotado && m.delegado === "GPU") {
            console.warn("[manos] la GPU no da abasto: se pasa a CPU");
            stats.current.ultimoError = "GPU lenta: se pasa a CPU";
            vivo = false;
            forzarCpu.current = true;
            setIntento((n) => n + 1);
            return;
          }
          Object.assign(stats.current, {
            nivel: ritmo.nivel,
            anchoEntrada: NIVELES[ritmo.nivel].ancho,
            msInferencia: Math.round(msInf * 10) / 10,
            msCuadro: Math.round(msCuadro * 10) / 10,
            inferenciasPorSegundo: marcas.length,
            manos: punteros.length,
            detectadas: manos.length,
          });
        },
        (err) => {
          enVuelo = false;
          alFallar(m, err);
        },
      );
    };
    id = requestAnimationFrame(paso);
    return () => {
      vivo = false;
      cancelAnimationFrame(id);
      oyente.current([]);
    };
  }, [estado, video, escena]);

  const reintentar = useCallback(() => {
    setError(null);
    setIntento((n) => n + 1);
  }, []);

  return { estado, progreso, error, delegado, reintentar };
}
