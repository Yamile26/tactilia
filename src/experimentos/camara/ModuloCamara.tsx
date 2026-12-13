import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AvisoCamara, PantallaPermiso } from "../../camara/PantallaPermiso";
import { useCamara } from "../../camara/useCamara";
import { useAnunciar } from "../../componentes/Anunciador";
import { TextoDecodificado } from "../../componentes/TextoDecodificado";
import { useFondoSutil } from "../../fondo/useFondoSutil";
import { useEnfocarAlEntrar } from "../../pantallas/useEnfocarAlEntrar";
import { track } from "../../servicios/analytics";
import type { Clasificador } from "./motor";
import { PantallaCarga } from "./PantallaCarga";
import { MAX_EJEMPLOS, nombreDe, TarjetaClase, type Clase, type Ejemplo } from "./TarjetaClase";
import { useModelo } from "./useModelo";
import { ControlK, Vecinos, Veredicto } from "./Votacion";
import { votar } from "./votacion";
import "./camara-knn.css";

const LETRAS = ["A", "B", "C"];
const LADO = 224; // entrada de MobileNet
const LADO_MINIATURA = 96; // se ve a 48 px: nítida en pantallas de densidad 2
const INTERVALO_MIN = 100; // ~10 fps como mucho
const INTERVALO_MAX = 2500;
const CAPTURA_MS = 200; // ~5 ejemplos por segundo
const RAFAGA_MS = 2400; // clic sin mantener: ~12 ejemplos
const MIN_EJEMPLOS_COMPLETADO = 5;

const claseNueva = (id: number, letra: string): Clase => ({ id: `c${id}`, letra, nombre: `Clase ${letra}`, ejemplos: [] });

/** Módulo «¿Qué ve la cámara?»: MobileNet + k-NN con lo que tú le enseñes */
export default function ModuloCamara() {
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  const video = useRef<HTMLVideoElement>(null);
  const camara = useCamara(video);
  const motor = useModelo();
  const [enLaboratorio, setEnLaboratorio] = useState(false);
  useFondoSutil();

  const inicio = useRef(performance.now());
  const iniciado = useRef(false);
  useEffect(() => {
    if (iniciado.current) return; // StrictMode monta dos veces en desarrollo
    iniciado.current = true;
    track("module_started", { module: "knn" });
  }, []);

  const pedido = useRef(0);
  const activarCamara = async () => {
    const mio = ++pedido.current;
    const resultado = await camara.activar();
    track("camera_permission", { result: resultado });
    if (resultado === "granted" && mio === pedido.current) setEnLaboratorio(true);
  };

  const fase = motor.estado === "cargando" || motor.estado === "error" ? (enLaboratorio ? "lab" : "carga") : enLaboratorio ? "lab" : "permiso";
  const error = camara.estado === "error" ? camara.error : null;

  return (
    <main>
      <section className="modulo pantalla knn" aria-labelledby="titulo-modulo">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-modulo" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>¿Qué ve la cámara?</TextoDecodificado>
          </h1>
        </div>

        {fase === "carga" && <PantallaCarga progreso={motor.progreso} error={motor.error} alReintentar={motor.reintentar} />}

        {fase === "permiso" && (
          <PantallaPermiso
            privacidad="La imagen se procesa aquí, en tu dispositivo. Ni las fotos ni lo que el modelo aprende salen de él ni se guardan en ningún servidor; al salir, se borra."
            error={error}
            pidiendo={camara.estado === "pidiendo"}
            alActivar={() => void activarCamara()}
          >
            <p>
              Le vas a enseñar a la cámara a reconocer lo que tú quieras: tu mano, una taza, una cara seria. Después
              adivina qué le muestras.
            </p>
          </PantallaPermiso>
        )}

        {/* El video vive siempre: useCamara lo necesita al pedir el permiso. Nunca sale del dispositivo. */}
        <Laboratorio
          visible={fase === "lab"}
          video={video}
          camara={camara}
          motor={motor}
          inicio={inicio.current}
          alReintentarCamara={() => void activarCamara()}
        />
      </section>
    </main>
  );
}

interface PropsLab {
  visible: boolean;
  video: React.RefObject<HTMLVideoElement | null>;
  camara: ReturnType<typeof useCamara>;
  motor: ReturnType<typeof useModelo>;
  inicio: number;
  alReintentarCamara(): void;
}

interface Resultado {
  similitudes: Float32Array;
  filas: { clase: Clase; ejemplo: Ejemplo }[];
}

function Laboratorio({ visible, video, camara, motor, inicio, alReintentarCamara }: PropsLab) {
  const anunciar = useAnunciar();
  const { libs, modelo } = motor;

  // ---------- Clases: la fuente de verdad va en una ref (síncrona con el clasificador) ----------
  const siguienteId = useRef(2);
  const siguienteEjemplo = useRef(0);
  const almacen = useRef<Clase[]>([claseNueva(0, "A"), claseNueva(1, "B")]);
  const [clases, setClases] = useState<Clase[]>(almacen.current);
  const fijar = useCallback((nuevas: Clase[]) => {
    almacen.current = nuevas;
    setClases(nuevas);
  }, []);

  // ---------- Clasificador k-NN: se rehace desde el almacén cuando cambia el modelo ----------
  const clasificador = useRef<Clasificador | null>(null);
  const reconstruir = useCallback(() => {
    clasificador.current?.dispose();
    clasificador.current = null;
    if (!libs || !modelo) return;
    const { tf, knn } = libs;
    const c = knn.create();
    for (const clase of almacen.current) {
      for (const e of clase.ejemplos) {
        const t = tf.tensor1d(e.vector);
        c.addExample(t, clase.id);
        t.dispose();
      }
    }
    clasificador.current = c;
  }, [libs, modelo]);
  useEffect(() => {
    reconstruir();
    return () => {
      clasificador.current?.dispose();
      clasificador.current = null;
    };
  }, [reconstruir]);

  /** Fila del clasificador → ejemplo. El orden es el de sus clases (por orden de creación) y, dentro, el de llegada. */
  const filasActuales = useCallback(() => {
    const c = clasificador.current;
    if (!c) return [];
    const porId = new Map(almacen.current.map((x) => [x.id, x]));
    return Object.keys(c.getClassifierDataset()).flatMap((id) => {
      const clase = porId.get(id);
      return clase ? clase.ejemplos.map((ejemplo) => ({ clase, ejemplo })) : [];
    });
  }, []);

  // ---------- Enseñar ----------
  const ensenando = useRef<{ id: string; hasta: number } | null>(null);
  const anunciada = useRef<string | null>(null); // última ganadora anunciada
  const [claseEnsenando, setClaseEnsenando] = useState<string | null>(null);
  const totalEjemplos = clases.reduce((a, c) => a + c.ejemplos.length, 0);

  const terminarEnsenanza = useCallback(() => {
    const e = ensenando.current;
    if (!e) return;
    ensenando.current = null;
    setClaseEnsenando(null);
    const clase = almacen.current.find((c) => c.id === e.id);
    const total = almacen.current.reduce((a, c) => a + c.ejemplos.length, 0);
    if (clase) anunciar(`${nombreDe(clase)}: ${clase.ejemplos.length} ejemplos.`);
    track("examples_added", { total });
  }, [anunciar]);

  const empezarEnsenanza = (id: string, rafaga: boolean) => {
    ensenando.current = { id, hasta: rafaga ? performance.now() + RAFAGA_MS : Infinity };
    setClaseEnsenando(id);
    if (rafaga) anunciar("Enseñando durante unos segundos. Mantén el objeto frente a la cámara.");
  };

  const agregarEjemplo = useCallback(
    (id: string, ejemplo: Ejemplo) => {
      const nuevas = almacen.current.map((c) => (c.id === id ? { ...c, ejemplos: [...c.ejemplos, ejemplo] } : c));
      fijar(nuevas);
      const clase = nuevas.find((c) => c.id === id);
      if (clase && clase.ejemplos.length >= MAX_EJEMPLOS) terminarEnsenanza();
    },
    [fijar, terminarEnsenanza],
  );

  const renombrar = (id: string, nombre: string) => fijar(almacen.current.map((c) => (c.id === id ? { ...c, nombre } : c)));

  const borrarClase = (id: string) => {
    if (ensenando.current?.id === id) terminarEnsenanza();
    const clase = almacen.current.find((c) => c.id === id);
    fijar(almacen.current.filter((c) => c.id !== id));
    reconstruir();
    setResultado(null);
    anunciada.current = null;
    if (clase) anunciar(`${nombreDe(clase)} borrada.`);
    // «Añadir clase» aparece tras el render si había 3 clases
    requestAnimationFrame(() => botonAnadir.current?.focus());
  };

  const anadirClase = () => {
    const usadas = new Set(almacen.current.map((c) => c.letra));
    const letra = LETRAS.find((l) => !usadas.has(l));
    if (!letra) return;
    const nuevas = [...almacen.current, claseNueva(siguienteId.current++, letra)];
    fijar(nuevas);
    track("class_added", { classes: nuevas.length });
    requestAnimationFrame(() => document.getElementById(`nombre-c${siguienteId.current - 1}`)?.focus());
  };

  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const botonAnadir = useRef<HTMLButtonElement>(null);
  const borrarTodo = () => {
    terminarEnsenanza();
    siguienteId.current = 2;
    fijar([claseNueva(0, "A"), claseNueva(1, "B")]);
    reconstruir();
    setResultado(null);
    setConfirmarBorrado(false);
    anunciada.current = null;
    anunciar("Se borró todo. Quedan dos clases vacías.");
    requestAnimationFrame(() => document.getElementById("nombre-c0")?.focus());
  };

  // ---------- Bucle: un cuadro → vector → (captura) → similitudes ----------
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [fallo, setFallo] = useState(false);
  const camaraActiva = camara.estado === "activa";
  const frontal = camara.frontal;

  useEffect(() => {
    if (!libs || !modelo || !camaraActiva || fallo) return;
    const { tf } = libs;
    const backend = motor.backend;
    const entrada = document.createElement("canvas");
    entrada.width = entrada.height = LADO;
    const ctx = entrada.getContext("2d", { willReadFrequently: backend !== "webgl" })!;
    const mini = document.createElement("canvas");
    mini.width = mini.height = LADO_MINIATURA;
    const ctxMini = mini.getContext("2d")!;

    let cancelado = false;
    let temporizador = 0;
    let media = 0; // ms por inferencia (media móvil)
    let intervalo = INTERVALO_MIN;
    let ultimaCaptura = -Infinity;
    let cuadros = 0;
    let desde = performance.now();

    const medir = (ms: number) => {
      media = media ? media * 0.8 + ms * 0.2 : ms;
      // Si el móvil no llega, el ritmo baja solo. Con WebGL la red corre en la
      // GPU: basta un 30 % de aire. Con wasm o cpu corre en el hilo de la
      // interfaz: la inferencia ocupa como mucho un tercio, para que tocar y
      // desplazar sigan fluidos.
      intervalo = Math.min(INTERVALO_MAX, Math.max(INTERVALO_MIN, media * (backend === "webgl" ? 1.3 : 3)));
      cuadros++;
      const ahora = performance.now();
      if (ahora - desde >= 1000) {
        const m = tf.memory();
        window.__knn = {
          ...(window.__knn ?? {}),
          fps: Math.round((cuadros * 1000) / (ahora - desde) * 10) / 10,
          msInferencia: Math.round(media * 10) / 10,
          intervaloMs: Math.round(intervalo),
          tensores: m.numTensors,
          bytesTensores: m.numBytes,
          backend,
        };
        cuadros = 0;
        desde = ahora;
      }
    };

    const tick = async () => {
      if (cancelado) return;
      const t0 = performance.now();
      const v = video.current;
      const c = clasificador.current;
      if (v && c && v.readyState >= 2 && v.videoWidth) {
        // Recorte cuadrado del centro, en espejo con la frontal (como se ve)
        const lado = Math.min(v.videoWidth, v.videoHeight);
        ctx.save();
        if (frontal) {
          ctx.translate(LADO, 0);
          ctx.scale(-1, 1);
        }
        ctx.drawImage(v, (v.videoWidth - lado) / 2, (v.videoHeight - lado) / 2, lado, lado, 0, 0, LADO, LADO);
        ctx.restore();

        const vector = tf.tidy(() => modelo.mobilenet.infer(entrada, true));
        try {
          // Se espera siempre al resultado: sin esto, en una GPU lenta los
          // cuadros se encolan sin terminar y la cola crece sin límite
          const datos = (await vector.data()) as Float32Array;
          if (cancelado) return;
          // Mientras se esperaba a la GPU se pudo borrar una clase: el
          // clasificador de este cuadro ya está liberado. Se salta el cuadro.
          const vigente = () => c === clasificador.current;
          const e = ensenando.current;
          if (!vigente()) {
            /* cuadro descartado */
          } else if (e && t0 > e.hasta) terminarEnsenanza();
          else if (e && t0 - ultimaCaptura >= CAPTURA_MS) {
            const clase = almacen.current.find((x) => x.id === e.id);
            if (clase && clase.ejemplos.length < MAX_EJEMPLOS) {
              ultimaCaptura = t0;
              ctxMini.drawImage(entrada, 0, 0, LADO_MINIATURA, LADO_MINIATURA);
              c.addExample(vector, e.id);
              agregarEjemplo(e.id, { id: siguienteEjemplo.current++, vector: datos, miniatura: mini.toDataURL("image/jpeg", 0.8) });
            }
          }
          const conEjemplos = almacen.current.filter((x) => x.ejemplos.length > 0).length;
          if (!vigente()) {
            /* cuadro descartado */
          } else if (conEjemplos >= 2) {
            const filas = filasActuales();
            // similarities() es privada en los tipos, pública en el código: la usa predictClass()
            const s = (c as unknown as { similarities(t: unknown): { data(): Promise<Float32Array>; dispose(): void } }).similarities(vector);
            const similitudes = await s.data();
            s.dispose();
            if (!cancelado && vigente() && similitudes.length === filas.length) setResultado({ similitudes, filas });
          } else if (!cancelado) setResultado(null);
        } finally {
          vector.dispose();
        }
        medir(performance.now() - t0);
      }
      if (cancelado) return;
      temporizador = window.setTimeout(() => void tick().catch(alFallar), Math.max(0, intervalo - (performance.now() - t0)));
    };
    const alFallar = (e: unknown) => {
      if (cancelado) return;
      if (import.meta.env.DEV) console.warn("[knn] falló la inferencia", e);
      setFallo(true);
    };
    void tick().catch(alFallar);
    return () => {
      cancelado = true;
      clearTimeout(temporizador);
    };
  }, [libs, modelo, camaraActiva, frontal, fallo, motor.backend, video, filasActuales, agregarEjemplo, terminarEnsenanza]);

  // Pestaña oculta o cámara apagada: deja de enseñar
  useEffect(() => {
    if (!camaraActiva) terminarEnsenanza();
  }, [camaraActiva, terminarEnsenanza]);

  // ---------- k y votación (al cambiar k se recalcula sin pasar por la red) ----------
  const [k, setK] = useState(3);
  const temporizadorK = useRef(0);
  const cambiarK = (nuevo: number) => {
    setK(nuevo);
    clearTimeout(temporizadorK.current);
    temporizadorK.current = window.setTimeout(() => track("k_changed", { value: nuevo }), 600);
  };
  useEffect(() => () => clearTimeout(temporizadorK.current), []);

  const votacion = useMemo(
    () =>
      resultado
        ? votar(
            resultado.similitudes,
            resultado.filas.map((f) => f.clase.id),
            k,
          )
        : null,
    [resultado, k],
  );
  // Las filas guardan la clase de su momento: el nombre, el actual
  const clasesPorId = useMemo(() => new Map(clases.map((c) => [c.id, c])), [clases]);
  const filas = useMemo(
    () => resultado?.filas.map((f) => ({ clase: clasesPorId.get(f.clase.id) ?? f.clase, ejemplo: f.ejemplo })) ?? [],
    [resultado, clasesPorId],
  );

  // Anuncia la ganadora solo cuando cambia y se mantiene 1,5 s (no a 10 fps)
  const ganadora = votacion?.ganadora ?? null;
  useEffect(() => {
    if (!ganadora || ganadora === anunciada.current) return;
    const t = setTimeout(() => {
      anunciada.current = ganadora;
      const c = almacen.current.find((x) => x.id === ganadora);
      if (c) anunciar(`Parece ${nombreDe(c)}.`);
    }, 1500);
    return () => clearTimeout(t);
  }, [ganadora, anunciar]);

  // Anuncia el efecto de cambiar k. La votación cambia en cada cuadro: el
  // aviso depende solo de k y lee la votación vigente cuando se dispara.
  const votacionActual = useRef(votacion);
  votacionActual.current = votacion;
  const kAnterior = useRef(k);
  useEffect(() => {
    if (k === kAnterior.current) return;
    kAnterior.current = k;
    const t = setTimeout(() => {
      const v = votacionActual.current;
      const c = v && almacen.current.find((x) => x.id === v.ganadora);
      if (v && c) anunciar(`k = ${k}: gana ${nombreDe(c)} con ${v.votos[c.id]} de ${v.k} votos.`);
    }, 400);
    return () => clearTimeout(t);
  }, [k, anunciar]);

  // ---------- Completado: 2 clases con 5 ejemplos o más, y una predicción vista ----------
  const completado = useRef(false);
  useEffect(() => {
    if (completado.current || !votacion || !visible) return;
    const listas = clases.filter((c) => c.ejemplos.length >= MIN_EJEMPLOS_COMPLETADO).length;
    if (listas < 2) return;
    completado.current = true;
    track("module_completed", { module: "knn", seconds: Math.round((performance.now() - inicio) / 1000) });
  }, [votacion, clases, visible, inicio]);

  // ---------- Reto final ----------
  const [reto, setReto] = useState(false);
  const panelReto = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (reto) panelReto.current?.focus();
  }, [reto]);
  const [a, b] = clases;

  // Al entrar al laboratorio, el foco va a su título (el botón «Activar cámara» ya no existe)
  const tituloLab = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (visible) tituloLab.current?.focus();
  }, [visible]);

  // La franja fija de arriba cambia de alto (votos de 2 o 3 clases): lo
  // enfocado debe quedar por debajo de ella (scroll-margin-top en el CSS)
  const vista = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = vista.current;
    const lab = el?.parentElement;
    if (!el || !lab) return;
    const ro = new ResizeObserver(() => lab.style.setProperty("--alto-vista", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const errorCamara = camara.estado === "error" ? camara.error : null;
  const listo = Boolean(modelo && camaraActiva && !fallo);
  const preparando = !modelo && motor.estado !== "error";
  const conEjemplos = clases.filter((c) => c.ejemplos.length > 0).length;

  return (
    <div className="knn__lab" hidden={!visible}>
      <p className="velo knn__intro">
        k-NN es la idea de «te pareces a tus vecinos más cercanos». MobileNet convierte cada imagen en una lista de 256
        números, y el cuadro de ahora se compara con los ejemplos que le enseñaste. Los k más parecidos votan y gana la
        clase con más votos.
      </p>

      <div className="knn__vista" ref={vista}>
        <h2 className="solo-lector" tabIndex={-1} ref={tituloLab}>
          Tu cámara y lo que cree que ve
        </h2>
        <div className="visor knn__visor" data-espejo={frontal || undefined}>
          <video ref={video} muted playsInline aria-hidden="true" tabIndex={-1} />
          {!camaraActiva && (
            <span className="knn__visor-estado velo">{camara.estado === "pidiendo" ? "Encendiendo…" : "Cámara apagada"}</span>
          )}
        </div>
        <div className="knn__resultado" aria-live="off">
          {votacion ? (
            <Veredicto votacion={votacion} clases={clases} />
          ) : (
            <p className="knn__pista">
              {preparando
                ? "Preparando el modelo…"
                : conEjemplos < 2
                  ? "Enseña al menos dos clases para que empiece a adivinar."
                  : "Mirando…"}
            </p>
          )}
        </div>
      </div>

      {visible && (errorCamara || fallo || motor.estado === "error") && (
        <div className="knn__error">
          {errorCamara && <AvisoCamara error={errorCamara} />}
          {(fallo || motor.estado === "error") && (
            <div className="aviso" role="alert">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v6M12 16.5v.5" />
              </svg>
              <p>
                <strong>El modelo dejó de responder</strong>
                <br />
                <span>Puede pasar si el teléfono se queda sin memoria. Lo que enseñaste se conserva.</span>
              </p>
            </div>
          )}
          <div className="knn__controles">
            {errorCamara && (
              <button
                className="boton boton--compacto"
                type="button"
                onClick={() => {
                  tituloLab.current?.focus(); // el botón desaparece: el foco no cae al <body>
                  alReintentarCamara();
                }}
              >
                Activar la cámara de nuevo
              </button>
            )}
            {(fallo || motor.estado === "error") && (
              <button
                className="boton boton--compacto"
                type="button"
                onClick={() => {
                  tituloLab.current?.focus();
                  setFallo(false);
                  motor.reintentar();
                }}
              >
                Reiniciar el modelo
              </button>
            )}
          </div>
        </div>
      )}

      {camara.variasCamaras && (
        <div className="knn__controles">
          <button
            className="boton boton--secundario boton--compacto"
            type="button"
            disabled={camara.estado === "pidiendo"}
            onClick={() => void camara.cambiar()}
          >
            Cambiar cámara
          </button>
        </div>
      )}

      {motor.backend && motor.backend !== "webgl" && (
        <p className="knn__nota velo">
          Tu navegador no ofrece aceleración gráfica (WebGL): el modelo funciona, pero adivina más despacio.
        </p>
      )}

      <section className="knn__clases" aria-labelledby="titulo-clases">
        <h2 id="titulo-clases" className="velo">
          Enséñale
        </h2>
        <ul className="knn__lista-clases" role="list">
          {clases.map((c) => (
            <TarjetaClase
              key={c.id}
              clase={c}
              ensenando={claseEnsenando === c.id}
              disponible={listo}
              puedeBorrar={clases.length > 1}
              alRenombrar={(n) => renombrar(c.id, n)}
              alEmpezar={(rafaga) => empezarEnsenanza(c.id, rafaga)}
              alTerminar={terminarEnsenanza}
              alBorrar={() => borrarClase(c.id)}
            />
          ))}
        </ul>
        <div className="knn__controles">
          {clases.length < LETRAS.length && (
            <button ref={botonAnadir} className="boton boton--secundario boton--compacto" type="button" onClick={anadirClase}>
              Añadir clase
            </button>
          )}
          {totalEjemplos > 0 &&
            (confirmarBorrado ? (
              <span className="knn__confirmar" role="group" aria-label="¿Borrar todos los ejemplos?">
                <button className="boton boton--compacto" type="button" onClick={borrarTodo} autoFocus>
                  Sí, borrar todo
                </button>
                <button
                  className="boton boton--secundario boton--compacto"
                  type="button"
                  onClick={() => {
                    setConfirmarBorrado(false);
                    requestAnimationFrame(() => document.getElementById("boton-borrar-todo")?.focus());
                  }}
                >
                  Cancelar
                </button>
              </span>
            ) : (
              <button
                id="boton-borrar-todo"
                className="boton boton--secundario boton--compacto"
                type="button"
                onClick={() => setConfirmarBorrado(true)}
              >
                Borrar todo
              </button>
            ))}
        </div>
      </section>

      <section className="panel knn__votacion" aria-labelledby="titulo-votacion">
        <h2 id="titulo-votacion">Quién votó</h2>
        <ControlK k={k} ejemplos={totalEjemplos} alCambiar={cambiarK} />
        {votacion ? (
          <>
            <p className="knn__ayuda">
              Los {votacion.k} ejemplos más parecidos al cuadro de ahora. d es la distancia: 0 es idéntico.
            </p>
            <Vecinos votacion={votacion} clases={clases} filas={filas} />
          </>
        ) : (
          <p className="knn__ayuda">Cuando haya dos clases con ejemplos, aquí verás los vecinos que votan.</p>
        )}
      </section>

      <section className="panel siguiente" aria-labelledby="titulo-reto">
        <h2 id="titulo-reto" className="solo-lector">
          Y después
        </h2>
        <button
          className="boton"
          type="button"
          aria-expanded={reto}
          aria-controls="panel-reto"
          onClick={() => setReto((r) => !r)}
        >
          Siguiente: probar con un ejemplo difícil
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={reto ? "M5 9l7 7 7-7" : "M9 5l7 7-7 7"} />
          </svg>
        </button>
        <div id="panel-reto" className="knn__reto" hidden={!reto} tabIndex={-1} ref={panelReto}>
          <p>
            Muéstrale algo que esté entre {a ? `«${nombreDe(a)}»` : "una clase"} y {b ? `«${nombreDe(b)}»` : "otra"}: medio
            objeto tapado, los dos a la vez o algo parecido a ambos.
          </p>
          <p>Mira cómo se reparten los votos y cambia k: con k = 1 decide un solo vecino; con k = 10, la mayoría.</p>
        </div>
      </section>
    </div>
  );
}
