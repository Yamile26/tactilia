/* Módulo «Recta con la mano» (regresión lineal), en /modulo/recta.
 *
 * Pellizca en el aire (o toca) para poner puntos; mueve una recta con la mano
 * (o con el dedo) y mira cómo cambia el error. «Ajuste óptimo» la lleva a la
 * de mínimos cuadrados. Funciona igual sin cámara, con el dedo.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { AvisoCamara, PantallaPermiso } from "../../camara/PantallaPermiso";
import { useCamara } from "../../camara/useCamara";
import { useAnunciar } from "../../componentes/Anunciador";
import { BotonAyudaVideo, BotonInstrucciones, Introduccion, useIntroduccion, type ContenidoIntro } from "../../componentes/Introduccion";
import { TextoDecodificado } from "../../componentes/TextoDecodificado";
import { useFondo } from "../../fondo/contexto";
import { useFondoSutil } from "../../fondo/useFondoSutil";
import { useMovimientoReducido } from "../../lib/useMovimientoReducido";
import { usePantallaCompleta } from "../../lib/usePantallaCompleta";
import { ZOOM_COMPLETO, ZOOM_ESCENA } from "../../manos/geometria";
import type { Gesto } from "../../manos/gestos";
import type { Puntero } from "../../manos/puntero";
import { DEPURACION, PanelDepuracion } from "../../manos/PanelDepuracion";
import { useManos } from "../../manos/useManos";
import { useTactil } from "../../manos/useTactil";
import { useEnfocarAlEntrar } from "../../pantallas/useEnfocarAlEntrar";
import { Cierre } from "../../quiz/Cierre";
import { guardarPrevio, leerPrevio, type ResultadoPrevio } from "../../quiz/estado";
import { Quiz } from "../../quiz/Quiz";
import { track, type FuenteRecta } from "../../servicios/analytics";
import { crearGrafico, type Grafico } from "./grafico";
import { Interaccion, type EventoInteraccion, type Modo } from "./interaccion";
import { dibujarEscena, leerColores, type Colores } from "./lienzo";
import {
  cercaDelMinimo,
  corte,
  datosEjemplo,
  DOMINIO,
  formatear,
  MAX_PUNTOS,
  mezclar,
  minimosCuadrados,
  mse,
  rectaDesdeMB,
  suavizar,
  type Punto,
  type Recta,
} from "./regresion";
import "./recta.css";

declare global {
  interface Window {
    /** Estado del módulo, para las pruebas */
    __recta?: () => { puntos: Punto[]; recta: Recta; mse: number; minimo: number | null; modo: Modo; movida: boolean };
  }
}

type Fuente = "ninguna" | "camara" | "dedo";

const INTRO: ContenidoIntro = {
  aprender: (
    <>
      Cómo aprende una IA de los datos: busca la recta que mejor los sigue. «Mejor» quiere decir que se equivoca menos: la
      de menor error (el promedio de las distancias de los puntos a la recta, al cuadrado).
    </>
  ),
  pasos: [
    { icono: "mano", texto: "Activa la cámara o juega con el dedo: el video no sale de tu equipo." },
    { icono: "pellizco", texto: "Junta pulgar e índice (pellizco) o toca para poner puntos." },
    { icono: "recta", texto: "Pellizca para mover la recta; con la otra mano (o dos dedos), la inclinas." },
    { icono: "ojo", texto: "Mira cómo baja el error y compáralo con «Ajuste óptimo»." },
  ],
  meta: "Con 5 puntos o más, deja tú la recta con un error cerca del mínimo posible.",
};

const MODULO = "linear_regression" as const;

export default function ModuloRecta() {
  useFondoSutil();
  const intro = useIntroduccion(MODULO);
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  const video = useRef<HTMLVideoElement>(null);
  const camara = useCamara(video);
  const [fuente, setFuente] = useState<Fuente>("ninguna");
  const [previo, setPrevio] = useState<ResultadoPrevio | null>(() => leerPrevio(MODULO));

  const inicio = useRef(performance.now());
  const progreso = useRef({ iniciado: false, completado: false });
  const [completado, setCompletado] = useState(false);
  useEffect(() => {
    if (progreso.current.iniciado) return; // StrictMode monta dos veces en desarrollo
    progreso.current.iniciado = true;
    track("module_started", { module: MODULO });
  }, []);
  const completar = useCallback(() => {
    if (progreso.current.completado) return;
    progreso.current.completado = true;
    setCompletado(true);
    track("module_completed", { module: MODULO, seconds: Math.round((performance.now() - inicio.current) / 1000) });
  }, []);

  // Cada pedido de cámara tiene un número: si mientras tanto se eligió el dedo, el permiso tardío no cambia la fuente
  const pedido = useRef(0);
  const activarCamara = async () => {
    const mio = ++pedido.current;
    const resultado = await camara.activar();
    track("camera_permission", { result: resultado });
    if (resultado === "granted" && mio === pedido.current) setFuente("camara");
  };
  const usarDedo = () => {
    pedido.current++;
    camara.detener();
    setFuente("dedo");
  };

  const error = camara.estado === "error" ? camara.error : null;

  return (
    <main>
      {/* El video no se muestra tal cual: se dibuja en el lienzo, detrás del gráfico. Nunca sale del dispositivo. */}
      <video ref={video} className="video-oculto" muted playsInline aria-hidden="true" tabIndex={-1} />
      <section className="modulo pantalla recta" aria-labelledby="titulo-modulo">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-modulo" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>Recta con la mano</TextoDecodificado>
          </h1>
          <BotonInstrucciones abierta={intro.abierta} alAbrir={intro.abrir} />
        </div>

        {intro.abierta && (
          <Introduccion
            modulo={MODULO}
            titulo="Recta con la mano"
            contenido={INTRO}
            reabierta={intro.reabierta}
            origen={intro.origen}
            alCerrar={intro.cerrar}
          />
        )}

        <div className="modulo__contenido" data-tras-intro={intro.abierta || undefined}>
          {fuente !== "ninguna" ? (
            <Laboratorio
              video={video}
              fuente={fuente}
              camara={camara}
              alUsarCamara={activarCamara}
              alUsarDedo={usarDedo}
              alAyuda={intro.abrir}
              alCompletar={completar}
              cierre={<Cierre modulo={MODULO} completado={completado} previo={previo} />}
            />
          ) : previo === null ? (
            <Quiz
              modulo={MODULO}
              modo="pre"
              alTerminar={(_, score, total) => {
                track("quiz_pre_score", { module: MODULO, score, total });
                guardarPrevio(MODULO, { score, total });
                setPrevio({ score, total });
                requestAnimationFrame(() => titulo.current?.focus());
              }}
              alSaltar={() => {
                track("quiz_skipped", { module: MODULO });
                guardarPrevio(MODULO, "saltado");
                setPrevio("saltado");
                requestAnimationFrame(() => titulo.current?.focus());
              }}
            />
          ) : (
            <PantallaPermiso
              privacidad="El video y los puntos de tu mano se procesan aquí, en tu teléfono. No se graban ni se envían a ningún lado."
              error={error}
              pidiendo={camara.estado === "pidiendo"}
              alActivar={() => void activarCamara()}
              alternativa={{ texto: "Jugar con el dedo", alUsar: usarDedo }}
            >
              <p>
                Vas a ver tu cámara detrás de un gráfico. El teléfono sigue la punta de tu dedo índice: junta pulgar e índice
                en el aire para poner puntos y mover una recta.
              </p>
              <p className="recta__nota-descarga">
                La primera vez se descarga el detector de manos (unos 10 MB, una sola vez). Si prefieres no usar la cámara,
                juega con el dedo: es lo mismo.
              </p>
            </PantallaPermiso>
          )}
        </div>
      </section>
    </main>
  );
}

interface PropsLaboratorio {
  video: React.RefObject<HTMLVideoElement | null>;
  fuente: Fuente;
  camara: ReturnType<typeof useCamara>;
  alUsarCamara(): Promise<void>;
  alUsarDedo(): void;
  alAyuda(): void;
  alCompletar(): void;
  cierre: React.ReactNode;
}

interface Lectura {
  error: number;
  minimo: number | null;
  m: number;
  b: number;
  n: number;
  modo: Modo;
}

const leer = (i: Interaccion): Lectura => {
  const optima = minimosCuadrados(i.puntos);
  return {
    error: mse(i.puntos, i.recta),
    minimo: optima ? mse(i.puntos, optima) : null,
    m: i.recta.m,
    b: corte(i.recta),
    n: i.puntos.length,
    modo: i.modo,
  };
};

const NOMBRE_GESTO: Record<Gesto, string> = { pellizco: "pellizco", palma: "palma abierta", puno: "puño", ninguno: "mano" };
const MS_ANIMACION = 900;
const M_DESLIZADOR = 5;
const B_DESLIZADOR = { min: -10, max: 20 };

function Laboratorio({ video, fuente, camara, alUsarCamara, alUsarDedo, alAyuda, alCompletar, cierre }: PropsLaboratorio) {
  const anunciar = useAnunciar();
  const reducido = useMovimientoReducido();
  const escena = useRef<HTMLDivElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const tituloLab = useRef<HTMLHeadingElement>(null);
  const inter = useRef<Interaccion>(null as unknown as Interaccion);
  inter.current ??= new Interaccion();
  const grafico = useRef<Grafico>(crearGrafico(320, 240));
  const colores = useRef<Colores | null>(null);
  const sucio = useRef(true);
  const punterosMano = useRef<readonly Puntero[]>([]);
  const punterosTactil = useRef<readonly Puntero[]>([]);
  const [lectura, setLectura] = useState<Lectura>(() => leer(inter.current));
  const [mostrarMano, setMostrarMano] = useState(true);
  const [dosManos, setDosManos] = useState(false);
  const [vistas, setVistas] = useState({ n: 0, gesto: "ninguno" as Gesto });
  const [cursorTeclado, setCursorTeclado] = useState<Punto | null>(null);
  const animacion = useRef<{ desde: Recta; hasta: Recta; t0: number } | null>(null);
  const ajustadaPorBoton = useRef(false);

  const conCamara = fuente === "camara";
  const camaraActiva = conCamara && camara.estado === "activa";

  // ---------- Pantalla ancha y pantalla completa ----------
  // En el móvil, el video se amplía (se ve el centro: llegar a los bordes no
  // obliga a sacar la mano del cuadro). En pantalla ancha y en pantalla
  // completa, la escena toma la proporción del video y se ve el cuadro entero.
  const ancha = usePantallaAncha();
  const visor = useRef<HTMLDivElement>(null);
  const completa = usePantallaCompleta(visor);
  const cuadroEntero = ancha || completa.activa;
  const zoom = cuadroEntero ? ZOOM_COMPLETO : ZOOM_ESCENA;
  const aspecto = useAspectoVideo(video, camaraActiva);
  const videoEscena = useVideoEspejo(video, camaraActiva);
  // Con la cámara en pantalla ancha, el escenario lo ocupa casi todo: el fondo
  // animado se detiene (medido: le quita ~25 % de velocidad al detector)
  useFondoQuieto(camaraActiva && cuadroEntero);

  // Al entrar al laboratorio, el foco va a su título (el botón que lo abrió ya no existe)
  useEffect(() => tituloLab.current?.focus(), []);

  // ---------- Métricas (con espera: no un evento por punto o por arrastre) ----------
  const esperaPuntos = useRef(0);
  const esperaRecta = useRef(0);
  useEffect(
    () => () => {
      clearTimeout(esperaPuntos.current);
      clearTimeout(esperaRecta.current);
    },
    [],
  );
  const contarPuntos = (total: number) => {
    clearTimeout(esperaPuntos.current);
    esperaPuntos.current = window.setTimeout(() => track("points_added", { total }), 1500);
  };
  const contarRecta = (source: FuenteRecta) => {
    clearTimeout(esperaRecta.current);
    esperaRecta.current = window.setTimeout(() => track("line_moved", { source }), 1500);
  };

  // ---------- Avisos ----------
  const esperaAviso = useRef(0);
  const anunciarError = useCallback(() => {
    clearTimeout(esperaAviso.current);
    esperaAviso.current = window.setTimeout(() => {
      const l = leer(inter.current);
      anunciar(
        l.minimo === null
          ? `Error ${formatear(l.error)}. Pon al menos 2 puntos para comparar con el mínimo.`
          : `Error ${formatear(l.error)}. El mínimo posible es ${formatear(l.minimo)}.`,
      );
    }, 600);
  }, [anunciar]);
  useEffect(() => () => clearTimeout(esperaAviso.current), []);

  /** Tras un cambio hecho por la persona: ¿cumplió la meta? */
  const revisarMeta = useCallback(() => {
    const i = inter.current;
    if (i.puntos.length < 5 || !i.movida || ajustadaPorBoton.current) return;
    const optima = minimosCuadrados(i.puntos);
    if (optima && cercaDelMinimo(mse(i.puntos, i.recta), mse(i.puntos, optima))) alCompletar();
  }, [alCompletar]);

  const cambioDePersona = useCallback(() => {
    animacion.current = null;
    ajustadaPorBoton.current = false;
    sucio.current = true;
  }, []);

  // ---------- Punteros: mano y dedo, la misma lógica ----------
  const procesar = useCallback(() => {
    const i = inter.current;
    const ps = [...punterosMano.current, ...punterosTactil.current];
    const eventos: EventoInteraccion[] = i.procesar(ps, grafico.current, performance.now());
    if (i.agarrando()) cambioDePersona();
    for (const e of eventos) {
      if (e.tipo === "punto") {
        contarPuntos(e.total);
        anunciar(e.quitado ? `Punto quitado. Quedan ${e.total}.` : `Punto ${e.total} puesto.`);
        revisarMeta();
      } else if (e.tipo === "lleno") {
        anunciar(`Ya hay ${MAX_PUNTOS} puntos, el máximo. Toca uno para quitarlo.`);
      } else if (e.tipo === "recta_soltada") {
        contarRecta(e.fuente === "mano" ? "hand" : "touch");
        anunciarError();
        revisarMeta();
      } else if (e.tipo === "modo") {
        anunciar(e.modo === "recta" ? "Modo: mover la recta." : "Modo: poner puntos.");
      }
    }
    sucio.current = true;
  }, [anunciar, anunciarError, revisarMeta, cambioDePersona]);

  const alPunterosMano = useCallback(
    (ps: readonly Puntero[]) => {
      punterosMano.current = ps;
      procesar();
      const g = ps[0]?.gesto ?? "ninguno";
      setVistas((v) => (v.n === ps.length && v.gesto === g ? v : { n: ps.length, gesto: g }));
    },
    [procesar],
  );
  const alPunterosTactil = useCallback(
    (ps: readonly Puntero[]) => {
      punterosTactil.current = ps;
      procesar();
    },
    [procesar],
  );
  useTactil(escena, alPunterosTactil);
  const manos = useManos({
    video,
    escena,
    habilitado: conCamara,
    camaraActiva,
    espejo: camara.frontal,
    zoom,
    numManos: dosManos ? 2 : 1,
    alPunteros: alPunterosMano,
  });

  // ---------- Tamaño del lienzo ----------
  useEffect(() => {
    const el = escena.current;
    const c = lienzo.current;
    if (!el || !c) return;
    colores.current = leerColores();
    const ajustar = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = Math.round(r.width * dpr);
      c.height = Math.round(r.height * dpr);
      grafico.current = crearGrafico(r.width, r.height);
      sucio.current = true;
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // ---------- Bucle de dibujo ----------
  const estadoDibujo = useRef({ mostrarMano, cursorTeclado, camaraActiva, frontal: camara.frontal, zoom, cuadroEntero });
  estadoDibujo.current = { mostrarMano, cursorTeclado, camaraActiva, frontal: camara.frontal, zoom, cuadroEntero };
  useEffect(() => {
    sucio.current = true;
  }, [mostrarMano, cursorTeclado, camaraActiva, lectura.modo, zoom]);
  // Cambiar de cámara o la orientación cambia el cuadro: se rehace el gráfico
  useEffect(() => {
    sucio.current = true;
  }, [aspecto]);

  useEffect(() => {
    const c = lienzo.current!;
    const ctx = c.getContext("2d")!;
    let id = 0;
    let ultimaLectura = 0;
    let lecturaPendiente = true;
    let anterior = "";
    const paso = (ahora: number) => {
      id = requestAnimationFrame(paso);
      const i = inter.current;
      const a = animacion.current;
      if (a) {
        const t = Math.min(1, (ahora - a.t0) / MS_ANIMACION);
        i.fijarRecta(mezclar(a.desde, a.hasta, suavizar(t)), false);
        sucio.current = true;
        if (t >= 1) {
          animacion.current = null;
          anunciarError();
        }
      }
      const e = estadoDibujo.current;
      // La lectura (error, ecuación) se refresca como mucho 8 veces por segundo
      if (lecturaPendiente && ahora - ultimaLectura > 120) {
        lecturaPendiente = false;
        ultimaLectura = ahora;
        const l = leer(i);
        const clave = JSON.stringify(l);
        if (clave !== anterior) {
          anterior = clave;
          setLectura(l);
        }
      }
      // Solo se dibuja si algo cambió (un toque, la mano: ~10 veces por segundo).
      // El video va en su propio <video>, debajo: no obliga a redibujar.
      if (!sucio.current) return;
      lecturaPendiente = true;
      sucio.current = false;
      const g = grafico.current;
      const dpr = c.width / g.ancho || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dibujarEscena(ctx, {
        g,
        colores: colores.current ?? leerColores(),
        conVideo: e.camaraActiva,
        margenesTranslucidos: e.cuadroEntero,
        puntos: i.puntos,
        recta: i.recta,
        modo: i.modo,
        punteros: [...punterosMano.current, ...punterosTactil.current],
        agarreDe: (id) => i.agarreDe(id),
        mostrarMano: e.mostrarMano,
        cursorTeclado: i.modo === "puntos" ? e.cursorTeclado : null,
      });
    };
    id = requestAnimationFrame(paso);
    window.__recta = () => {
      const l = leer(inter.current);
      return { puntos: [...inter.current.puntos], recta: { ...inter.current.recta }, mse: l.error, minimo: l.minimo, modo: l.modo, movida: inter.current.movida };
    };
    return () => {
      cancelAnimationFrame(id);
      delete window.__recta;
    };
  }, [video, anunciarError]);

  // ---------- Acciones ----------
  const cambiarModo = (m: Modo) => {
    inter.current.cambiarModo(m);
    sucio.current = true;
    setLectura(leer(inter.current));
  };

  const ajusteOptimo = () => {
    const i = inter.current;
    const optima = minimosCuadrados(i.puntos);
    track("best_fit_clicked", { points: i.puntos.length });
    if (!optima) {
      anunciar("Hacen falta al menos 2 puntos con distinta x.");
      return;
    }
    ajustadaPorBoton.current = true;
    if (reducido) {
      i.fijarRecta(optima, false);
      sucio.current = true;
      anunciarError();
    } else {
      animacion.current = { desde: { ...i.recta }, hasta: optima, t0: performance.now() };
    }
  };

  const ponerEjemplo = () => {
    const i = inter.current;
    for (const p of datosEjemplo()) if (!i.ponerPunto(p)) break;
    sucio.current = true;
    contarPuntos(i.puntos.length);
    anunciar(`Datos de ejemplo puestos: ${i.puntos.length} puntos.`);
  };

  const quitarUltimo = () => {
    const i = inter.current;
    if (!i.puntos.length) return;
    i.puntos.pop();
    sucio.current = true;
    anunciar(`Punto quitado. Quedan ${i.puntos.length}.`);
  };

  const borrarPuntos = () => {
    inter.current.puntos = [];
    sucio.current = true;
    anunciar("Puntos borrados.");
  };

  /** Deslizadores y teclado */
  const fijarPorControles = (r: Recta) => {
    inter.current.fijarRecta(r);
    cambioDePersona();
    contarRecta("controls");
    anunciarError();
    revisarMeta();
  };
  const fijarM = (m: number) => fijarPorControles(rectaDesdeMB(m, corte(inter.current.recta)));
  const fijarB = (b: number) => fijarPorControles(rectaDesdeMB(inter.current.recta.m, b));

  const teclasEscena = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = inter.current;
    const grande = e.shiftKey;
    if (i.modo === "puntos") {
      const paso = grande ? 2 : 0.5;
      const d: Record<string, [number, number]> = { ArrowLeft: [-paso, 0], ArrowRight: [paso, 0], ArrowUp: [0, paso], ArrowDown: [0, -paso] };
      const base = cursorTeclado ?? { x: DOMINIO / 2, y: DOMINIO / 2 };
      if (e.key in d) {
        e.preventDefault();
        const c = { x: Math.min(DOMINIO, Math.max(0, base.x + d[e.key][0])), y: Math.min(DOMINIO, Math.max(0, base.y + d[e.key][1])) };
        setCursorTeclado(c);
        anunciar(`x ${formatear(c.x, 1)}, y ${formatear(c.y, 1)}`);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        const j = i.puntos.findIndex((p) => Math.hypot(p.x - base.x, p.y - base.y) < 0.3);
        if (j >= 0) {
          i.puntos.splice(j, 1);
          anunciar(`Punto quitado. Quedan ${i.puntos.length}.`);
        } else if (i.ponerPunto(base)) {
          anunciar(`Punto ${i.puntos.length} puesto en x ${formatear(base.x, 1)}, y ${formatear(base.y, 1)}.`);
          contarPuntos(i.puntos.length);
        } else anunciar(`Ya hay ${MAX_PUNTOS} puntos, el máximo.`);
        setCursorTeclado(base);
        sucio.current = true;
        revisarMeta();
      }
      return;
    }
    const r = i.recta;
    const pm = grande ? 0.5 : 0.1;
    const pb = grande ? 1 : 0.2;
    const cambios: Record<string, Recta> = {
      ArrowLeft: rectaDesdeMB(r.m - pm, corte(r)),
      ArrowRight: rectaDesdeMB(r.m + pm, corte(r)),
      ArrowUp: { ...r, py: r.py + pb },
      ArrowDown: { ...r, py: r.py - pb },
    };
    if (e.key in cambios) {
      e.preventDefault();
      fijarPorControles(cambios[e.key]);
    }
  };

  const ecuacion = `y = ${formatear(lectura.m)}·x ${lectura.b >= 0 ? "+" : "−"} ${formatear(Math.abs(lectura.b))}`;
  const pctError = lectura.minimo !== null && lectura.error > 0 ? Math.min(1, lectura.minimo / lectura.error) : lectura.n ? 1 : 0;
  const errorCamara = camara.estado === "error" ? camara.error : null;
  const instruccion =
    lectura.modo === "puntos"
      ? conCamara
        ? "Pellizca (o toca) en el gráfico para poner un punto; sobre un punto, lo quitas."
        : "Toca el gráfico para poner un punto; sobre un punto, lo quitas."
      : conCamara
        ? "Pellizca para mover la recta; con la otra mano (o sobre el rombo), la inclinas."
        : "Arrastra para mover la recta; con un segundo dedo (o el rombo), la inclinas.";

  return (
    <div className="recta__lab">
      <div className="recta__columna-escena">
        <h2 className="solo-lector" id="titulo-escena" tabIndex={-1} ref={tituloLab}>
          Gráfico: tus puntos y la recta
        </h2>
        <div
          ref={visor}
          className={`recta__visor${completa.activa ? " recta__visor--completa" : ""}${completa.simulada ? " recta__visor--simulada" : ""}`}
          style={{ "--aspecto": aspecto } as CSSProperties}
        >
          <div
            ref={escena}
            className="recta__escena"
            tabIndex={0}
            role="application"
            aria-roledescription="gráfico"
            aria-label={
              lectura.modo === "puntos"
                ? "Gráfico. Usa las flechas para mover el cursor y Enter para poner o quitar un punto."
                : "Gráfico. Flechas izquierda y derecha: inclinar la recta. Arriba y abajo: subirla o bajarla."
            }
            onKeyDown={teclasEscena}
            onFocus={() => lectura.modo === "puntos" && !cursorTeclado && setCursorTeclado({ x: DOMINIO / 2, y: DOMINIO / 2 })}
            onBlur={() => setCursorTeclado(null)}
          >
            {/* La imagen de la cámara: object-fit cover + scale(zoom) desde el centro
                es exactamente rectVideo (geometria.ts), lo que usa la mano */}
            <video
              ref={videoEscena}
              className="recta__video"
              muted
              playsInline
              aria-hidden="true"
              tabIndex={-1}
              hidden={!camaraActiva}
              style={{ transform: `scale(${camara.frontal ? -zoom : zoom}, ${zoom})` }}
            />
            <canvas ref={lienzo} aria-hidden="true" />
          </div>
          {/* Fuera de la escena (hermanos): tocarlos no pone un punto */}
          {/* La ayuda es un diálogo fuera del visor: en pantalla completa no se vería */}
          {!completa.activa && <BotonAyudaVideo alAbrir={alAyuda} />}
          <button
            className="recta__completa"
            type="button"
            aria-pressed={completa.activa}
            aria-label={completa.activa ? "Salir de pantalla completa" : "Pantalla completa"}
            title={completa.activa ? "Salir de pantalla completa (Esc)" : "Pantalla completa"}
            onClick={() => void completa.alternar()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {completa.activa ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </svg>
            <span className="recta__completa-texto">{completa.activa ? "Salir" : "Pantalla completa"}</span>
          </button>
          {/* En pantalla completa la columna lateral no se ve: el error, encima del gráfico */}
          {completa.activa && (
            <p className="recta__flotante mono" aria-hidden="true">
              Error {lectura.n ? formatear(lectura.error) : "—"} · mínimo {lectura.minimo === null ? "—" : formatear(lectura.minimo)} ·{" "}
              {lectura.modo === "puntos" ? "poner puntos" : "mover recta"}
            </p>
          )}
        </div>

      </div>

      <div className="recta__columna-panel">
        {/* Lo principal: en el móvil, justo bajo el gráfico (se ve sin desplazar); en pantalla ancha, arriba de la columna lateral */}
        <div className="recta__acciones">
          <fieldset className="segmentado recta__modo">
            <legend className="solo-lector">Qué hace el toque o el pellizco</legend>
            {(
              [
                ["puntos", "Poner puntos"],
                ["recta", "Mover recta"],
              ] as const
            ).map(([valor, texto]) => (
              <label key={valor}>
                <input type="radio" name="modo-recta" value={valor} checked={lectura.modo === valor} onChange={() => cambiarModo(valor)} />
                {texto}
              </label>
            ))}
          </fieldset>
          <button className="boton recta__optimo" type="button" aria-disabled={lectura.minimo === null || undefined} onClick={ajusteOptimo}>
            Ajuste óptimo
          </button>
        </div>

        <div className="recta__lectura" aria-label="Error de la recta">
          <div className="recta__error">
            <span className="recta__etiqueta">Error (MSE)</span>
            <strong className="mono">{lectura.n ? formatear(lectura.error) : "—"}</strong>
          </div>
          <div className="recta__error recta__error--minimo">
            <span className="recta__etiqueta">Mínimo</span>
            <strong className="mono">{lectura.minimo === null ? "—" : formatear(lectura.minimo)}</strong>
          </div>
          <div
            className="recta__medidor"
            role="meter"
            aria-label="Qué tan cerca está tu recta de la mejor"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pctError * 100)}
            aria-valuetext={lectura.minimo === null ? "Faltan puntos" : `${Math.round(pctError * 100)} % de la mejor`}
          >
            <span style={{ "--p": `${Math.round(pctError * 100)}%` } as CSSProperties} />
          </div>
          <p className="recta__ecuacion mono">
            <span>{ecuacion}</span> <span>
              {lectura.n} {lectura.n === 1 ? "punto" : "puntos"}
            </span>
          </p>
        </div>

        <EstadoManos
          conCamara={conCamara}
          camara={camara}
          manos={manos}
          vistas={vistas}
          errorCamara={errorCamara}
          alUsarCamara={alUsarCamara}
          alUsarDedo={alUsarDedo}
        />

        <section className="panel recta__controles" aria-labelledby="titulo-controles">
          <h2 id="titulo-controles">Cómo se juega</h2>
          <p className="recta__instruccion">{instruccion}</p>
          {conCamara && <p className="recta__instruccion texto-suave">Con la mano: un puño sostenido 1 segundo cambia de modo.</p>}
          <div className="recta__botones">
            <button className="boton boton--secundario boton--compacto" type="button" onClick={ponerEjemplo} disabled={lectura.n >= MAX_PUNTOS}>
              Datos de ejemplo
            </button>
            <button className="boton boton--secundario boton--compacto" type="button" onClick={quitarUltimo} disabled={!lectura.n}>
              Quitar el último
            </button>
            <button className="boton boton--secundario boton--compacto" type="button" onClick={borrarPuntos} disabled={!lectura.n}>
              Borrar puntos
            </button>
          </div>
          {conCamara && (
            <div className="recta__botones">
              <button className="boton boton--secundario boton--compacto" type="button" aria-pressed={mostrarMano} onClick={() => setMostrarMano((v) => !v)}>
                Ver los puntos de la mano
              </button>
              <button className="boton boton--secundario boton--compacto" type="button" aria-pressed={dosManos} onClick={() => setDosManos((v) => !v)}>
                Usar dos manos
              </button>
            </div>
          )}
        </section>

        <section className="panel" aria-labelledby="titulo-ajustes">
          <h2 id="titulo-ajustes">La recta en números</h2>
          <Deslizador
            id="control-m"
            etiqueta="Inclinación (m)"
            valor={lectura.m}
            min={-M_DESLIZADOR}
            max={M_DESLIZADOR}
            paso={0.05}
            alCambiar={fijarM}
          />
          <Deslizador id="control-b" etiqueta="Altura en x = 0 (b)" valor={lectura.b} min={B_DESLIZADOR.min} max={B_DESLIZADOR.max} paso={0.1} alCambiar={fijarB} />
        </section>

        <section className="panel recta__explicacion" aria-labelledby="titulo-error">
          <h2 id="titulo-error">¿Qué es el error?</h2>
          <p>
            Cada línea punteada es un <strong>residuo</strong>: cuánto se equivoca la recta con ese punto. El error (MSE) eleva
            cada residuo al cuadrado y saca el promedio: así un fallo grande pesa mucho más que varios pequeños.
          </p>
          <p>
            La «mejor» recta es la que deja el error más bajo posible con todos los puntos a la vez. Eso hace una IA al aprender:
            prueba cambios y se queda con los que bajan el error. «Ajuste óptimo» la calcula de una vez (mínimos cuadrados).
          </p>
        </section>

        {cierre}

        <section className="panel siguiente" aria-labelledby="titulo-siguiente">
          <h2 id="titulo-siguiente" className="solo-lector">
            Y después
          </h2>
          <p>Con muchos datos y muchas rectas juntas, esto mismo es el corazón de una red neuronal.</p>
          <Link className="boton boton--secundario" to="/">
            Volver a los experimentos
          </Link>
        </section>
      </div>
      {DEPURACION && <PanelDepuracion estado={conCamara ? manos.estado : "sin cámara (dedo)"} errorCamara={errorCamara && `cámara: ${errorCamara}`} />}
    </div>
  );
}

interface PropsEstado {
  conCamara: boolean;
  camara: ReturnType<typeof useCamara>;
  manos: ReturnType<typeof useManos>;
  vistas: { n: number; gesto: Gesto };
  errorCamara: ReturnType<typeof useCamara>["error"];
  alUsarCamara(): Promise<void>;
  alUsarDedo(): void;
}

const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Qué pasa con la cámara y el detector de manos, y qué hacer */
function EstadoManos({ conCamara, camara, manos, vistas, errorCamara, alUsarCamara, alUsarDedo }: PropsEstado) {
  const reintentar = useRef<HTMLButtonElement>(null);
  const hayError = Boolean(errorCamara) || manos.estado === "error";
  useEffect(() => {
    if (hayError) reintentar.current?.focus();
  }, [hayError]);

  if (!conCamara) {
    return (
      <div className="recta__estado">
        <p>Sin cámara: juegas con el dedo.</p>
        <button className="boton boton--secundario boton--compacto" type="button" disabled={camara.estado === "pidiendo"} onClick={() => void alUsarCamara()}>
          {camara.estado === "pidiendo" ? "Esperando permiso…" : "Usar la cámara"}
        </button>
        {errorCamara && <AvisoCamara error={errorCamara} />}
      </div>
    );
  }
  if (errorCamara) {
    return (
      <div className="recta__estado">
        <AvisoCamara error={errorCamara} />
        <div className="recta__botones">
          <button ref={reintentar} className="boton boton--compacto" type="button" onClick={() => void alUsarCamara()}>
            Intentar de nuevo
          </button>
          <button className="boton boton--secundario boton--compacto" type="button" onClick={alUsarDedo}>
            Seguir con el dedo
          </button>
        </div>
      </div>
    );
  }
  if (manos.estado === "error") {
    return (
      <div className="recta__estado">
        <div className="aviso" role="alert">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M12 7v6M12 16.5v.5" />
          </svg>
          <p>
            <strong>{manos.error === "descarga" ? "No se pudo descargar el detector de manos" : "El detector de manos no pudo arrancar"}</strong>
            <br />
            <span>
              {manos.error === "descarga" ? "Revisa tu conexión y vuelve a intentarlo." : "Vuelve a intentarlo o recarga la página."} Mientras
              tanto, el dedo funciona.
            </span>
          </p>
        </div>
        <div className="recta__botones">
          <button ref={reintentar} className="boton boton--compacto" type="button" onClick={manos.reintentar}>
            Reintentar
          </button>
          <button className="boton boton--secundario boton--compacto" type="button" onClick={alUsarDedo}>
            Seguir con el dedo
          </button>
        </div>
      </div>
    );
  }
  if (manos.estado === "descargando" || manos.estado === "apagado") {
    const { recibidos, total } = manos.progreso;
    const pct = total ? Math.round((recibidos / total) * 100) : 0;
    const texto = total ? `Descargando el detector de manos: ${mb(recibidos)} de ${mb(total)} MB` : "Descargando el detector de manos";
    return (
      <div className="recta__estado carga">
        <div className="carga__fila">
          <span>{texto}</span>
          <span className="mono" aria-hidden="true">
            {pct} %
          </span>
        </div>
        <div className="carga__pista" role="progressbar" aria-label="Descarga del detector de manos" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-valuetext={`${pct} %. ${texto}`}>
          <span style={{ "--p": `${pct}%` } as CSSProperties} />
        </div>
        <p className="texto-suave">Una sola vez. Mientras tanto, ya puedes usar el dedo.</p>
      </div>
    );
  }
  if (manos.estado === "preparando" || camara.estado !== "activa") {
    return (
      <div className="recta__estado">
        <p>{camara.estado === "pidiendo" ? "Esperando permiso…" : "Preparando el detector en tu teléfono…"}</p>
      </div>
    );
  }
  return (
    <div className="recta__estado">
      <p>
        {vistas.n === 0 ? "Muestra tu mano a la cámara." : vistas.n === 1 ? `Veo tu mano: ${NOMBRE_GESTO[vistas.gesto]}.` : "Veo tus dos manos."}
        {manos.delegado === "CPU" && <span className="texto-suave"> Tu equipo usa la CPU: la mano puede ir un poco más lenta.</span>}
      </p>
      {camara.variasCamaras && (
        <button className="boton boton--secundario boton--compacto" type="button" onClick={() => void camara.cambiar()}>
          Cambiar cámara
        </button>
      )}
    </div>
  );
}

interface PropsDeslizador {
  id: string;
  etiqueta: string;
  valor: number;
  min: number;
  max: number;
  paso: number;
  alCambiar(v: number): void;
}

function Deslizador({ id, etiqueta, valor, min, max, paso, alCambiar }: PropsDeslizador) {
  const v = Math.min(max, Math.max(min, valor));
  const pct = ((v - min) / (max - min)) * 100;
  const redondear = (x: number) => Math.round(Math.min(max, Math.max(min, x)) / paso) * paso;
  return (
    <div className="deslizador recta__deslizador">
      <div className="deslizador__cabecera">
        <label htmlFor={id}>{etiqueta}</label>
        <output className="deslizador__valor" htmlFor={id} aria-hidden="true">
          {formatear(valor)}
        </output>
      </div>
      <div className="recta__fila-deslizador">
        <button
          className="boton boton--secundario boton--compacto recta__paso"
          type="button"
          aria-label={`Bajar ${etiqueta}`}
          aria-disabled={v <= min || undefined}
          onClick={() => v > min && alCambiar(redondear(v - paso * 2))}
        >
          −
        </button>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={paso}
          value={v}
          aria-valuetext={formatear(valor)}
          style={{ "--pct": `${pct}%` } as CSSProperties}
          onChange={(e) => alCambiar(Number(e.target.value))}
        />
        <button
          className="boton boton--secundario boton--compacto recta__paso"
          type="button"
          aria-label={`Subir ${etiqueta}`}
          aria-disabled={v >= max || undefined}
          onClick={() => v < max && alCambiar(redondear(v + paso * 2))}
        >
          +
        </button>
      </div>
    </div>
  );
}

/** ¿Pantalla ancha (≥ 900 px)? La misma frontera que recta.css */
function usePantallaAncha() {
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
function useAspectoVideo(video: RefObject<HTMLVideoElement | null>, activa: boolean) {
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
function useVideoEspejo(origen: RefObject<HTMLVideoElement | null>, activa: boolean) {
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
function useFondoQuieto(activo: boolean) {
  const { control, pausado } = useFondo();
  useEffect(() => {
    if (!control || !activo) return;
    control.setPausa(true);
    return () => control.setPausa(pausado);
  }, [control, activo, pausado]);
}
