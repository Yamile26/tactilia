/* «Lo que descubriste»: justo antes del quiz final. Tres puntos cortos, dónde
 * se usa en la vida real y la idea central en una frase. Se puede cerrar.
 * Los textos son los de la misión del módulo (docs/guia-textos.md).
 *
 * recap_viewed se envía una vez, cuando al menos la mitad se ve en pantalla
 * (aparecer abajo, sin llegar a verse, no cuenta). */
import { useEffect, useRef, useState } from "react";
import type { Resumen } from "../misiones/motor";
import { track, type IdModuloAnalytics } from "../servicios/analytics";

interface Props {
  modulo: IdModuloAnalytics;
  resumen: Resumen;
}

export function LoQueDescubriste({ modulo, resumen }: Props) {
  const [abierto, setAbierto] = useState(true);
  const panel = useRef<HTMLElement>(null);
  const visto = useRef(false);

  useEffect(() => {
    const el = panel.current;
    if (!el || visto.current) return;
    const marcar = () => {
      if (visto.current) return;
      visto.current = true;
      track("recap_viewed", { module: modulo });
    };
    if (typeof IntersectionObserver === "undefined") return marcar();
    const io = new IntersectionObserver(
      (entradas) => {
        if (entradas.some((e) => e.isIntersecting)) {
          marcar();
          io.disconnect();
        }
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [modulo, abierto]);

  if (!abierto) return null;

  const cerrar = () => {
    const cierre = panel.current?.closest(".cierre");
    setAbierto(false);
    // El panel desaparece: el foco pasa a lo siguiente (el título del quiz), no al <body>
    requestAnimationFrame(() => cierre?.querySelector<HTMLElement>("h2[tabindex], [tabindex='-1']")?.focus());
  };

  return (
    <section className="panel descubriste" aria-labelledby="titulo-descubriste" ref={panel}>
      <div className="descubriste__cabecera">
        <h2 id="titulo-descubriste">Lo que descubriste</h2>
        <button
          className="boton boton--secundario boton--compacto"
          type="button"
          aria-label="Cerrar «Lo que descubriste»"
          onClick={cerrar}
        >
          Cerrar
        </button>
      </div>
      <ul className="descubriste__puntos" role="list">
        {resumen.puntos.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <div className="descubriste__bloque">
        <h3>Dónde se usa en la vida real</h3>
        <p>{resumen.vidaReal}</p>
      </div>
      <div className="descubriste__bloque descubriste__idea">
        <h3>La idea en una frase</h3>
        <p>{resumen.idea}</p>
      </div>
    </section>
  );
}
