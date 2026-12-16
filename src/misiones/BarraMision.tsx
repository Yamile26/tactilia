/* Barra de la misión guiada: fija al pie, una instrucción a la vez, con el
 * orbe de TáctilIA, ✓ por paso, la mini demostración del gesto y «Saltar
 * guía» / «Explorar por mi cuenta». Resalta el control que hay que usar.
 *
 * Capa de sentido: al completar un paso, «qué acaba de pasar» unos segundos
 * (en el lugar de la idea); en un paso clave, «predice antes de ver» con 2 o
 * 3 botones y, al responder, el resultado real y su explicación.
 *
 * No roba el foco: nada se enfoca solo (solo al responder o pulsar «Seguir»,
 * porque ese botón desaparece). Los cambios se anuncian en regiones vivas
 * educadas: una para el paso y la pista, otra para el sentido. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMovimientoReducido } from "../lib/useMovimientoReducido";
import { DURACION_MS, dibujarDemo, NOMBRE_DEMO, type Colores } from "./demos";
import { esperaActual, pasoPrediccion, pistaActual, terminada, vistaPaso, vistaPrediccion, type Demo } from "./motor";
import type { ControlMision } from "./useMision";
import "./mision.css";

/** Vueltas de la demostración antes de quedarse quieta (se repite al tocarla) */
const VUELTAS = 3;
/** Lo que dura «qué acaba de pasar» (no se va mientras el puntero está sobre la barra) */
export const LOGRO_MS = 7000;
/** Tras cambiar de paso, durante cuánto se vuelve a mostrar el control si algo lo empuja detrás de la barra */
const REASEGURAR_MS = 4000;

export function BarraMision<E>({ control }: { control: ControlMision<E> }) {
  const { mision, estado, modo, disponible, actual } = control;
  const fin = terminada(mision, estado);
  const paso = vistaPaso(mision, estado.paso, actual);
  const espera = fin ? null : esperaActual(mision, estado, actual);
  const pista = fin || espera ? null : pistaActual(mision, estado, actual);
  const visible = disponible && modo !== "libre";
  const guiando = disponible && modo === "guiada" && !fin;

  useResalte(guiando && !espera ? paso.objetivo : undefined, estado.paso);
  const barra = useAltoGuia(visible);

  // ---------- «Qué acaba de pasar»: unos segundos tras completar un paso ----------
  const [logro, setLogro] = useState<string | null>(null);
  const [encima, setEncima] = useState(false);
  const nLogro = control.logro?.n ?? 0;
  useEffect(() => {
    if (nLogro) setLogro(control.logro?.texto ?? null);
    // Solo con cada logro nuevo (n): el texto viene con él
  }, [nLogro]);
  useEffect(() => {
    if (!logro || encima) return;
    const id = window.setTimeout(() => setLogro(null), LOGRO_MS);
    return () => clearTimeout(id);
  }, [logro, encima, nLogro]);

  // ---------- Predice antes de ver ----------
  const pred = mision.pasos[pasoPrediccion(mision)]?.prediccion;
  const { respuesta } = control;
  const vp =
    disponible && (modo === "guiada" || modo === "felicitando") ? vistaPrediccion(mision, estado, respuesta) : null;
  const vistaPred = vp === "pregunta" && (modo !== "guiada" || espera) ? null : vp;
  const resultadoVivo = pred && respuesta ? pred.resultado(actual) : null;
  // Para el anuncio, el primer resultado (el que se ve cambia en vivo: no se anuncia a cada cambio)
  const resultadoAnunciado = useRef<string | null>(null);
  if (!respuesta) resultadoAnunciado.current = null;
  else if (resultadoVivo && !resultadoAnunciado.current) resultadoAnunciado.current = resultadoVivo;
  const opcionElegida = pred?.opciones.find((o) => o.id === respuesta?.opcion);
  const bienPensado = Boolean(pred && respuesta && respuesta.opcion === pred.correcta);
  const tarjeta = useRef<HTMLDivElement>(null);
  const textoPaso = useRef<HTMLParagraphElement>(null);
  // El resultado de la predicción ya dice qué pasó: el logro de entonces se descarta
  // (si no, reaparecería viejo tras «Seguir»). Con la pregunta, se ven los dos.
  useEffect(() => {
    if (vistaPred === "resultado" && logro) setLogro(null);
  }, [vistaPred, logro]);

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
      {/* El sentido, aparte: que se vaya «qué acaba de pasar» no repite lo demás (cada parte en su nodo) */}
      <p className="solo-lector" aria-live="polite" data-mision-sentido>
        <span>{visible && modo !== "minimizada" && logro && vistaPred !== "resultado" ? logro : ""}</span>{" "}
        <span>
          {vistaPred === "pregunta" && pred
            ? `Predice: ${pred.pregunta}`
            : vistaPred === "resultado" && pred && opcionElegida
              ? `Tu respuesta: ${opcionElegida.texto}.`
              : ""}
        </span>{" "}
        <span>
          {vistaPred === "resultado" && pred
            ? resultadoAnunciado.current
              ? `${resultadoAnunciado.current} ${pred.explicacion}`
              : pred.esperando
            : ""}
        </span>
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
        <aside
          className="mision"
          aria-label="Guía paso a paso"
          ref={barra}
          data-modo={modo}
          onPointerEnter={() => setEncima(true)}
          onPointerLeave={() => setEncima(false)}
        >
          <div className="mision__cuerpo">
            <Orbe animo={modo === "felicitando" ? "feliz" : pista ? "pista" : "normal"} />
            <div className="mision__globo">
              {modo === "felicitando" ? (
                <>
                  {vistaPred === "resultado" && pred && opcionElegida ? (
                    <TarjetaResultado
                      ref={tarjeta}
                      eleccion={opcionElegida.texto}
                      bienPensado={bienPensado}
                      resultado={resultadoVivo}
                      esperando={pred.esperando}
                      explicacion={pred.explicacion}
                    />
                  ) : (
                    logro && <Logro texto={logro} />
                  )}
                  <p className="mision__texto">{mision.final}</p>
                </>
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
                  {vistaPred === "pregunta" && pred ? (
                    <div className="mision__prediccion">
                      {logro && <Logro texto={logro} />}
                      <div className="mision__pregunta-grupo" role="group" aria-labelledby="mision-pregunta">
                        <p id="mision-pregunta" className="mision__pregunta">
                          <span className="mision__etiqueta">Predice</span> {pred.pregunta}
                        </p>
                        <div className="mision__opciones">
                          {pred.opciones.map((o) => (
                            <button
                              key={o.id}
                              className="boton boton--secundario boton--compacto"
                              type="button"
                              onClick={() => {
                                control.responder(o.id);
                                // El botón desaparece: el foco pasa al resultado, no al <body>
                                requestAnimationFrame(() => tarjeta.current?.focus({ preventScroll: true }));
                              }}
                            >
                              {o.texto}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : vistaPred === "resultado" && pred && opcionElegida ? (
                    <TarjetaResultado
                      ref={tarjeta}
                      eleccion={opcionElegida.texto}
                      bienPensado={bienPensado}
                      resultado={resultadoVivo}
                      esperando={pred.esperando}
                      explicacion={pred.explicacion}
                      alSeguir={() => {
                        control.cerrarPrediccion();
                        requestAnimationFrame(() => textoPaso.current?.focus({ preventScroll: true }));
                      }}
                    />
                  ) : logro ? (
                    <Logro texto={logro} />
                  ) : (
                    paso.idea && !espera && <p className="mision__idea">{paso.idea}</p>
                  )}
                  <p className="mision__texto" tabIndex={-1} ref={textoPaso}>
                    {espera ?? paso.texto}
                  </p>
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

/** «Qué acaba de pasar»: la acción unida a la idea */
function Logro({ texto }: { texto: string }) {
  return (
    <p className="mision__logro">
      <span className="mision__logro-marca" aria-hidden="true">
        ✓
      </span>{" "}
      {texto}
    </p>
  );
}

interface PropsResultado {
  ref: React.Ref<HTMLDivElement>;
  eleccion: string;
  bienPensado: boolean;
  /** Lo que pasa de verdad, en vivo (null: aún no se ve) */
  resultado: string | null;
  esperando: string;
  explicacion: string;
  alSeguir?(): void;
}

/** Tras «predice»: lo elegido, el resultado real (en vivo) y la frase que lo explica. Sin nota. */
function TarjetaResultado({ ref, eleccion, bienPensado, resultado, esperando, explicacion, alSeguir }: PropsResultado) {
  return (
    <div className="mision__resultado" tabIndex={-1} ref={ref} data-resultado={resultado ? "visto" : "esperando"}>
      <p className="mision__real">
        <span className="mision__etiqueta">Tu respuesta</span> {eleccion}. {resultado ?? esperando}
        {bienPensado && resultado && <span className="mision__bien"> ¡Bien pensado!</span>}
      </p>
      {resultado && <p className="mision__explicacion">{explicacion}</p>}
      {alSeguir && resultado && (
        <button className="boton boton--secundario boton--compacto" type="button" onClick={alSeguir}>
          Seguir
        </button>
      )}
    </div>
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
    const desde = performance.now();
    /** Algo que aparece después (un aviso, una miniatura) puede empujar el control detrás de la barra.
     *  Solo al empezar el paso, para no mover la página mientras la persona explora;
     *  si crece la barra, siempre (lo causa la guía, no la persona). */
    const reasegurar = (siempre = false) => {
      if (!actual || (!siempre && performance.now() - desde > REASEGURAR_MS)) return;
      const barra = document.querySelector("aside.mision")?.getBoundingClientRect();
      const o = actual.getBoundingClientRect();
      if (barra && o.bottom > barra.top) actual.scrollIntoView({ block: "nearest", behavior: reducido ? "auto" : "smooth" });
    };
    const obs = new MutationObserver(() => {
      cancelAnimationFrame(cuadro);
      cuadro = requestAnimationFrame(() => {
        aplicar();
        reasegurar();
      });
    });
    // Tras pintar: la barra ya midió su alto
    cuadro = requestAnimationFrame(aplicar);
    obs.observe(document.body, { childList: true, subtree: true });
    // Si la barra crece (la pregunta, «qué acaba de pasar»), que no tape el control:
    // «nearest» no mueve nada si ya se ve entero
    const barra = document.querySelector("aside.mision");
    let altoAntes = barra?.getBoundingClientRect().height ?? 0;
    const ro = new ResizeObserver(() => {
      const alto = barra?.getBoundingClientRect().height ?? 0;
      const crecio = alto > altoAntes + 1;
      altoAntes = alto;
      // La barra crece por la guía (la tarjeta del resultado puede llegar cuando quiera): siempre
      if (crecio) reasegurar(true);
    });
    if (barra) ro.observe(barra);
    return () => {
      ro.disconnect();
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
