/* Piezas de la vista que comparten los módulos con manos («Recta con la
 * mano», «Bajar la montaña»): pantalla ancha, proporción del video, un
 * segundo <video> con el mismo stream y el fondo quieto mientras hace falta. */
import { useEffect, useRef, useState, type RefObject } from "react";
import { useFondo } from "../fondo/contexto";

/** ¿Pantalla ancha (≥ 900 px)? La misma frontera que el CSS de los módulos con manos */
export function usePantallaAncha() {
  const consulta = "(min-width: 900px)";
  const [ancha, setAncha] = useState(() => matchMedia(consulta).matches);
  useEffect(() => {
    const m = matchMedia(consulta);
    const alCambiar = () => setAncha(m.matches);
    m.addEventListener("change", alCambiar);
    return () => m.removeEventListener("change", alCambiar);
  }, []);
  return ancha;
}

/** Proporción del video de la cámara (4/3 sin cámara), para que la escena la tome en pantalla ancha */
export function useAspectoVideo(video: RefObject<HTMLVideoElement | null>, activa: boolean) {
  const [aspecto, setAspecto] = useState("4 / 3");
  useEffect(() => {
    const v = video.current;
    if (!v || !activa) return setAspecto("4 / 3");
    const leerlo = () => v.videoWidth && v.videoHeight && setAspecto(`${v.videoWidth} / ${v.videoHeight}`);
    leerlo();
    // «resize»: el teléfono gira o la cámara cambia de resolución
    v.addEventListener("loadedmetadata", leerlo);
    v.addEventListener("resize", leerlo);
    return () => {
      v.removeEventListener("loadedmetadata", leerlo);
      v.removeEventListener("resize", leerlo);
    };
  }, [video, activa]);
  return aspecto;
}

/**
 * Un segundo <video> con el mismo stream que el oculto (el que lee el
 * detector), para mostrar la cámara bajo el lienzo. Mostrar un MediaStream en
 * dos elementos no lo decodifica dos veces.
 */
export function useVideoEspejo(origen: RefObject<HTMLVideoElement | null>, activa: boolean) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const o = origen.current;
    const v = ref.current;
    if (!o || !v || !activa) return;
    const copiar = () => {
      if (v.srcObject !== o.srcObject) v.srcObject = o.srcObject;
      void v.play().catch(() => {});
    };
    copiar();
    o.addEventListener("loadedmetadata", copiar); // otra cámara: otro stream
    return () => {
      o.removeEventListener("loadedmetadata", copiar);
      v.srcObject = null;
    };
  }, [origen, activa]);
  return ref;
}

/** Detiene el fondo animado mientras dure (sin guardar la preferencia); al terminar, vuelve a la de la persona */
export function useFondoQuieto(activo: boolean) {
  const { control, pausado } = useFondo();
  useEffect(() => {
    if (!control || !activo) return;
    control.setPausa(true);
    return () => control.setPausa(pausado);
  }, [control, activo, pausado]);
}
