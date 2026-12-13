import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import type { ResultadoCamara } from "../../servicios/analytics";

export type EstadoCamara = "inactiva" | "pidiendo" | "activa" | "error";
export type ErrorCamara = "denegado" | "sin_camara" | "no_compatible" | "ocupada" | "cortada" | "otro";

const RESULTADO: Record<ErrorCamara, ResultadoCamara> = {
  denegado: "denied",
  sin_camara: "no_camera",
  no_compatible: "unsupported",
  ocupada: "in_use",
  cortada: "error",
  otro: "error",
};

function clasificar(error: unknown): ErrorCamara {
  const nombre = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (nombre === "NotAllowedError" || nombre === "SecurityError") return "denegado";
  if (nombre === "NotFoundError" || nombre === "OverconstrainedError") return "sin_camara";
  if (nombre === "NotReadableError" || nombre === "AbortError") return "ocupada";
  return "otro";
}

export const camaraCompatible = () =>
  typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia);

/**
 * Cámara en un <video> (que no se muestra: se procesa en un lienzo).
 * - Frontal por defecto; cambiar() alterna con la trasera.
 * - Se apaga al desmontar (salir del módulo) y al ocultar la pestaña; al
 *   volver a la pestaña se reactiva sola.
 * - Si el permiso llega después de salir, apaga ese flujo en el acto.
 * - Nada de video sale del dispositivo.
 */
export function useCamara(video: RefObject<HTMLVideoElement | null>) {
  const [estado, setEstado] = useState<EstadoCamara>("inactiva");
  const [error, setError] = useState<ErrorCamara | null>(null);
  const [frontal, setFrontal] = useState(true);
  const [variasCamaras, setVariasCamaras] = useState(false);
  const flujo = useRef<MediaStream | null>(null);
  const intento = useRef(0); // invalida pedidos viejos (salir, cambiar, reintentar)
  const reanudar = useRef(false);
  const frontalActual = useRef(true);

  const soltar = useCallback(() => {
    flujo.current?.getTracks().forEach((p) => p.stop());
    flujo.current = null;
    if (video.current) video.current.srcObject = null;
  }, [video]);

  const detener = useCallback(() => {
    intento.current++;
    soltar();
    setEstado("inactiva");
  }, [soltar]);

  /** Pide la cámara. Devuelve el resultado para métricas. */
  const activar = useCallback(
    async (usarFrontal = frontalActual.current): Promise<ResultadoCamara> => {
      const mio = ++intento.current;
      soltar();
      setError(null);
      if (!camaraCompatible()) {
        setEstado("error");
        setError("no_compatible");
        return "unsupported";
      }
      setEstado("pidiendo");
      try {
        const nuevo = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: usarFrontal ? "user" : "environment",
            width: { ideal: 640 },
            height: { ideal: 480 },
            frameRate: { ideal: 30 },
          },
          audio: false,
        });
        if (mio !== intento.current || !video.current) {
          nuevo.getTracks().forEach((p) => p.stop()); // llegó tarde: ya salimos o se pidió otra
          return "granted";
        }
        if (document.hidden) {
          // La pestaña se ocultó mientras se esperaba el permiso: no encender a escondidas
          nuevo.getTracks().forEach((p) => p.stop());
          reanudar.current = true;
          setEstado("inactiva");
          return "granted";
        }
        flujo.current = nuevo;
        for (const pista of nuevo.getVideoTracks()) {
          pista.addEventListener("ended", () => {
            if (flujo.current !== nuevo) return;
            soltar();
            setEstado("error");
            setError("cortada");
          });
        }
        const v = video.current;
        v.muted = true;
        v.playsInline = true;
        v.srcObject = nuevo;
        await v.play();
        if (mio !== intento.current) return "granted";
        if (document.hidden) {
          soltar();
          reanudar.current = true;
          setEstado("inactiva");
          return "granted";
        }
        frontalActual.current = usarFrontal;
        setFrontal(usarFrontal);
        setEstado("activa");
        const dispositivos = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        setVariasCamaras(dispositivos.filter((d) => d.kind === "videoinput").length > 1);
        return "granted";
      } catch (e) {
        if (mio !== intento.current) return "error";
        soltar(); // también si play() falló: no deja la cámara encendida
        const tipo = clasificar(e);
        setEstado("error");
        setError(tipo);
        return RESULTADO[tipo];
      }
    },
    [soltar, video],
  );

  const cambiar = useCallback(() => activar(!frontalActual.current), [activar]);

  // Pestaña oculta: apaga la cámara (y su luz); al volver, la reactiva
  useEffect(() => {
    const alCambiar = () => {
      if (document.hidden) {
        reanudar.current = flujo.current !== null;
        if (reanudar.current) {
          intento.current++;
          soltar();
          setEstado("inactiva");
        }
      } else if (reanudar.current) {
        reanudar.current = false;
        void activar(frontalActual.current);
      }
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => document.removeEventListener("visibilitychange", alCambiar);
  }, [activar, soltar]);

  // Salir del módulo: apaga la cámara
  useEffect(
    () => () => {
      intento.current++;
      soltar();
    },
    [soltar],
  );

  return { estado, error, frontal, variasCamaras, activar, detener, cambiar };
}
