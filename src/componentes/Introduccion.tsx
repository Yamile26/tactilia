/* Pantalla de introducción de cada módulo: qué vas a aprender, cómo se juega
 * y tu meta. Se abre sola la primera vez (se recuerda en localStorage; sin
 * localStorage, en cada visita) y se reabre con «Ver instrucciones».
 *
 * Móvil: ocupa la pantalla (el módulo se oculta debajo). Pantalla ancha:
 * panel arriba, en tres columnas, con el módulo visible debajo. */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { track, type IdModuloAnalytics } from "../servicios/analytics";
import "./introduccion.css";

export type Icono = "camara" | "lista" | "cuadricula" | "toque" | "etiqueta" | "mano" | "ojo" | "recta" | "pellizco" | "montana" | "tasa";

export interface ContenidoIntro {
  /** Para qué sirve, con un ejemplo real (el mismo que el primer paso de la guía) */
  proposito?: string;
  aprender: ReactNode;
  /** Analogía cotidiana del concepto central, con el nombre técnico entre paréntesis */
  analogia?: string;
  pasos: { icono: Icono; texto: ReactNode }[];
  meta: ReactNode;
}

const clave = (modulo: IdModuloAnalytics) => `tactilia-intro-vista-${modulo}`;

/** ¿Ya la vio? Sin localStorage (privado, bloqueado): nunca la «vio», se muestra siempre */
function yaVista(modulo: IdModuloAnalytics): boolean {
  try {
    return localStorage.getItem(clave(modulo)) === "1";
  } catch {
    return false;
  }
}

function marcarVista(modulo: IdModuloAnalytics) {
  try {
    localStorage.setItem(clave(modulo), "1");
  } catch {
    /* sin localStorage: se mostrará en la próxima visita, como se pidió */
  }
}

/** Estado de la introducción de un módulo */
export function useIntroduccion(modulo: IdModuloAnalytics) {
  const [abierta, setAbierta] = useState(() => !yaVista(modulo));
  const [reabierta, setReabierta] = useState(false);
  /** Botón que la reabrió («Ver instrucciones» o el «?» del video): al cerrar, el foco vuelve a él */
  const origen = useRef<HTMLElement | null>(null);
  const abrir = useCallback(() => {
    // Ya abierta: solo se lleva el foco a ella (no cuenta como reabrir)
    const ya = document.getElementById("boton-entendido");
    if (ya) return ya.focus();
    track("intro_reopened", { module: modulo });
    origen.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setReabierta(true);
    setAbierta(true);
  }, [modulo]);
  const cerrar = useCallback(() => {
    marcarVista(modulo);
    setAbierta(false);
  }, [modulo]);
  return { abierta, reabierta, origen, abrir, cerrar };
}

/** Botón de la barra del módulo, siempre presente: reabre la introducción */
export function BotonInstrucciones({ alAbrir, abierta }: { alAbrir(): void; abierta: boolean }) {
  return (
    <button
      id="boton-instrucciones"
      className="boton boton--secundario boton--compacto boton-instrucciones"
      type="button"
      aria-expanded={abierta}
      aria-controls="introduccion"
      onClick={alAbrir}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v6M12 7.5v.5" />
      </svg>
      <span>Ver instrucciones</span>
    </button>
  );
}

/** «?» en la esquina superior del video, dentro del laboratorio: reabre la introducción */
export function BotonAyudaVideo({ alAbrir }: { alAbrir(): void }) {
  return (
    <button
      className="ayuda-video"
      type="button"
      aria-label="Ver instrucciones"
      title="Ver instrucciones"
      onClick={alAbrir}
      // Sobre la imagen: que el toque no llegue a ella (elegir píxel, etc.)
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span aria-hidden="true">?</span>
    </button>
  );
}

interface Props {
  modulo: IdModuloAnalytics;
  titulo: string;
  contenido: ContenidoIntro;
  /** La primera vez el foco va después al título del módulo; al reabrir, vuelve al botón que la abrió */
  reabierta: boolean;
  origen?: React.RefObject<HTMLElement | null>;
  alCerrar(): void;
  /** Si se da, al reabrirla se ofrece «Ver la guía otra vez» (la misión guiada desde el paso 1) */
  alVerGuia?(): void;
}

export function Introduccion({ modulo, titulo, contenido, reabierta, origen, alCerrar, alVerGuia }: Props) {
  const boton = useRef<HTMLButtonElement>(null);
  const desde = useRef(performance.now());
  const contado = useRef(false);

  useEffect(() => {
    desde.current = performance.now();
    if (!contado.current) {
      contado.current = true; // StrictMode monta dos veces en desarrollo
      track("intro_viewed", { module: modulo });
    }
    // Tras el foco que pone el módulo en su título al entrar (efecto del padre, que corre después)
    // Sin desplazar hasta el botón (en el móvil está abajo): la lectura empieza arriba
    const id = requestAnimationFrame(() => {
      boton.current?.focus({ preventScroll: true });
      // La intro va justo bajo la barra del módulo: arriba de la página se ven las dos
      window.scrollTo({ top: 0 });
    });
    return () => cancelAnimationFrame(id);
  }, [modulo]);

  const cerrar = () => {
    track("intro_dismissed", { module: modulo, seconds: Math.round((performance.now() - desde.current) / 1000) });
    alCerrar();
    // El panel desaparece: el foco no cae al <body>
    requestAnimationFrame(() => {
      const volver = reabierta ? origen?.current : null;
      (volver?.isConnected ? volver : document.getElementById("titulo-modulo"))?.focus();
    });
  };

  return (
    <section
      id="introduccion"
      className="intro panel"
      aria-labelledby="titulo-intro"
      onKeyDown={(e) => {
        if (e.key === "Escape") cerrar();
      }}
    >
      <h2 id="titulo-intro" className="solo-lector">
        Instrucciones: {titulo}
      </h2>
      {contenido.proposito && <p className="intro__proposito">{contenido.proposito}</p>}
      <div className="intro__bloques">
        <section className="intro__bloque" aria-labelledby="intro-aprender">
          <h3 id="intro-aprender" className="intro__titulo">
            Qué vas a aprender
          </h3>
          <p>{contenido.aprender}</p>
          {contenido.analogia && <p className="intro__analogia">{contenido.analogia}</p>}
        </section>
        <section className="intro__bloque" aria-labelledby="intro-como">
          <h3 id="intro-como" className="intro__titulo">
            Cómo se juega
          </h3>
          <ol className="intro__pasos" role="list">
            {contenido.pasos.map((p, i) => (
              <li key={i} className="intro__paso">
                <span className="intro__numero mono" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="intro__icono" aria-hidden="true">
                  <IconoPaso icono={p.icono} />
                </span>
                <span>
                  <span className="solo-lector">Paso {i + 1}: </span>
                  {p.texto}
                </span>
              </li>
            ))}
          </ol>
        </section>
        <section className="intro__bloque intro__bloque--meta" aria-labelledby="intro-meta">
          <h3 id="intro-meta" className="intro__titulo">
            Tu meta
          </h3>
          <p>{contenido.meta}</p>
        </section>
      </div>
      <div className="intro__acciones">
        <button ref={boton} id="boton-entendido" className="boton" type="button" onClick={cerrar}>
          Entendido, empezar
        </button>
        {reabierta && alVerGuia && (
          <button
            className="boton boton--secundario"
            type="button"
            onClick={() => {
              cerrar();
              alVerGuia();
            }}
          >
            Ver la guía otra vez
          </button>
        )}
      </div>
    </section>
  );
}

/** Iconos de línea, como los del resto de la app (trazo de 2, sin relleno) */
function IconoPaso({ icono }: { icono: Icono }) {
  const trazos: Record<Icono, ReactNode> = {
    camara: (
      <>
        <path d="M4 8h3l2-2.5h6L17 8h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
    lista: <path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1" />,
    cuadricula: <path d="M4 4h16v16H4zM9.33 4v16M14.67 4v16M4 9.33h16M4 14.67h16" />,
    toque: (
      <>
        <path d="M4 4h10v10H4z" />
        <path d="M13 13l7 3-3 1-1 3z" />
      </>
    ),
    etiqueta: (
      <>
        <path d="M3 12V4h8l10 10-8 8z" />
        <circle cx="7.5" cy="8.5" r="1.2" />
      </>
    ),
    mano: <path d="M8 12V5.5a1.5 1.5 0 013 0V11M11 10V4a1.5 1.5 0 013 0v7M14 10.5V6a1.5 1.5 0 013 0v8a6 6 0 01-6 6h-.5A5.5 5.5 0 015 15.8L3.6 13a1.5 1.5 0 012.6-1.5L8 14" />,
    recta: (
      <>
        <path d="M3 20L21 5" />
        <circle cx="6.5" cy="12" r="1.3" />
        <circle cx="12" cy="15.5" r="1.3" />
        <circle cx="17" cy="6" r="1.3" />
      </>
    ),
    pellizco: (
      <>
        <path d="M7 20c-1.5-2-2-4-1-6l3-5" />
        <path d="M9 9l4-5.5a1.6 1.6 0 012.6 1.8L13 9" />
        <path d="M13 9l3.5 1.2a1.6 1.6 0 01-.8 3.1L12 13" />
        <circle cx="14.8" cy="9.5" r="0.6" />
      </>
    ),
    ojo: (
      <>
        <path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
      </>
    ),
    // Una ladera con la bolita bajando
    montana: (
      <>
        <path d="M2 20h20M3 20c3-1 4-12 9-12s6 11 9 12" />
        <circle cx="7.5" cy="12" r="1.8" />
        <path d="M9.5 14.5l2 2.5" />
      </>
    ),
    // Dos flechas que se separan: la tasa (separadas = alta)
    tasa: <path d="M12 6v12M3 12h6M6 9l-3 3 3 3M21 12h-6M18 9l3 3-3 3" />,
  };
  return <svg viewBox="0 0 24 24">{trazos[icono]}</svg>;
}
