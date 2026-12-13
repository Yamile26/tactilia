/* «Compartir TáctilIA»: la hoja del sistema (Web Share API) y, si no hay o
 * falla, «Copiar enlace» y «WhatsApp». */
import { useEffect, useRef, useState } from "react";
import { track, type IdModuloAnalytics } from "../servicios/analytics";
import {
  compartirNativo,
  copiarEnlace,
  enlaceWhatsApp,
  hayCompartirNativo,
  TEXTO_COMPARTIR,
  URL_COMPARTIR,
} from "../servicios/compartir";
import { useAnunciar } from "./Anunciador";
import "./compartir.css";

export function Compartir({ modulo }: { modulo: IdModuloAnalytics | "home" }) {
  const anunciar = useAnunciar();
  const [alternativas, setAlternativas] = useState(false);
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  const copiar = useRef<HTMLButtonElement>(null);
  const manual = useRef<HTMLInputElement>(null);

  // «¡Copiado!» vuelve a «Copiar enlace» a los 3 s
  useEffect(() => {
    if (copiado !== "si") return;
    const t = setTimeout(() => setCopiado(null), 3000);
    return () => clearTimeout(t);
  }, [copiado]);

  const compartir = async () => {
    if (hayCompartirNativo()) {
      track("share_clicked", { module: modulo, method: "native" });
      const r = await compartirNativo();
      if (r !== "no") return;
    }
    setAlternativas(true);
    requestAnimationFrame(() => copiar.current?.focus());
  };

  const alCopiar = async () => {
    track("share_clicked", { module: modulo, method: "copy" });
    const ok = await copiarEnlace();
    setCopiado(ok ? "si" : "no");
    if (ok) anunciar("Enlace copiado");
    else {
      anunciar("No se pudo copiar. El texto queda en un campo para copiarlo a mano.");
      requestAnimationFrame(() => manual.current?.focus()); // al enfocarlo se selecciona
    }
  };

  return (
    <div className="compartir">
      <button className="boton boton--secundario" type="button" onClick={() => void compartir()}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="18" cy="5" r="2.5" />
          <circle cx="6" cy="12" r="2.5" />
          <circle cx="18" cy="19" r="2.5" />
          <path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" />
        </svg>
        Compartir TáctilIA
      </button>
      {alternativas && (
        <div className="compartir__alternativas" role="group" aria-label="Otras formas de compartir">
          <button ref={copiar} className="boton boton--secundario boton--compacto" type="button" onClick={() => void alCopiar()}>
            {copiado === "si" ? "¡Copiado!" : "Copiar enlace"}
          </button>
          <a
            className="boton boton--secundario boton--compacto"
            href={enlaceWhatsApp()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track("share_clicked", { module: modulo, method: "whatsapp" })}
          >
            WhatsApp<span className="solo-lector"> (se abre en otra pestaña)</span>
          </a>
          {copiado === "no" && (
            <label className="compartir__manual">
              <span>No se pudo copiar. Cópialo a mano:</span>
              <input ref={manual} readOnly value={`${TEXTO_COMPARTIR} ${URL_COMPARTIR}`} onFocus={(e) => e.currentTarget.select()} />
            </label>
          )}
        </div>
      )}
    </div>
  );
}
