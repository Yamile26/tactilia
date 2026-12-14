/**
 * Pantalla completa de un elemento, con la Fullscreen API (y su variante
 * webkit para Safari en iPad). Si el navegador no la tiene (Safari en iPhone,
 * algunos navegadores integrados), se simula: el elemento pasa a cubrir la
 * ventana con position: fixed (clase que pone quien lo usa) y Escape la cierra.
 */
import { useCallback, useEffect, useState, type RefObject } from "react";

type ElementoWebkit = HTMLElement & { webkitRequestFullscreen?: () => void };
type DocumentoWebkit = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };

const doc = () => document as DocumentoWebkit;
const elementoCompleto = () => doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null;

export function usePantallaCompleta(ref: RefObject<HTMLElement | null>) {
  /** "nativa": la del navegador; "simulada": el respaldo con CSS */
  const [modo, setModo] = useState<"no" | "nativa" | "simulada">("no");

  // Seguir los cambios de la nativa (también al salir con Escape o el gesto del sistema)
  useEffect(() => {
    const alCambiar = () => setModo((m) => (elementoCompleto() === ref.current ? "nativa" : m === "nativa" ? "no" : m));
    document.addEventListener("fullscreenchange", alCambiar);
    document.addEventListener("webkitfullscreenchange", alCambiar);
    return () => {
      document.removeEventListener("fullscreenchange", alCambiar);
      document.removeEventListener("webkitfullscreenchange", alCambiar);
    };
  }, [ref]);

  // La simulada: Escape la cierra y la página de atrás no se desplaza
  useEffect(() => {
    if (modo !== "simulada") return;
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && setModo("no");
    const desborde = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    addEventListener("keydown", alTeclear);
    return () => {
      document.documentElement.style.overflow = desborde;
      removeEventListener("keydown", alTeclear);
    };
  }, [modo]);

  // Al desmontar, no dejar la página en pantalla completa
  useEffect(
    () => () => {
      if (elementoCompleto() && elementoCompleto() === ref.current) void salirNativa();
    },
    [ref],
  );

  const alternar = useCallback(async () => {
    const el = ref.current as ElementoWebkit | null;
    if (!el) return;
    if (modo === "nativa") return salirNativa();
    if (modo === "simulada") return setModo("no");
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else throw new Error("sin Fullscreen API");
      setModo("nativa");
    } catch {
      setModo("simulada"); // sin API o rechazada (iframe sin permiso, etc.)
    }
  }, [ref, modo]);

  return { activa: modo !== "no", simulada: modo === "simulada", alternar };
}

async function salirNativa() {
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else doc().webkitExitFullscreen?.();
  } catch {
    /* ya había salido */
  }
}
