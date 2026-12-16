/* Barra de la misión guiada: fija al pie, una instrucción a la vez, con el
 * orbe de TáctilIA, ✓ por paso, la mini demostración del gesto y «Saltar
 * guía» / «Explorar por mi cuenta». Resalta el control que hay que usar.
 *
 * No roba el foco: nada se enfoca solo. Los cambios (paso nuevo, pista,
 * felicitación) se anuncian en su propia región viva educada. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMovimientoReducido } from "../lib/useMovimientoReducido";
import { DURACION_MS, dibujarDemo, NOMBRE_DEMO, type Colores } from "./demos";
import { esperaActual, pistaActual, terminada, type Demo } from "./motor";
import type { ControlMision } from "./useMision";
import "./mision.css";

/** Vueltas de la demostración antes de quedarse quieta (se repite al tocarla) */
const VUELTAS = 3;

export function BarraMision<E>({ control }: { control: ControlMision<E> }) {
  const { mision, estado, modo, disponible, actual } = control;
  const fin = terminada(mision, estado);
  const paso = mision.pasos[Math.min(estado.paso, mision.pasos.length - 1)];
  const espera = fin ? null : esperaActual(mision, estado, actual);
  const pista = fin || espera ? null : pistaActual(mision, estado);
  const visible = disponible && modo !== "libre";
  const guiando = disponible && modo === "guiada" && !fin;

  useResalte(guiando && !espera ? paso.objetivo : undefined, estado.paso);
  const barra = useAltoGuia(visible);

  // Lo que se anuncia: el paso (o la espera), la pista y la felicitación
  const anuncio =
    !disponible || modo === "libre"
      ? ""
      : modo === "felicitando"
        ? mision.final
        : modo === "minimizada"
          ? ""
          : pista
            ? `Pista: ${pista}`
            : `Paso ${estado.paso + 1} de ${mision.pasos.length}: ${espera ?? paso.texto}`;

  return (
    <>
      {/* Siempre montada: una región viva que aparece con texto no se anuncia */}
      <p className="solo-lector" aria-live="polite" data-mision-anuncio>
        {anuncio}
      </p>
      {visible && modo === "minimizada" && (
        <div className="mision-chip" ref={barra}>
          <button className="boton boton--secundario boton--compacto" type="button" onClick={control.reanudar}>
            <Orbe animo="normal" />
            Seguir la guía
          </button>
        </div>
      )}
      {visible && modo !== "minimizada" && (
        <aside className="mision" aria-label="Guía paso a paso" ref={barra} data-modo={modo}>
          <div className="mision__cuerpo">
            <Orbe animo={modo === "felicitando" ? "feliz" : pista ? "pista" : "normal"} />
            <div className="mision__globo">
              {modo === "felicitando" ? (
                <p className="mision__texto">{mision.final}</p>
              ) : (
                <>
                  <div className="mision__cabecera">
                    <p className="mision__paso mono">
                      Paso {estado.paso + 1} de {mision.pasos.length}
                    </p>
                    <ol className="mision__marcas" role="list" aria-label="Pasos">
                      {mision.pasos.map((p, i) => (
                        <li key={p.id} data-hecho={i < estado.paso || undefined} data-actual={i === estado.paso || undefined}>
                          <span aria-hidden="true">{i < estado.paso ? "✓" : i + 1}</span>
                          <span className="solo-lector">
                            Paso {i + 1}: {i < estado.paso ? "hecho" : i === estado.paso ? "ahora" : "pendiente"}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                  {paso.idea && !espera && <p className="mision__idea">{paso.idea}</p>}
                  <p className="mision__texto">{espera ?? paso.texto}</p>
                  {pista && (
                    <p className="mision__pista">
                      <span className="mision__pista-etiqueta">Pista</span> {pista}
                    </p>
                  )}
                </>
              )}
            </div>
            {modo === "guiada" && paso.demo && !espera && <DemoGesto key={`${estado.paso}-${paso.demo}`} tipo={paso.demo} />}
          </div>
          <div className="mision__acciones">
            {modo === "felicitando" ? (
              <button className="boton boton--secundario boton--compacto" type="button" onClick={control.cerrar}>
                Cerrar
              </button>
            ) : (
              <>
                <button className="boton boton--secundario boton--compacto" type="button" onClick={control.explorar}>
                  Explorar por mi cuenta
                </button>
                <button className="boton boton--secundario boton--compacto" type="button" onClick={control.saltar}>
                  Saltar guía
                </button>
              </>
            )}
          </div>
        </aside>
      )}
    </>
  );
}

/**
 * Marca el control del paso con data-mision-resalte (el CSS lo hace brillar).
 * El control puede aparecer más tarde (tras cargar): se vigila el DOM. Al
 * cambiar de paso, si el control no se ve, se desplaza hasta él (sin foco).
 */
function useResalte(selector: string | undefined, paso: number) {
  const reducido = useMovimientoReducido();
  useEffect(() => {
    if (!selector) return;
    let actual: Element | null = null;
    let desplazado = false;
    const aplicar = () => {
      const el = document.querySelector(selector);
      if (el === actual) return;
      actual?.removeAttribute("data-mision-resalte");
      actual = el;
      if (!el) return;
      el.setAttribute("data-mision-resalte", "");
      if (desplazado) return;
      desplazado = true;
      // «nearest» respeta scroll-margin-top (franjas fijas de arriba, como el video
      // de k-NN en el móvil) y scroll-padding-bottom (esta barra): si ya se ve, no se mueve
      el.scrollIntoView({ block: "nearest", behavior: reducido ? "auto" : "smooth" });
    };
    let cuadro = 0;
    const obs = new MutationObserver(() => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(aplicar);
    });
    // Tras pintar: la barra ya midió su alto
    cuadro = requestAnimationFrame(aplicar);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => {
      obs.disconnect();
      cancelAnimationFrame(cuadro);
      actual?.removeAttribute("data-mision-resalte");
    };
  }, [selector, paso, reducido]);
}

/** Publica el alto de la barra en --alto-guia: la página deja ese hueco abajo */
function useAltoGuia(visible: boolean) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  // Lo que tapa desde abajo: su alto más el margen hasta el borde
  // (offsetHeight y bottom, no getBoundingClientRect: la animación de entrada la desplaza)
  const medir = (nodo: HTMLElement) =>
    document.documentElement.style.setProperty(
      "--alto-guia",
      `${Math.ceil(nodo.offsetHeight + (parseFloat(getComputedStyle(nodo).bottom) || 0))}px`,
    );
  // En cada render, antes de pintar: el desplazamiento al control (useResalte) ya usa el alto del paso nuevo
  useLayoutEffect(() => {
    if (visible && el) medir(el);
  });
  useEffect(() => {
    const raiz = document.documentElement;
    if (!visible || !el) {
      raiz.style.removeProperty("--alto-guia");
      return;
    }
    const ro = new ResizeObserver(() => medir(el));
    ro.observe(el);
    return () => {
      ro.disconnect();
      raiz.style.removeProperty("--alto-guia");
    };
  }, [visible, el]);
  return setEl;
}

/** El orbe de TáctilIA: el punto de luz del símbolo con sus ondas, y dos ojos */
function Orbe({ animo }: { animo: "normal" | "pista" | "feliz" }) {
  return (
    <svg className="orbe" data-animo={animo} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id="orbe-luz" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="var(--c-luz)" />
          <stop offset="1" stopColor="var(--c-acento-presionado)" />
        </radialGradient>
      </defs>
      {/* Las ondas del símbolo, arriba a la derecha */}
      <path className="orbe__onda" d="M33 6.5a12 12 0 0 1 8.5 8.5" />
      <path className="orbe__onda orbe__onda--2" d="M34 1.5a17 17 0 0 1 12.5 12.5" />
      <circle className="orbe__cuerpo" cx="22" cy="26" r="17" fill="url(#orbe-luz)" />
      {animo === "feliz" ? (
        <path className="orbe__ojos" d="M14 26q2.5-3.5 5 0M25 26q2.5-3.5 5 0" />
      ) : (
        <g className="orbe__ojos-abiertos" data-mira={animo === "pista" || undefined}>
          <ellipse cx="16.5" cy="25" rx="2.2" ry="3" />
          <ellipse cx="27.5" cy="25" rx="2.2" ry="3" />
        </g>
      )}
      <path className="orbe__boca" d={animo === "feliz" ? "M17 31q5 5 10 0" : "M18.5 32q3.5 2 7 0"} />
    </svg>
  );
}

/** Mini demostración del gesto: 3 vueltas de 4 s y se queda quieta; tocarla la repite */
function DemoGesto({ tipo }: { tipo: Demo }) {
  const reducido = useMovimientoReducido();
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [vuelta, setVuelta] = useState(0);
  const [animando, setAnimando] = useState(!reducido);

  useEffect(() => {
    const cv = lienzo.current;
    const c = cv?.getContext("2d");
    if (!cv || !c) return;
    const css = getComputedStyle(cv);
    const v = (n: string) => css.getPropertyValue(n).trim();
    const colores: Colores = {
      luz: v("--c-luz"),
      acento: v("--c-acento"),
      texto: v("--c-texto"),
      suave: v("--c-texto-suave"),
      pozo: v("--c-superficie-2"),
      borde: v("--c-borde-fuerte"),
    };
    const lado = Math.round(cv.clientWidth * (devicePixelRatio || 1)) || 128;
    cv.width = cv.height = lado;
    if (reducido) {
      setAnimando(false);
      dibujarDemo(c, tipo, 0, lado, colores, true);
      return;
    }
    setAnimando(true);
    let id = 0;
    const t0 = performance.now();
    const cuadro = (ahora: number) => {
      const pasado = ahora - t0;
      if (pasado >= VUELTAS * DURACION_MS) {
        // Al terminar, la imagen fija con flechas: resume el gesto
        dibujarDemo(c, tipo, 0, lado, colores, true);
        setAnimando(false);
        return;
      }
      dibujarDemo(c, tipo, (pasado % DURACION_MS) / DURACION_MS, lado, colores, false);
      id = requestAnimationFrame(cuadro);
    };
    id = requestAnimationFrame(cuadro);
    return () => cancelAnimationFrame(id);
  }, [tipo, reducido, vuelta]);

  const nombre = NOMBRE_DEMO[tipo];
  if (reducido)
    return (
      <div className="mision__demo" role="img" aria-label={`Dibujo: ${nombre}`} data-animando="false">
        <canvas ref={lienzo} aria-hidden="true" />
      </div>
    );
  return (
    <button
      className="mision__demo"
      type="button"
      aria-label={`Ver otra vez cómo se hace: ${nombre}`}
      data-animando={animando}
      onClick={() => setVuelta((n) => n + 1)}
    >
      <canvas ref={lienzo} aria-hidden="true" />
    </button>
  );
}
