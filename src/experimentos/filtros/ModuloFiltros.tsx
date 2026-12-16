import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Link } from "react-router-dom";
import { AvisoCamara, PantallaPermiso } from "../../camara/PantallaPermiso";
import { guardarPrevio, leerPrevio, type ResultadoPrevio } from "../../quiz/estado";
import { Cierre } from "../../quiz/Cierre";
import { Quiz } from "../../quiz/Quiz";
import { BotonAyudaVideo, BotonInstrucciones, Introduccion, useIntroduccion, type ContenidoIntro } from "../../componentes/Introduccion";
import { useCamara } from "../../camara/useCamara";
import { BarraMision } from "../../misiones/BarraMision";
import { useCuentas } from "../../misiones/useCuentas";
import { useMision } from "../../misiones/useMision";
import { useAnunciar } from "../../componentes/Anunciador";
import { TextoDecodificado } from "../../componentes/TextoDecodificado";
import { useFondoSutil } from "../../fondo/useFondoSutil";
import { useEnfocarAlEntrar } from "../../pantallas/useEnfocarAlEntrar";
import { track } from "../../servicios/analytics";
import { CuadriculaKernel } from "./CuadriculaKernel";
import { crearImagenEjemplo } from "./imagenEjemplo";
import { Inspector } from "./Inspector";
import { IDENTIDAD, PRESETS, detallePixel, formatear, presetDe, sumaKernel, type Kernel } from "./kernel";
import { MISION_FILTROS, type EstadoFiltros } from "./mision";
import { ALTO, ANCHO, crearProcesador, type EstadisticasFiltros, type Procesador } from "./procesador";
import "./filtros.css";

declare global {
  interface Window {
    /** Estadísticas del procesado, para medir rendimiento desde fuera */
    __filtros?: EstadisticasFiltros;
  }
}

type Fuente = "ninguna" | "camara" | "ejemplo";

/** Módulo «Filtros en vivo»: convolución 3×3 sobre la cámara */
const INTRO: ContenidoIntro = {
  proposito: MISION_FILTROS.proposito,
  analogia: MISION_FILTROS.analogia,
  aprender: (
    <>
      Cómo «ve» una computadora: una imagen es una tabla de números. Un filtro de 3×3 mezcla cada punto (píxel) con sus
      vecinos: resalta bordes, desenfoca o da relieve. Así empieza una IA que reconoce imágenes.
    </>
  ),
  pasos: [
    { icono: "camara", texto: "Activa la cámara: el video no sale de tu equipo." },
    { icono: "lista", texto: "Elige un filtro de ejemplo." },
    { icono: "cuadricula", texto: "Cambia los números de la cuadrícula y mira tu imagen." },
    { icono: "toque", texto: "Congela la imagen y toca un píxel para ver la cuenta." },
  ],
  meta: "Un filtro que resalte solo los bordes de tu cara o de tu mano.",
};

export default function ModuloFiltros() {
  useFondoSutil();
  const intro = useIntroduccion("convolution");
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  const video = useRef<HTMLVideoElement>(null);
  const camara = useCamara(video);
  const [fuente, setFuente] = useState<Fuente>("ninguna");

  // Métricas: inicio, y «completado» al editar la cuadrícula y usar un filtro listo
  const inicio = useRef(performance.now());
  const progreso = useRef({ iniciado: false, editado: false, preset: false, completado: false });
  const [completado, setCompletado] = useState(false);
  const [previo, setPrevio] = useState<ResultadoPrevio | null>(() => leerPrevio("convolution"));
  useEffect(() => {
    if (progreso.current.iniciado) return; // StrictMode monta dos veces en desarrollo
    progreso.current.iniciado = true;
    track("module_started", { module: "convolution" });
  }, []);
  const revisarCompletado = useCallback(() => {
    const p = progreso.current;
    if (p.completado || !p.editado || !p.preset) return;
    p.completado = true;
    setCompletado(true);
    track("module_completed", { module: "convolution", seconds: Math.round((performance.now() - inicio.current) / 1000) });
  }, []);
  // Misión guiada: cuenta lo que hace la persona (la guía compara con lo que había al empezar)
  const [cuentas, contar] = useCuentas(["presets", "ediciones", "pixeles", "bordes"] as const);
  const [quieta, setQuieta] = useState(false);
  const alEditar = useCallback(() => {
    progreso.current.editado = true;
    contar("ediciones");
    revisarCompletado();
  }, [revisarCompletado, contar]);
  const alPreset = useCallback(
    (id: string) => {
      track("preset_used", { preset: id });
      progreso.current.preset = true;
      contar("presets");
      if (id === "bordes") contar("bordes"); // la predicción de la guía
      revisarCompletado();
    },
    [revisarCompletado, contar],
  );
  const alPixel = useCallback(() => contar("pixeles"), [contar]);

  // Cada pedido de cámara tiene un número: si mientras tanto se eligió la
  // imagen de ejemplo, el permiso que llega tarde no cambia la fuente
  const pedido = useRef(0);
  const activarCamara = async () => {
    const mio = ++pedido.current;
    const resultado = await camara.activar();
    track("camera_permission", { result: resultado });
    if (resultado === "granted" && mio === pedido.current) setFuente("camara");
  };
  const usarEjemplo = () => {
    pedido.current++;
    camara.detener();
    setFuente("ejemplo");
  };

  const pidiendo = camara.estado === "pidiendo";
  // Una vez abierto, el laboratorio no se desmonta: los errores se muestran
  // dentro, sin perder el foco ni el filtro editado
  const enLaboratorio = fuente !== "ninguna";
  const error = camara.estado === "error" ? camara.error : null;

  const estadoMision = useMemo<EstadoFiltros>(
    () => ({ fuente, camara: camara.estado, ...cuentas, quieta }),
    [fuente, camara.estado, cuentas, quieta],
  );
  const mision = useMision("convolution", MISION_FILTROS, estadoMision, !intro.abierta && (enLaboratorio || previo !== null));

  return (
    <main>
      {/* El video no se muestra: se procesa en los lienzos. Nunca sale del dispositivo. */}
      <video ref={video} className="video-oculto" muted playsInline aria-hidden="true" tabIndex={-1} />
      <section className="modulo pantalla filtros" aria-labelledby="titulo-modulo">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-modulo" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>Filtros en vivo</TextoDecodificado>
          </h1>
          <BotonInstrucciones abierta={intro.abierta} alAbrir={intro.abrir} />
        </div>

        {intro.abierta && (
          <Introduccion
            modulo="convolution"
            titulo="Filtros en vivo"
            contenido={INTRO}
            reabierta={intro.reabierta}
            origen={intro.origen}
            alCerrar={intro.cerrar}
            alVerGuia={mision.modo === "guiada" ? undefined : mision.reiniciar}
          />
        )}

        <div className="modulo__contenido" data-tras-intro={intro.abierta || undefined}>
          {enLaboratorio ? (
            <Laboratorio
              video={video}
              fuente={fuente}
              camara={camara}
              alUsarCamara={activarCamara}
              alUsarEjemplo={usarEjemplo}
              alEditar={alEditar}
              alPreset={alPreset}
              alPixel={alPixel}
              alQuieta={setQuieta}
              alAyuda={intro.abrir}
              cierre={<Cierre modulo="convolution" completado={completado} previo={previo} resumen={MISION_FILTROS.resumen} />}
            />
          ) : previo === null ? (
            <Quiz
              modulo="convolution"
              modo="pre"
              alTerminar={(_, score, total) => {
                track("quiz_pre_score", { module: "convolution", score, total });
                guardarPrevio("convolution", { score, total });
                setPrevio({ score, total });
                requestAnimationFrame(() => titulo.current?.focus());
              }}
              alSaltar={() => {
                track("quiz_skipped", { module: "convolution" });
                guardarPrevio("convolution", "saltado");
                setPrevio("saltado");
                requestAnimationFrame(() => titulo.current?.focus());
              }}
            />
          ) : (
            <PantallaPermiso
              privacidad="El video se procesa aquí, en tu dispositivo. No se graba ni se envía a ningún lado."
              error={error}
              pidiendo={pidiendo}
              alActivar={() => void activarCamara()}
              alternativa={{ texto: "Probar sin cámara", alUsar: usarEjemplo }}
            >
              <p>
                Vas a ver tu cámara en blanco y negro y, al lado, la misma imagen pasada por un filtro de 9 números que tú
                controlas.
              </p>
            </PantallaPermiso>
          )}
        </div>
      </section>
      <BarraMision control={mision} />
    </main>
  );
}

interface PropsLaboratorio {
  video: React.RefObject<HTMLVideoElement | null>;
  fuente: Fuente;
  camara: ReturnType<typeof useCamara>;
  alUsarCamara(): Promise<void>;
  alUsarEjemplo(): void;
  alEditar(): void;
  alPreset(id: string): void;
  /** Se eligió un píxel para ver su cuenta (para la guía) */
  alPixel(): void;
  /** La imagen está quieta: congelada o de ejemplo (para la guía) */
  alQuieta(quieta: boolean): void;
  /** Reabre la introducción (el «?» sobre la imagen) */
  alAyuda(): void;
  /** Quiz final, opinión y compartir (al final del laboratorio) */
  cierre: React.ReactNode;
}

function Laboratorio({ video, fuente, camara, alUsarCamara, alUsarEjemplo, alEditar, alPreset, alPixel, alQuieta, alAyuda, cierre }: PropsLaboratorio) {
  const anunciar = useAnunciar();
  const lienzoOriginal = useRef<HTMLCanvasElement>(null);
  const lienzoResultado = useRef<HTMLCanvasElement>(null);
  const procesador = useRef<Procesador | null>(null);
  const tituloLab = useRef<HTMLHeadingElement>(null);

  const [kernel, setKernel] = useState<Kernel>(IDENTIDAD);
  const kernelActual = useRef(kernel);
  kernelActual.current = kernel;
  const [seleccion, setSeleccion] = useState(4);
  const [congelado, setCongelado] = useState(false);
  const [pixel, setPixel] = useState<{ x: number; y: number } | null>(null);
  const [cuadroFijo, setCuadroFijo] = useState(0); // sube cada vez que cambia la imagen fija
  const estatico = fuente === "ejemplo" || congelado;
  useEffect(() => alQuieta(estatico), [estatico, alQuieta]);

  // Procesador: uno por visita al laboratorio
  useEffect(() => {
    const p = crearProcesador(video.current!, lienzoOriginal.current!, lienzoResultado.current!, () => kernelActual.current);
    procesador.current = p;
    window.__filtros = p.stats;
    tituloLab.current?.focus(); // el botón «Activar cámara» ya no existe: el foco viene aquí
    return () => p.destruir();
  }, [video]);

  // Error de cámara dentro del laboratorio (se cortó, falló el cambio o la
  // reactivación, o se pidió desde la imagen de ejemplo): el foco va a «Reintentar»
  const errorCamara = camara.estado === "error" ? camara.error : null;
  const botonReintentar = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (errorCamara) botonReintentar.current?.focus();
  }, [errorCamara]);
  const pidiendo = camara.estado === "pidiendo";

  // Fuente: en vivo, congelado o imagen de ejemplo
  useEffect(() => {
    const p = procesador.current;
    if (!p) return;
    if (fuente === "ejemplo") {
      const img = crearImagenEjemplo();
      p.usarImagen(img, img.width, img.height);
      setCuadroFijo((n) => n + 1);
    } else if (congelado) {
      p.congelar();
      setCuadroFijo((n) => n + 1);
    } else if (camara.estado === "activa") {
      p.enVivo(camara.frontal); // la frontal, en espejo
    }
  }, [fuente, congelado, camara.estado, camara.frontal]);

  // Con la imagen quieta, el bucle no corre: repinta al editar el filtro
  useEffect(() => {
    if (estatico) procesador.current?.repintar();
  }, [kernel, estatico, cuadroFijo]);

  const cambiarCelda = (i: number, v: number) => {
    setKernel((k) => k.map((x, j) => (j === i ? v : x)));
    alEditar();
  };
  const usarPreset = (id: string, k: Kernel) => {
    setKernel(k);
    alPreset(id);
  };

  const congelar = () => {
    const nuevo = !congelado;
    setCongelado(nuevo);
    setPixel(null);
    // aria-pressed ya dice si está congelada: aquí solo la instrucción
    if (nuevo) anunciar("Toca un punto de la imagen para ver su cuenta.");
  };

  // «Tocar un píxel»
  const detalle = useMemo(
    () => (estatico && pixel && procesador.current ? detallePixel(procesador.current.grises, ANCHO, ALTO, kernel, pixel.x, pixel.y) : null),
    // cuadroFijo: los grises cambian al congelar otra vez
    [estatico, pixel, kernel, cuadroFijo],
  );
  const anunciarPixel = (x: number, y: number) => {
    const d = procesador.current && detallePixel(procesador.current.grises, ANCHO, ALTO, kernelActual.current, x, y);
    if (d) anunciar(`Píxel x ${x}, y ${y}: suma ${formatear(Math.round(d.suma * 100) / 100)}, se ve ${d.visible}.`);
    alPixel();
  };
  const tocando = useRef(false);
  const elegirConPuntero = (e: PointerEvent<HTMLDivElement>, final = false) => {
    if (!estatico) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.min(ANCHO - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * ANCHO)));
    const y = Math.min(ALTO - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * ALTO)));
    setPixel({ x, y });
    if (final) anunciarPixel(x, y);
  };
  const teclasImagen = (e: KeyboardEvent<HTMLDivElement>) => {
    const salto = e.shiftKey ? 10 : 1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-salto, 0], ArrowRight: [salto, 0], ArrowUp: [0, -salto], ArrowDown: [0, salto] };
    if (!(e.key in d)) return;
    e.preventDefault();
    const base = pixel ?? { x: ANCHO / 2, y: ALTO / 2 };
    const x = Math.min(ANCHO - 1, Math.max(0, base.x + d[e.key][0]));
    const y = Math.min(ALTO - 1, Math.max(0, base.y + d[e.key][1]));
    setPixel({ x, y });
    anunciarPixel(x, y);
  };

  const presetActivo = presetDe(kernel);
  const suma = sumaKernel(kernel);
  const sumaTexto =
    suma === 1
      ? "el brillo se mantiene."
      : suma === 0
        ? "las zonas lisas quedan negras."
        : suma < 0
          ? "casi todo se vuelve negro."
          : suma > 1
            ? "la imagen se aclara."
            : "la imagen se oscurece.";

  const marca = pixel && estatico && (
    <span
      className="filtros__marca"
      aria-hidden="true"
      style={{
        left: `${((pixel.x - 1) / ANCHO) * 100}%`,
        top: `${((pixel.y - 1) / ALTO) * 100}%`,
        width: `${(3 / ANCHO) * 100}%`,
        height: `${(3 / ALTO) * 100}%`,
      }}
    />
  );
  const propsImagen = (enfocable: boolean) => ({
    className: "filtros__imagen",
    "data-mision": enfocable ? "imagen" : undefined,
    "data-elegible": estatico || undefined,
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      if (!estatico) return;
      tocando.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      elegirConPuntero(e);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => tocando.current && elegirConPuntero(e),
    onPointerUp: (e: PointerEvent<HTMLDivElement>) => {
      if (tocando.current) elegirConPuntero(e, true);
      tocando.current = false;
    },
    onPointerCancel: () => (tocando.current = false),
    ...(enfocable && estatico
      ? {
          tabIndex: 0,
          role: "application",
          "aria-label": "Imagen quieta. Usa las flechas para elegir un píxel; con Mayúsculas, de 10 en 10.",
          onKeyDown: teclasImagen,
        }
      : {}),
  });

  return (
    <div className="filtros__lab">
      <p className="velo filtros__intro">
        Una convolución recorre la imagen con una cuadrícula de 3×3 números. En cada píxel, multiplica sus 9 vecinos por esos
        números y suma los resultados. Esa suma es el nuevo valor del píxel.
      </p>

      <div className="filtros__vista">
        <h2 className="solo-lector" id="titulo-imagenes" tabIndex={-1} ref={tituloLab}>
          Tu {fuente === "ejemplo" ? "imagen de ejemplo" : "cámara"} con el filtro
        </h2>
        <div className="filtros__imagenes">
          <figure className="filtros__figura">
            <div {...propsImagen(true)}>
              <canvas ref={lienzoOriginal} aria-hidden="true" />
              {marca}
            </div>
            {/* Fuera de la imagen (hermano, no hijo): tocarlo no elige un píxel */}
            <BotonAyudaVideo alAbrir={alAyuda} />
            <figcaption>Original</figcaption>
          </figure>
          <figure className="filtros__figura">
            <div {...propsImagen(false)}>
              <canvas ref={lienzoResultado} aria-hidden="true" />
              {marca}
            </div>
            <figcaption>Con tu filtro</figcaption>
          </figure>
        </div>

        {errorCamara && (
          <div className="filtros__error">
            <AvisoCamara error={errorCamara} />
            <div className="filtros__controles">
              <button ref={botonReintentar} className="boton boton--compacto" type="button" onClick={() => void alUsarCamara()}>
                Intentar de nuevo
              </button>
              {fuente === "camara" && (
                <button className="boton boton--secundario boton--compacto" type="button" onClick={alUsarEjemplo}>
                  Usar imagen de ejemplo
                </button>
              )}
            </div>
          </div>
        )}

        <div className="filtros__controles">
          {fuente === "camara" ? (
            <>
              <button className="boton boton--secundario boton--compacto" type="button" data-mision="congelar" aria-pressed={congelado} onClick={congelar}>
                Congelar imagen
              </button>
              {camara.variasCamaras && (
                <button
                  className="boton boton--secundario boton--compacto"
                  type="button"
                  disabled={camara.estado === "pidiendo"}
                  onClick={() => {
                    setCongelado(false);
                    setPixel(null);
                    void camara.cambiar();
                  }}
                >
                  Cambiar cámara
                </button>
              )}
            </>
          ) : (
            !errorCamara && (
              <button
                className="boton boton--secundario boton--compacto"
                type="button"
                aria-busy={pidiendo || undefined}
                onClick={() => !pidiendo && void alUsarCamara()}
              >
                {pidiendo ? "Esperando permiso…" : "Usar la cámara"}
              </button>
            )
          )}
        </div>
      </div>

      {estatico ? (
        <section className="panel filtros__inspector" aria-labelledby="titulo-inspector">
          <h2 id="titulo-inspector">Cómo se calcula un píxel</h2>
          {detalle ? (
            <Inspector detalle={detalle} kernel={kernel} />
          ) : (
            <p className="filtros__pista">Toca un punto de la imagen para ver su cuenta, paso a paso.</p>
          )}
        </section>
      ) : (
        <p className="filtros__pista velo">Congela la imagen y toca un punto para ver cómo se calcula ese píxel.</p>
      )}

      <section className="panel" aria-labelledby="titulo-kernel">
        <h2 id="titulo-kernel">Tu filtro</h2>
        <p className="filtros__ayuda">Toca un número y arrástralo hacia arriba o hacia abajo, o usa − y +.</p>
        <CuadriculaKernel kernel={kernel} seleccion={seleccion} alSeleccionar={setSeleccion} alCambiar={cambiarCelda} />
        <p className="filtros__suma mono">
          Suma de los números: <strong>{formatear(suma)}</strong>: {sumaTexto}
        </p>
        <button className="boton boton--secundario" type="button" onClick={() => setKernel(IDENTIDAD)}>
          Restablecer
        </button>
      </section>

      <section className="panel" aria-labelledby="titulo-presets">
        <h2 id="titulo-presets">Filtros listos</h2>
        <div className="presets" role="group" aria-labelledby="titulo-presets" data-mision="presets">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              className="boton boton--secundario boton--compacto preset"
              type="button"
              aria-pressed={presetActivo?.id === p.id}
              onClick={() => usarPreset(p.id, p.kernel)}
            >
              {p.nombre}
            </button>
          ))}
        </div>
        <p className="filtros__explicacion" aria-live="polite">
          {presetActivo ? (
            <>
              <strong>{presetActivo.nombre}.</strong> {presetActivo.explicacion}
            </>
          ) : (
            <>
              <strong>Filtro personalizado.</strong> Los números los elegiste tú.
            </>
          )}
        </p>
      </section>

      {cierre}

      <section className="panel siguiente" aria-labelledby="titulo-siguiente">
        <h2 id="titulo-siguiente" className="solo-lector">
          Y después
        </h2>
        <p>Esto es lo que hace la primera capa de una red que reconoce imágenes.</p>
        <Link className="boton" to="/modulo/camara">
          Siguiente: ¿Qué ve la cámara?
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </section>
    </div>
  );
}
