import { useCallback, useEffect, useRef, useState } from "react";
import {
  crearModelo,
  descargarModelo,
  elegirBackend,
  ErrorDeMotor,
  importarBibliotecas,
  URL_MODELO,
  type Artefactos,
  type Backend,
  type Bibliotecas,
  type ErrorMotor,
  type Modelo,
  type ProgresoCarga,
} from "./motor";

/** Peso aproximado de las bibliotecas (gzip), solo para repartir la barra de progreso */
const BYTES_BIBLIOTECAS = 330_000;

export type EstadoModelo = "cargando" | "listo" | "dormido" | "error";

/**
 * Descarga y prepara el modelo al montar, y lo libera:
 * - al salir del módulo (desmontar): modelo, artefactos y todo;
 * - al ocultar la pestaña: el modelo sale de la memoria de la GPU. Los pesos
 *   quedan en memoria del navegador para rehacerlo sin red al volver.
 */
export function useModelo() {
  const [estado, setEstado] = useState<EstadoModelo>("cargando");
  const [progreso, setProgreso] = useState<ProgresoCarga>({ fase: "pesos", fraccion: 0, recibidos: 0, total: 0 });
  const [error, setError] = useState<ErrorMotor | null>(null);
  const [backend, setBackend] = useState<Backend | null>(null);
  const [libs, setLibs] = useState<Bibliotecas | null>(null);
  const [modelo, setModelo] = useState<Modelo | null>(null);
  const [intento, setIntento] = useState(0);
  const artefactos = useRef<Artefactos | null>(null);
  const actual = useRef<Modelo | null>(null);
  const vivo = useRef(true);

  const soltar = useCallback(() => {
    actual.current?.liberar();
    actual.current = null;
    setModelo(null);
  }, []);

  // Carga inicial (y cada «Reintentar»)
  useEffect(() => {
    vivo.current = true;
    const control = new AbortController();
    setEstado("cargando");
    setError(null);
    const t0 = performance.now();

    let pesos = { recibidos: 0, total: 0 };
    let bibliotecasListas = false;
    const informar = (preparando = false) => {
      const fase: ProgresoCarga["fase"] = preparando
        ? "preparando"
        : !pesos.total || pesos.recibidos < pesos.total
          ? "pesos"
          : "bibliotecas";
      const total = (pesos.total || 900_000) + BYTES_BIBLIOTECAS;
      const hecho = pesos.recibidos + (bibliotecasListas ? BYTES_BIBLIOTECAS : 0);
      const fraccion = fase === "preparando" ? 0.92 : Math.min(0.9, (hecho / total) * 0.9);
      setProgreso({ fase, fraccion, ...pesos });
    };

    (async () => {
      try {
        const [l, a] = await Promise.all([
          importarBibliotecas()
            .then((l) => {
              bibliotecasListas = true;
              if (!control.signal.aborted) informar();
              return l;
            })
            .catch((e) => Promise.reject(new ErrorDeMotor("descarga", e))),
          artefactos.current
            ? Promise.resolve(artefactos.current)
            : descargarModelo(
                URL_MODELO,
                (recibidos, total) => {
                  pesos = { recibidos, total };
                  if (!control.signal.aborted) informar();
                },
                control.signal,
              ).catch((e) => Promise.reject(e instanceof ErrorDeMotor ? e : new ErrorDeMotor("descarga", e))),
        ]);
        if (control.signal.aborted) return;
        artefactos.current = a;
        informar(true);
        // Un backend puede iniciar y aun así fallar con MobileNet (shaders que
        // no compilan, poca memoria): entonces se prueba el siguiente
        const fallidos: Backend[] = [];
        let b: Backend;
        let m: Modelo;
        for (;;) {
          b = await elegirBackend(l.tf, fallidos);
          try {
            m = await crearModelo(l, a);
            break;
          } catch (e) {
            console.error(`[modelo] MobileNet falló en ${b}`, e); // siempre: es la pista de la causa
            fallidos.push(b);
          }
        }
        if (control.signal.aborted || !vivo.current) {
          m.liberar();
          return;
        }
        actual.current = m;
        setLibs(l);
        setBackend(b);
        setModelo(m);
        setProgreso((p) => ({ ...p, fase: "preparando", fraccion: 1 }));
        setEstado(document.hidden ? "dormido" : "listo");
        if (document.hidden) soltar();
        window.__knn = { ...(window.__knn ?? {}), backend: b, cargaMs: Math.round(performance.now() - t0) };
      } catch (e) {
        if (control.signal.aborted) return;
        console.error("[modelo] falló la carga", e);
        setError(e instanceof ErrorDeMotor ? e.tipo : "descarga");
        setEstado("error");
      }
    })();

    return () => control.abort();
  }, [intento, soltar]);

  // Pestaña oculta: libera el modelo; al volver, lo rehace desde la memoria
  useEffect(() => {
    if (!libs) return;
    let cancelado = false;
    let generacion = 0; // cada ocultar/mostrar invalida la creación en curso
    let creando = false;
    const alCambiar = async () => {
      generacion++;
      if (document.hidden) {
        cancelado = true;
        soltar();
        setEstado((e) => (e === "listo" ? "dormido" : e));
        // Para medir: lo que queda en memoria con la pestaña oculta (el clasificador se libera al re-renderizar)
        setTimeout(() => {
          const m = libs.tf.memory();
          window.__knn = { ...(window.__knn ?? {}), ocultaTensores: m.numTensors, ocultaBytes: m.numBytes };
        }, 300);
        return;
      }
      if (actual.current || !artefactos.current || creando) return;
      cancelado = false;
      const mia = generacion;
      creando = true;
      try {
        let m;
        try {
          m = await crearModelo(libs, artefactos.current);
        } catch (e) {
          // Un reintento antes de rendirse (igual que en el bucle de predicción)
          console.error("[modelo] no se pudo rehacer el modelo; se reintenta", e);
          m = await crearModelo(libs, artefactos.current);
        }
        if (cancelado || mia !== generacion || document.hidden || !vivo.current || actual.current) {
          m.liberar();
          // Se volvió a mostrar mientras se creaba: ahora sí, de nuevo
          if (!document.hidden && !actual.current && vivo.current && !cancelado) {
            creando = false;
            void alCambiar();
          }
          return;
        }
        actual.current = m;
        setModelo(m);
        setEstado("listo");
      } catch (e) {
        console.error("[modelo] no se pudo rehacer el modelo tras el reintento", e);
        setError("sin_backend");
        setEstado("error");
      } finally {
        creando = false;
      }
    };
    document.addEventListener("visibilitychange", alCambiar);
    return () => {
      cancelado = true;
      document.removeEventListener("visibilitychange", alCambiar);
    };
  }, [libs, soltar]);

  // Salir del módulo: todo fuera
  useEffect(
    () => () => {
      vivo.current = false;
      actual.current?.liberar();
      actual.current = null;
      artefactos.current = null;
    },
    [],
  );

  /** Tras un fallo: vuelve a intentar (descarga o backend) */
  const reintentar = useCallback(() => {
    soltar();
    setIntento((n) => n + 1);
  }, [soltar]);

  return { estado, progreso, error, backend, libs, modelo, reintentar };
}

declare global {
  interface Window {
    /** Mediciones del módulo, para medir rendimiento desde fuera */
    __knn?: Record<string, unknown>;
  }
}
