import { useEffect, useRef, useState } from "react";
import { useFondo } from "./contexto";
import { crearFondo, type EstadisticasFondo, type ModoFondo } from "./motor";

declare global {
  interface Window {
    /** Estadísticas del fondo, para medir rendimiento desde fuera */
    __fondo?: EstadisticasFondo;
  }
}

const conMedidor = new URLSearchParams(location.search).has("fps");

/**
 * Fondo animado en Canvas 2D (motor en ./motor.ts): red, ondas y punto de luz.
 * Se mueve solo, reacciona al dedo, pasa al modo ligero si baja de 40 fps
 * durante 2 s, se detiene con la pestaña oculta, va lento con movimiento
 * reducido (?motion=on|reduced para forzarlo) y se pausa con <BotonPausarFondo />.
 * ?fps muestra el contador.
 */
export function FondoAnimado({ modo = "mixto" }: { modo?: ModoFondo }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const { registrar } = useFondo();

  useEffect(() => {
    const control = crearFondo(lienzo.current!, { modo });
    window.__fondo = control.stats;
    registrar(control);
    return () => {
      registrar(null);
      control.destruir();
    };
  }, [modo, registrar]);

  return (
    <>
      <canvas className="fondo" aria-hidden="true" ref={lienzo} />
      {conMedidor && <Medidor />}
    </>
  );
}

/** Contador de fps (?fps en la dirección) */
function Medidor() {
  const { control } = useFondo();
  const [texto, setTexto] = useState("");
  useEffect(() => {
    if (!control) return;
    const id = setInterval(() => {
      const s = control.stats;
      setTexto(`UI ${s.fpsUI ? s.fpsUI.toFixed(0) : "…"} fps · fondo ${s.fps.toFixed(0)} fps · ${s.msDibujo.toFixed(1)} ms · nivel ${s.nivel} · ${s.elementos} el. · dpr ${s.dpr}`);
    }, 500);
    return () => clearInterval(id);
  }, [control]);
  return <output className="medidor">{texto}</output>;
}
