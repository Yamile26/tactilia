/* Módulo «Bajar la montaña» (descenso de gradiente), en /modulo/descenso.
 *
 * El error es un paisaje: un mapa de contornos de L(a, b). La persona mueve
 * una bolita con la mano (pellizco) o el dedo, y la suelta (palma abierta o
 * «Soltar») para que baje sola, paso a paso: punto − tasa × gradiente. Con dos
 * manos, la distancia entre ellas da la tasa de aprendizaje (o el control
 * deslizante). Dos niveles: un valle simple y un paisaje con varios valles.
 *
 * Rendimiento: el mapa se pinta una vez por nivel y tamaño en un lienzo fuera
 * de pantalla (lienzo.ts); en marcha solo se redibuja la capa de arriba.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { PantallaPermiso } from "../../camara/PantallaPermiso";
import { useCamara } from "../../camara/useCamara";
import { useAnunciar } from "../../componentes/Anunciador";
import { BotonAyudaVideo, BotonInstrucciones, Introduccion, useIntroduccion, type ContenidoIntro } from "../../componentes/Introduccion";
import { TextoDecodificado } from "../../componentes/TextoDecodificado";
import { useFondoSutil } from "../../fondo/useFondoSutil";
import { useMovimientoReducido } from "../../lib/useMovimientoReducido";
import { usePantallaCompleta } from "../../lib/usePantallaCompleta";
import { EstadoManos } from "../../manos/EstadoManos";
import { BarraMision } from "../../misiones/BarraMision";
import { useCuentas } from "../../misiones/useCuentas";
import { useMision } from "../../misiones/useMision";
import { ZOOM_ESCENA } from "../../manos/geometria";
import type { Gesto } from "../../manos/gestos";
import { DEPURACION, PanelDepuracion } from "../../manos/PanelDepuracion";
import type { Puntero } from "../../manos/puntero";
import { useManos } from "../../manos/useManos";
import { useTactil } from "../../manos/useTactil";
import { useFondoQuieto, usePantallaAncha, useVideoEspejo } from "../../manos/vista";
import { useEnfocarAlEntrar } from "../../pantallas/useEnfocarAlEntrar";
import { Cierre } from "../../quiz/Cierre";
import { guardarPrevio, leerPrevio, type ResultadoPrevio } from "../../quiz/estado";
import { tieneQuiz } from "../../quiz/preguntas";
import { Quiz } from "../../quiz/Quiz";
import { track, type FuenteSoltar, type FuenteTasa } from "../../servicios/analytics";
import { Control } from "./control";
import {
  avanzar,
  diagnosticar,
  dondeTermino,
  formatear,
  fraccionDesdeTasa,
  nuevoRecorrido,
  PASOS_POR_SEGUNDO,
  pasos as contarPasos,
  redondearTasa,
  TASA,
  tasaDesdeFraccion,
  type Diagnostico,
  type Recorrido,
} from "./descenso";
import { copiarMapa, dibujarCapa, estadisticasMapa, leerColores, mapaPintado, vaciarMapas, type Colores } from "./lienzo";
import { crearMapa, type Mapa } from "./mapa";
import { MISION_DESCENSO, type EstadoDescenso } from "./mision";
import { limitarAlMapa, PAISAJES, type Nivel, type Punto } from "./paisajes";
import "./descenso.css";

type Fase = "explorando" | "corriendo" | "pausado" | "terminado";

interface Meta {
  /** La bolita llegó al fondo del valle simple */
  fondo: boolean;
  /** Se salió del mapa con una tasa alta */
  fuera: boolean;
  /** Terminó un recorrido en el paisaje de varios valles */
  valles: boolean;
}

declare global {
  interface Window {
    /** Estado del módulo, para las pruebas y para medir */
    __descenso?: () => {
      nivel: Nivel;
      bolita: Punto;
      fase: Fase;
      pasos: number;
      error: number;
      tasa: number;
      final: Recorrido["final"];
      diagnostico: Diagnostico | null;
      meta: Meta;
      local: boolean;
      /** Desde dónde empezó el recorrido actual */
      origen: Punto | null;
      mapa: typeof estadisticasMapa;
      capa: { dibujos: number; msMedio: number };
    };
  }
}

type Fuente = "ninguna" | "camara" | "dedo";

const INTRO: ContenidoIntro = {
  proposito: MISION_DESCENSO.proposito,
  analogia: MISION_DESCENSO.analogia,
  aprender: (
    <>
      Cómo aprende una IA: el error es un paisaje y aprender es bajar la montaña. En cada paso mira hacia dónde baja el
      terreno (lo contrario del gradiente) y avanza un poco. Cuánto avanza lo decide la tasa de aprendizaje.
    </>
  ),
  pasos: [
    { icono: "mano", texto: "Activa la cámara o juega con el dedo: el video no sale de tu equipo." },
    { icono: "pellizco", texto: "Pellizca (o toca) para mover la bolita y busca a ojo el punto más bajo." },
    { icono: "montana", texto: "Abre la mano (o toca «Soltar») y mira cómo baja sola, paso a paso." },
    { icono: "tasa", texto: "Separa o junta tus dos manos (o usa el control) para cambiar la tasa." },
  ],
  meta: "Llega al fondo del valle, haz que la bolita se salga con una tasa muy alta y prueba el paisaje de varios valles.",
};

const MODULO = "gradient_descent" as const;

const CUENTAS_MISION = ["movidas", "soltadas", "cambiosTasa", "soltadasOtraTasa"] as const;
type CuentaMision = (typeof CUENTAS_MISION)[number];

export default function ModuloDescenso() {
  useFondoSutil();
  const intro = useIntroduccion(MODULO);
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  const video = useRef<HTMLVideoElement>(null);
  const camara = useCamara(video);
  const [fuente, setFuente] = useState<Fuente>("ninguna");
  const [previo, setPrevio] = useState<ResultadoPrevio | null>(() => leerPrevio(MODULO));
  // Sin preguntas (tieneQuiz), el módulo se salta el quiz previo
  const conQuiz = tieneQuiz(MODULO);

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

  // Misión guiada: cuenta lo que hace la persona (la guía compara con lo que había al empezar)
  const [cuentas, contar] = useCuentas(CUENTAS_MISION);
  const [final, setFinal] = useState<EstadoDescenso["final"]>(null);
  const estadoMision = useMemo<EstadoDescenso>(
    () => ({ fuente, camara: camara.estado, ...cuentas, final }),
    [fuente, camara.estado, cuentas, final],
  );
  const mision = useMision(MODULO, MISION_DESCENSO, estadoMision, !intro.abierta && (fuente !== "ninguna" || previo !== null || !conQuiz));

  return (
    <main>
      {/* El video que lee el detector: no se muestra. Nunca sale del dispositivo. */}
      <video ref={video} className="video-oculto" muted playsInline aria-hidden="true" tabIndex={-1} />
      <section className="modulo pantalla descenso" aria-labelledby="titulo-modulo">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-modulo" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>Bajar la montaña</TextoDecodificado>
          </h1>
          <BotonInstrucciones abierta={intro.abierta} alAbrir={intro.abrir} />
        </div>

        {intro.abierta && (
          <Introduccion
            modulo={MODULO}
            titulo="Bajar la montaña"
            contenido={INTRO}
            reabierta={intro.reabierta}
            origen={intro.origen}
            alCerrar={intro.cerrar}
            alVerGuia={mision.modo === "guiada" ? undefined : mision.reiniciar}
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
              alContar={contar}
              alFinal={setFinal}
              cierre={<Cierre modulo={MODULO} completado={completado} previo={previo} resumen={MISION_DESCENSO.resumen} />}
            />
          ) : previo === null && conQuiz ? (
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
                Vas a ver un mapa de colores: es el error. Abajo (oscuro) se equivoca poco; arriba (claro), mucho. El teléfono
                sigue tu mano: pellizca para mover la bolita, abre la mano para soltarla y usa las dos manos para la tasa.
              </p>
              <p className="descenso__nota-descarga">
                La primera vez se descarga el detector de manos (unos 10 MB, una sola vez). Si prefieres no usar la cámara,
                juega con el dedo: es lo mismo.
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
  alUsarDedo(): void;
  alAyuda(): void;
  alCompletar(): void;
  /** Para la guía: se movió la bolita, se soltó, se cambió la tasa */
  alContar(que: CuentaMision): void;
  /** Cómo terminó el recorrido de ahora (null: no hay o sigue): la predicción de la guía lo mira */
  alFinal(final: EstadoDescenso["final"]): void;
  cierre: React.ReactNode;
}

interface Lectura {
  fase: Fase;
  error: number;
  pasos: number;
  diagnostico: Diagnostico | null;
  /** El error más bajo encontrado moviendo la bolita a mano, en este nivel */
  mejorAOjo: number | null;
  /** Terminó en un mínimo local (nivel 2) */
  local: boolean;
}

const MS_LECTURA = 120;
const nPasos = (k: number) => `${k} ${k === 1 ? "paso" : "pasos"}`;

function Laboratorio({ video, fuente, camara, alUsarCamara, alUsarDedo, alAyuda, alCompletar, alContar, alFinal, cierre }: PropsLaboratorio) {
  const anunciar = useAnunciar();
  const reducido = useMovimientoReducido();
  const escena = useRef<HTMLDivElement>(null);
  const lienzoMapa = useRef<HTMLCanvasElement>(null);
  const lienzoCapa = useRef<HTMLCanvasElement>(null);
  const tituloLab = useRef<HTMLHeadingElement>(null);
  const mapa = useRef<Mapa>(crearMapa(320, 240));
  const colores = useRef<Colores | null>(null);
  const control = useRef(new Control());
  const sucio = useRef(true);
  const punterosMano = useRef<readonly Puntero[]>([]);
  const punterosTactil = useRef<readonly Puntero[]>([]);

  // ---------- Estado de la simulación (en refs: cambia por cuadro) ----------
  const [nivel, setNivel] = useState<Nivel>(1);
  const nivelRef = useRef<Nivel>(1);
  const bolita = useRef<Punto>({ ...PAISAJES[1].inicio });
  /** Desde dónde se soltó por última vez (adonde vuelve «Reiniciar») */
  const salida = useRef<Punto | null>(null);
  const recorrido = useRef<Recorrido | null>(null);
  const fase = useRef<Fase>("explorando");
  const ultimoPaso = useRef(0);
  const mejorAOjo = useRef<number | null>(null);
  const local = useRef(false);
  const [tasa, setTasaEstado] = useState<number>(TASA.inicial);
  const tasaRef = useRef<number>(TASA.inicial);
  const [lectura, setLectura] = useState<Lectura>(() => ({
    fase: "explorando",
    error: PAISAJES[1].error(PAISAJES[1].inicio),
    pasos: 0,
    diagnostico: null,
    mejorAOjo: null,
    local: false,
  }));
  // La guía mira cómo terminó el recorrido de ahora (mover la bolita lo borra: vuelve a null)
  const finalLectura = lectura.diagnostico === "fondo" || lectura.diagnostico === "fuera" || lectura.diagnostico === "pasos" ? lectura.diagnostico : null;
  useEffect(() => alFinal(finalLectura), [finalLectura, alFinal]);
  const [meta, setMeta] = useState<Meta>({ fondo: false, fuera: false, valles: false });
  const metaRef = useRef(meta);
  const [mostrarMano, setMostrarMano] = useState(true);
  const [verCamara, setVerCamara] = useState(true);
  // Tasa con dos manos: encendida en escritorio; en pantallas táctiles o estrechas, apagada
  // (se usa el control deslizante, y detectar 2 manos cuesta: ver docs/estado.md). El botón la cambia.
  const [dosManos, setDosManos] = useState(dosManosPorDefecto);
  const [vistas, setVistas] = useState({ n: 0, gesto: "ninguno" as Gesto });

  const conCamara = fuente === "camara";
  const camaraActiva = conCamara && camara.estado === "activa";

  // ---------- Pantalla ancha y pantalla completa ----------
  const ancha = usePantallaAncha();
  const visor = useRef<HTMLDivElement>(null);
  const completa = usePantallaCompleta(visor);
  const videoMini = useVideoEspejo(video, camaraActiva && verCamara);
  // Con la cámara en pantalla ancha, el fondo animado se detiene (le quita velocidad al detector)
  useFondoQuieto(camaraActiva && (ancha || completa.activa));

  useEffect(() => tituloLab.current?.focus(), []);
  // La caché del mapa se suelta al salir del módulo
  useEffect(() => () => vaciarMapas(), []);

  // ---------- Métricas ----------
  const esperaTasa = useRef(0);
  useEffect(() => () => clearTimeout(esperaTasa.current), []);
  const contarTasa = (value: number, source: FuenteTasa) => {
    clearTimeout(esperaTasa.current);
    // Con las manos cambia hasta 30 veces por segundo: para la guía cuenta al quedarse quieta
    if (source === "slider") alContar("cambiosTasa");
    esperaTasa.current = window.setTimeout(() => {
      track("learning_rate_changed", { value, source });
      if (source !== "slider") alContar("cambiosTasa");
    }, 1500);
  };

  // ---------- Avisos ----------
  const esperaAviso = useRef(0);
  useEffect(() => () => clearTimeout(esperaAviso.current), []);
  const anunciarError = useCallback(() => {
    clearTimeout(esperaAviso.current);
    esperaAviso.current = window.setTimeout(() => {
      const P = PAISAJES[nivelRef.current];
      anunciar(`Error ${formatear(P.error(bolita.current))}.`);
    }, 600);
  }, [anunciar]);

  const marcarMeta = useCallback(
    (cambio: Partial<Meta>) => {
      const m = { ...metaRef.current, ...cambio };
      if (m.fondo === metaRef.current.fondo && m.fuera === metaRef.current.fuera && m.valles === metaRef.current.valles) return;
      metaRef.current = m;
      setMeta(m);
      if (m.fondo && m.fuera && m.valles) alCompletar();
    },
    [alCompletar],
  );

  // ---------- Acciones ----------
  /** Con las manos, la tasa cambia hasta 30 veces por segundo: la vista se actualiza al ritmo de la lectura */
  const tasaPendiente = useRef(false);
  const fijarTasa = useCallback((t: number, source: FuenteTasa) => {
    const r = redondearTasa(t);
    if (r === tasaRef.current) return;
    tasaRef.current = r;
    if (source === "slider") setTasaEstado(r);
    else tasaPendiente.current = true;
    // En marcha, la nueva tasa vale desde el próximo paso: se siente al instante
    if (recorrido.current && !recorrido.current.final) recorrido.current.tasa = r;
    contarTasa(r, source);
  }, []); // contarTasa usa alContar, que es estable (useCuentas)

  /** Tasa con la que se soltó por última vez (la guía cuenta si se suelta con otra) */
  const tasaSoltada = useRef<number | null>(null);
  const soltar = useCallback(
    (source: FuenteSoltar) => {
      const P = PAISAJES[nivelRef.current];
      if (fase.current === "corriendo") return;
      const r = recorrido.current;
      if (fase.current === "pausado" && r && !r.final) {
        r.tasa = tasaRef.current;
      } else {
        // Si se salió del mapa, vuelve a salir desde donde se soltó
        if (r?.final === "fuera") bolita.current = { ...(salida.current ?? P.inicio) };
        salida.current = { ...bolita.current };
        recorrido.current = nuevoRecorrido(P, bolita.current, tasaRef.current);
        local.current = false;
        alContar("soltadas");
        if (tasaSoltada.current !== null && tasaSoltada.current !== tasaRef.current) alContar("soltadasOtraTasa");
        tasaSoltada.current = tasaRef.current;
      }
      fase.current = "corriendo";
      ultimoPaso.current = performance.now();
      sucio.current = true;
      track("ball_released", { level: nivelRef.current, learning_rate: tasaRef.current, source });
      anunciar(`La bolita baja sola, con tasa ${formatear(tasaRef.current)}.`);
    },
    [anunciar, alContar],
  );

  const pausar = useCallback(() => {
    if (fase.current !== "corriendo") return;
    fase.current = "pausado";
    sucio.current = true;
    anunciar(`En pausa, tras ${nPasos(contarPasos(recorrido.current!))}.`);
  }, [anunciar]);

  const reiniciar = () => {
    const P = PAISAJES[nivelRef.current];
    recorrido.current = null;
    fase.current = "explorando";
    bolita.current = { ...(salida.current ?? P.inicio) };
    local.current = false;
    sucio.current = true;
    anunciar("La bolita volvió a donde la soltaste. Muévela o suéltala otra vez.");
  };

  const cambiarNivel = (n: Nivel) => {
    if (n === nivelRef.current) return;
    nivelRef.current = n;
    setNivel(n);
    recorrido.current = null;
    salida.current = null;
    fase.current = "explorando";
    bolita.current = { ...PAISAJES[n].inicio };
    mejorAOjo.current = null;
    local.current = false;
    sucio.current = true;
    track("level_changed", { level: n });
    anunciar(n === 1 ? "Nivel 1: valle simple, con un solo fondo." : "Nivel 2: varios valles. Busca el más hondo.");
  };

  /** La persona movió la bolita (mano, dedo o teclado): se explora otra vez */
  const moverBolita = useCallback((p: Punto) => {
    if (fase.current !== "explorando") {
      recorrido.current = null;
      fase.current = "explorando";
      local.current = false;
    }
    bolita.current = limitarAlMapa(p);
    const e = PAISAJES[nivelRef.current].error(bolita.current);
    if (mejorAOjo.current === null || e < mejorAOjo.current) mejorAOjo.current = e;
    sucio.current = true;
  }, []);

  // ---------- Punteros: mano y dedo, la misma lógica ----------
  const tasaManos = useRef<number | null>(null);
  const procesar = useCallback(() => {
    const ps = [...punterosMano.current, ...punterosTactil.current];
    const acciones = control.current.procesar(ps, mapa.current, performance.now());
    tasaManos.current = null;
    for (const a of acciones) {
      if (a.tipo === "mover") moverBolita(a.p);
      else if (a.tipo === "fin_arrastre") {
        anunciarError();
        alContar("movidas"); // al terminar el arrastre, no en cada movimiento
      }
      else if (a.tipo === "soltar") soltar("hand");
      else if (a.tipo === "pausar") {
        if (fase.current === "corriendo") pausar();
      } else if (a.tipo === "tasa") {
        tasaManos.current = a.tasa;
        fijarTasa(a.tasa, "hands");
      }
    }
    sucio.current = true;
  }, [moverBolita, anunciarError, soltar, pausar, fijarTasa, alContar]);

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
    zoom: ZOOM_ESCENA,
    numManos: dosManos ? 2 : 1,
    alPunteros: alPunterosMano,
  });

  // ---------- Tamaño de los lienzos y el mapa (pintado una vez por nivel y tamaño) ----------
  const [tamano, setTamano] = useState({ ancho: 0, alto: 0, dpr: 1 });
  useEffect(() => {
    const el = escena.current;
    if (!el) return;
    colores.current = leerColores();
    const ajustar = () => {
      const r = el.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const ancho = Math.round(r.width);
      const alto = Math.round(r.height);
      setTamano((t) => (t.ancho === ancho && t.alto === alto && t.dpr === dpr ? t : { ancho, alto, dpr }));
    };
    ajustar();
    const obs = new ResizeObserver(ajustar);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  useEffect(() => {
    const { ancho, alto, dpr } = tamano;
    const cm = lienzoMapa.current;
    const cc = lienzoCapa.current;
    if (!ancho || !alto || !cm || !cc) return;
    mapa.current = crearMapa(ancho, alto);
    for (const c of [cm, cc]) {
      c.width = Math.round(ancho * dpr);
      c.height = Math.round(alto * dpr);
    }
    copiarMapa(cm, mapaPintado(PAISAJES[nivel], ancho, alto, dpr, colores.current ?? leerColores()));
    sucio.current = true;
  }, [tamano, nivel]);

  // ---------- Bucle: pasos del descenso y dibujo de la capa ----------
  const estadoDibujo = useRef({ mostrarMano, reducido });
  estadoDibujo.current = { mostrarMano, reducido };
  useEffect(() => {
    sucio.current = true;
  }, [mostrarMano]);

  useEffect(() => {
    const c = lienzoCapa.current!;
    const ctx = c.getContext("2d")!;
    const stats = { dibujos: 0, msMedio: 0 };
    let id = 0;
    let ultimaLectura = 0;
    let anteriorLectura = "";
    let diagAnterior: Diagnostico | null = null;

    const alTerminar = (r: Recorrido) => {
      const n = nivelRef.current;
      const P = PAISAJES[n];
      fase.current = "terminado";
      const k = contarPasos(r);
      if (r.final === "fuera") {
        track("diverged", { level: n, learning_rate: r.tasa, steps: k });
        marcarMeta(n === 2 ? { fuera: true, valles: true } : { fuera: true });
        anunciar(`¡Se salió del mapa en ${nPasos(k)}! La tasa ${formatear(r.tasa)} es demasiado alta: cada paso se pasa del fondo y cae más arriba del otro lado.`);
        return;
      }
      if (n === 2) marcarMeta({ valles: true });
      if (r.final === "fondo") {
        const m = dondeTermino(P, r);
        local.current = Boolean(m && !m.global);
        if (n === 1) marcarMeta({ fondo: true });
        anunciar(
          local.current
            ? `Se quedó en un valle que no es el más hondo, tras ${nPasos(k)}: un mínimo local. Error ${formatear(r.errores[k])}. La estrella marca el más hondo.`
            : `¡Llegó al fondo en ${nPasos(k)}! Error ${formatear(r.errores[k])}.`,
        );
      } else {
        const d = diagAnterior;
        anunciar(
          d === "lenta"
            ? `Se acabaron los ${nPasos(k)} y casi no avanzó: la tasa es muy baja.`
            : d === "rebota"
              ? `Rebotó ${nPasos(k)} sin asentarse: la tasa es demasiado alta.`
              : `Se acabaron los ${nPasos(k)}.`,
        );
      }
    };

    const paso = (ahora: number) => {
      id = requestAnimationFrame(paso);
      const e = estadoDibujo.current;
      const P = PAISAJES[nivelRef.current];
      const r = recorrido.current;
      let vista = bolita.current;
      let rastro: readonly Punto[] = r ? r.camino : [];

      // Pasos del descenso (con movimiento reducido, más lentos y sin deslizarse entre uno y otro)
      if (fase.current === "corriendo" && r) {
        const intervalo = 1000 / (e.reducido ? PASOS_POR_SEGUNDO / 2 : PASOS_POR_SEGUNDO);
        while (!r.final && ahora - ultimoPaso.current >= intervalo) {
          avanzar(P, r);
          ultimoPaso.current += intervalo;
          bolita.current = r.camino[r.camino.length - 1];
          const d = diagnosticar(r);
          if (d !== diagAnterior && (d === "rebota" || d === "lenta")) {
            anunciar(d === "rebota" ? "Rebota de un lado a otro: la tasa es alta." : "Avanza muy poquito en cada paso: la tasa es muy baja.");
          }
          diagAnterior = d;
        }
        if (r.final) alTerminar(r);
        else if (!e.reducido) {
          // Entre un paso y el siguiente, la bolita se desliza
          const t = Math.min(1, (ahora - ultimoPaso.current) / intervalo);
          const a = r.camino[r.camino.length - 1];
          const sig = { a: a.a - r.tasa * P.gradiente(a).da, b: a.b - r.tasa * P.gradiente(a).db };
          vista = { a: a.a + (sig.a - a.a) * t, b: a.b + (sig.b - a.b) * t };
          rastro = [...r.camino, vista];
        }
        sucio.current = true;
      } else if (fase.current !== "corriendo") diagAnterior = r ? diagnosticar(r) : null;

      // La lectura (error, pasos) se refresca como mucho 8 veces por segundo
      if (ahora - ultimaLectura > MS_LECTURA) {
        ultimaLectura = ahora;
        if (tasaPendiente.current) {
          tasaPendiente.current = false;
          setTasaEstado(tasaRef.current);
        }
        const l: Lectura = {
          fase: fase.current,
          error: P.error(bolita.current),
          pasos: r ? contarPasos(r) : 0,
          diagnostico: r ? diagnosticar(r) : null,
          mejorAOjo: mejorAOjo.current,
          local: local.current,
        };
        const clave = JSON.stringify(l);
        if (clave !== anteriorLectura) {
          anteriorLectura = clave;
          setLectura(l);
        }
      }

      const g = control.current.progresoGesto(ahora);
      if (g) sucio.current = true;
      if (!sucio.current) return;
      sucio.current = false;
      const t0 = performance.now();
      const m = mapa.current;
      const dpr = c.width / m.ancho || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      dibujarCapa(ctx, {
        m,
        colores: colores.current ?? leerColores(),
        paisaje: P,
        bolita: vista,
        rastro,
        fuera: r?.final === "fuera",
        agarrada: control.current.agarrada(),
        flecha: fase.current !== "corriendo",
        punteros: [...punterosMano.current, ...punterosTactil.current],
        mostrarMano: e.mostrarMano,
        tasaManos: control.current.dosManos ? tasaManos.current : null,
        gesto: g,
        marcarGlobal: local.current ? P.minimos[0].p : null,
      });
      const ms = performance.now() - t0;
      stats.dibujos++;
      stats.msMedio = stats.msMedio ? stats.msMedio * 0.95 + ms * 0.05 : ms;
    };
    id = requestAnimationFrame(paso);
    window.__descenso = () => {
      const P = PAISAJES[nivelRef.current];
      const r = recorrido.current;
      return {
        nivel: nivelRef.current,
        bolita: { ...bolita.current },
        fase: fase.current,
        pasos: r ? contarPasos(r) : 0,
        error: P.error(bolita.current),
        tasa: tasaRef.current,
        final: r?.final ?? null,
        diagnostico: r ? diagnosticar(r) : null,
        meta: { ...metaRef.current },
        local: local.current,
        origen: r ? { ...r.camino[0] } : null,
        mapa: { ...estadisticasMapa },
        capa: { dibujos: stats.dibujos, msMedio: Math.round(stats.msMedio * 100) / 100 },
      };
    };
    return () => {
      cancelAnimationFrame(id);
      delete window.__descenso;
    };
  }, [anunciar, marcarMeta]);

  // ---------- Teclado sobre el mapa ----------
  const teclasEscena = (e: KeyboardEvent<HTMLDivElement>) => {
    const pasoTecla = e.shiftKey ? 0.5 : 0.1;
    const d: Record<string, [number, number]> = { ArrowLeft: [-pasoTecla, 0], ArrowRight: [pasoTecla, 0], ArrowUp: [0, pasoTecla], ArrowDown: [0, -pasoTecla] };
    if (e.key in d) {
      e.preventDefault();
      moverBolita({ a: bolita.current.a + d[e.key][0], b: bolita.current.b + d[e.key][1] });
      anunciarError();
      alContar("movidas");
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (fase.current === "corriendo") pausar();
      else soltar("keyboard");
    }
  };

  // ---------- Textos ----------
  const corriendo = lectura.fase === "corriendo";
  const fuera = lectura.fase === "terminado" && lectura.diagnostico === "fuera";
  const aviso = textoAviso(lectura, nivel, tasa);
  const errorCamara = camara.estado === "error" ? camara.error : null;
  const NOMBRE_FASE: Record<Fase, string> = { explorando: "Explora", corriendo: "Bajando…", pausado: "En pausa", terminado: "Terminó" };
  const pct = fraccionDesdeTasa(tasa) * 100;
  const cambiarPorControl = (t: number) => fijarTasa(t, "slider");

  return (
    <div className="descenso__lab">
      <div className="descenso__columna-escena">
        <h2 className="solo-lector" id="titulo-escena" tabIndex={-1} ref={tituloLab}>
          Mapa del error y la bolita
        </h2>
        <div ref={visor} className={`descenso__visor${completa.activa ? " descenso__visor--completa" : ""}${completa.simulada ? " descenso__visor--simulada" : ""}`}>
          <div
            ref={escena}
            className="descenso__escena"
            data-mision="mapa"
            tabIndex={0}
            role="application"
            aria-roledescription="mapa del error"
            aria-label="Mapa del error. Flechas: mover la bolita. Enter: soltarla o pausarla."
            onKeyDown={teclasEscena}
          >
            <canvas ref={lienzoMapa} className="descenso__mapa" aria-hidden="true" />
            <canvas ref={lienzoCapa} className="descenso__capa" aria-hidden="true" />
            {camaraActiva && verCamara && (
              // Tu cámara, en chico: para ver dónde está tu mano (lo mismo que ve el detector)
              <video
                ref={videoMini}
                className="descenso__mini"
                muted
                playsInline
                aria-hidden="true"
                tabIndex={-1}
                style={{ transform: `scale(${camara.frontal ? -ZOOM_ESCENA : ZOOM_ESCENA}, ${ZOOM_ESCENA})` }}
              />
            )}
          </div>
          {!completa.activa && <BotonAyudaVideo alAbrir={alAyuda} />}
          <button
            className="descenso__completa"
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
            <span className="descenso__completa-texto">{completa.activa ? "Salir" : "Pantalla completa"}</span>
          </button>
          {completa.activa && (
            <p className="descenso__flotante mono" aria-hidden="true">
              Error {formatear(lectura.error)} · {nPasos(lectura.pasos)} · tasa {formatear(tasa)} · {NOMBRE_FASE[lectura.fase]}
            </p>
          )}
        </div>
      </div>

      <div className="descenso__columna-panel">
        {/* Lo principal: en el móvil, justo bajo el mapa (sin desplazar); en pantalla ancha, arriba de la columna */}
        <div className="descenso__acciones">
          <button className="boton descenso__soltar" type="button" data-mision="soltar" onClick={() => (corriendo ? pausar() : soltar("button"))}>
            {corriendo ? "Pausa" : lectura.fase === "pausado" ? "Seguir" : "Soltar"}
          </button>
          <button className="boton boton--secundario descenso__reiniciar" type="button" onClick={reiniciar}>
            Reiniciar
          </button>
        </div>

        <div className="descenso__lectura" aria-label="Error y pasos">
          <div className="descenso__dato descenso__dato--error">
            <span className="descenso__etiqueta">Error L(a, b)</span>
            <strong className="mono">{formatear(lectura.error)}</strong>
          </div>
          <div className="descenso__dato">
            <span className="descenso__etiqueta">Pasos</span>
            <strong className="mono">{lectura.pasos}</strong>
          </div>
          <div className="descenso__dato">
            <span className="descenso__etiqueta">Tasa</span>
            <strong className="mono">{formatear(tasa)}</strong>
          </div>
          <p className="descenso__fase mono">
            <span className="descenso__chip">{NOMBRE_FASE[lectura.fase]}</span>
            {lectura.fase === "explorando" && lectura.mejorAOjo !== null && <span>Lo más bajo a ojo: {formatear(lectura.mejorAOjo)}</span>}
          </p>
          {aviso && (
            <p className={`descenso__aviso${aviso.fuerte ? " descenso__aviso--fuerte" : ""}`}>
              <span aria-hidden="true">{aviso.fuerte ? "⚠ " : "ℹ "}</span>
              {aviso.texto}
            </p>
          )}
        </div>

        <section className="panel descenso__tasa" aria-labelledby="titulo-tasa">
          <h2 id="titulo-tasa">Tasa de aprendizaje</h2>
          <p className="descenso__ayuda-tasa">
            Cuánto avanza en cada paso.{" "}
            {conCamara && dosManos ? "Con dos manos: sepáralas para subirla, júntalas para bajarla." : "Muévela con el control."}
          </p>
          <div className="deslizador" data-mision="tasa">
            <div className="deslizador__cabecera">
              <label htmlFor="control-tasa">Tasa</label>
              <output className="deslizador__valor" htmlFor="control-tasa" aria-hidden="true">
                {formatear(tasa)}
              </output>
            </div>
            <div className="descenso__fila-deslizador">
              <button
                className="boton boton--secundario boton--compacto descenso__paso"
                type="button"
                aria-label="Bajar la tasa"
                aria-disabled={tasa <= TASA.min || undefined}
                onClick={() => tasa > TASA.min && cambiarPorControl(tasaDesdeFraccion(fraccionDesdeTasa(tasa) - 0.05))}
              >
                −
              </button>
              <input
                id="control-tasa"
                type="range"
                min={0}
                max={1000}
                step={1}
                value={Math.round(fraccionDesdeTasa(tasa) * 1000)}
                aria-valuetext={`${formatear(tasa)}${tasa >= 0.85 ? ", muy alta" : tasa <= 0.03 ? ", muy baja" : ""}`}
                style={{ "--pct": `${pct}%` } as CSSProperties}
                onChange={(e) => cambiarPorControl(tasaDesdeFraccion(Number(e.target.value) / 1000))}
              />
              <button
                className="boton boton--secundario boton--compacto descenso__paso"
                type="button"
                aria-label="Subir la tasa"
                aria-disabled={tasa >= TASA.max || undefined}
                onClick={() => tasa < TASA.max && cambiarPorControl(tasaDesdeFraccion(fraccionDesdeTasa(tasa) + 0.05))}
              >
                +
              </button>
            </div>
            <div className="descenso__escala mono" aria-hidden="true">
              <span>baja</span>
              <span>alta</span>
            </div>
          </div>
        </section>

        <fieldset className="segmentado descenso__nivel">
          <legend className="solo-lector">Nivel</legend>
          {(
            [
              [1, "1 · Valle simple"],
              [2, "2 · Varios valles"],
            ] as const
          ).map(([n, texto]) => (
            <label key={n}>
              <input type="radio" name="nivel-descenso" value={n} checked={nivel === n} onChange={() => cambiarNivel(n)} />
              {texto}
            </label>
          ))}
        </fieldset>

        <EstadoManos
          conCamara={conCamara}
          camara={camara}
          manos={manos}
          vistas={vistas}
          errorCamara={errorCamara}
          alUsarCamara={alUsarCamara}
          alUsarDedo={alUsarDedo}
          extra={
            vistas.n === 2 ? (
              <p className="texto-suave">Con las dos manos cambias la tasa (separadas = alta). Para mover la bolita, deja una sola.</p>
            ) : null
          }
        />

        <section className="panel descenso__controles" aria-labelledby="titulo-controles">
          <h2 id="titulo-controles">Cómo se juega</h2>
          <ol className="descenso__pasos">
            <li>
              <strong>Explora:</strong> {conCamara ? "pellizca y mueve la mano" : "toca o arrastra en el mapa"}: la bolita te sigue y el
              error cambia. Busca a ojo el punto más bajo.
            </li>
            <li>
              <strong>Suéltala:</strong> {conCamara ? "abre la mano (palma abierta) o toca «Soltar»" : "toca «Soltar»"}. Baja sola, paso a paso.
              {conCamara ? " Un puño (o «Pausa») la detiene." : " «Pausa» la detiene."}
            </li>
            <li>
              <strong>Cambia la tasa</strong> y vuelve a soltarla desde el mismo lugar con «Reiniciar».
            </li>
          </ol>
          {conCamara && (
            <div className="descenso__botones">
              <button className="boton boton--secundario boton--compacto" type="button" aria-pressed={dosManos} onClick={() => setDosManos((v) => !v)}>
                Tasa con dos manos
              </button>
              <button className="boton boton--secundario boton--compacto" type="button" aria-pressed={mostrarMano} onClick={() => setMostrarMano((v) => !v)}>
                Ver los puntos de la mano
              </button>
              <button className="boton boton--secundario boton--compacto" type="button" aria-pressed={verCamara} onClick={() => setVerCamara((v) => !v)}>
                Ver la cámara
              </button>
            </div>
          )}
        </section>

        <section className="panel descenso__meta" aria-labelledby="titulo-meta">
          <h2 id="titulo-meta">Tu meta</h2>
          <ul className="descenso__lista-meta">
            <ItemMeta hecho={meta.fondo}>Llega al fondo del valle simple (nivel 1).</ItemMeta>
            <ItemMeta hecho={meta.fuera}>Sube la tasa hasta que la bolita se salga del mapa.</ItemMeta>
            <ItemMeta hecho={meta.valles}>Suelta la bolita en «Varios valles» (nivel 2).</ItemMeta>
          </ul>
        </section>

        <section className="panel descenso__explicacion" aria-labelledby="titulo-gradiente">
          <h2 id="titulo-gradiente">¿Qué es el gradiente?</h2>
          <p>
            El <strong>gradiente</strong> dice hacia dónde sube más rápido el error desde donde estás. Para equivocarse menos, se
            da un paso en la dirección contraria: cuesta abajo. La flecha blanca la muestra.
          </p>
          <p>
            La <strong>tasa de aprendizaje</strong> es el largo de ese paso. Muy baja: avanza apenas y tarda mucho. Muy alta: se
            pasa del fondo, rebota de un lado a otro y puede salirse. Una IA aprende así: repite este paso miles de veces.
          </p>
          <p>
            Con varios valles, la bolita solo ve el terreno que tiene cerca: puede quedarse en un valle que no es el más hondo
            (un <strong>mínimo local</strong>).
          </p>
        </section>

        {cierre}

        <section className="panel siguiente" aria-labelledby="titulo-siguiente">
          <h2 id="titulo-siguiente" className="solo-lector">
            Y después
          </h2>
          <p>Así se entrenan las redes neuronales: con millones de parámetros en vez de dos, pero el mismo paso cuesta abajo.</p>
          <Link className="boton boton--secundario" to="/">
            Volver a los experimentos
          </Link>
        </section>
      </div>
      {fuera && <span className="solo-lector">La bolita está fuera del mapa.</span>}
      {DEPURACION && <PanelDepuracion estado={conCamara ? manos.estado : "sin cámara (dedo)"} errorCamara={errorCamara && `cámara: ${errorCamara}`} />}
    </div>
  );
}

/** ¿Escritorio? Puntero fino (ratón) y pantalla ancha. Táctil o estrecha: no. */
export function dosManosPorDefecto(): boolean {
  return matchMedia("(pointer: fine) and (min-width: 900px)").matches;
}

function ItemMeta({ hecho, children }: { hecho: boolean; children: React.ReactNode }) {
  return (
    <li className={hecho ? "descenso__hecho" : undefined}>
      <span className="descenso__marca" aria-hidden="true">
        {hecho ? "✓" : ""}
      </span>
      <span>
        {children}
        <span className="solo-lector">{hecho ? " Hecho." : " Pendiente."}</span>
      </span>
    </li>
  );
}

/** El aviso en palabras sencillas: qué está pasando y qué hacer */
function textoAviso(l: Lectura, nivel: Nivel, tasa: number): { texto: string; fuerte: boolean } | null {
  if (l.fase === "terminado") {
    if (l.diagnostico === "fuera")
      return { texto: "¡Se salió del mapa! La tasa es demasiado alta: cada paso se pasa del fondo y cae más arriba del otro lado. Bájala y «Reiniciar».", fuerte: true };
    if (l.diagnostico === "fondo")
      return l.local
        ? { texto: "Se quedó en un valle que no es el más hondo: un mínimo local. Alrededor todo sube, así que no sale. La estrella marca el más hondo: suéltala desde otro lado.", fuerte: false }
        : { texto: nivel === 2 ? `¡Llegó al valle más hondo en ${nPasos(l.pasos)}!` : `¡Llegó al fondo en ${nPasos(l.pasos)}!`, fuerte: false };
    if (l.diagnostico === "lenta") return { texto: "Se acabaron los pasos y casi no avanzó: la tasa es muy baja. Súbela.", fuerte: true };
    if (l.diagnostico === "rebota") return { texto: "Rebotó sin asentarse: la tasa es demasiado alta. Bájala.", fuerte: true };
    return { texto: "Se acabaron los pasos.", fuerte: false };
  }
  if (l.diagnostico === "rebota") return { texto: "Rebota de un lado a otro: la tasa es alta. Si la subes más, se escapa.", fuerte: true };
  if (l.diagnostico === "lenta") return { texto: "Avanza muy poquito en cada paso: la tasa es muy baja.", fuerte: true };
  if (l.fase === "explorando" && tasa >= 0.85) return { texto: "Tasa muy alta: mira qué pasa al soltarla.", fuerte: false };
  return null;
}
