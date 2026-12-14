/* Qué pasa con la cámara y el detector de manos, y qué hacer: sin cámara (el
 * dedo), errores de la cámara o del detector (con «Intentar de nuevo» o
 * «Reintentar» y siempre «Seguir con el dedo»), la descarga con su progreso,
 * la preparación y, en marcha, qué mano se ve. Lo comparten los módulos con manos. */
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { AvisoCamara } from "../camara/PantallaPermiso";
import type { useCamara } from "../camara/useCamara";
import type { Gesto } from "./gestos";
import type { useManos } from "./useManos";
import "./estado.css";

export const NOMBRE_GESTO: Record<Gesto, string> = { pellizco: "pellizco", palma: "palma abierta", puno: "puño", ninguno: "mano" };

export interface PropsEstado {
  conCamara: boolean;
  camara: ReturnType<typeof useCamara>;
  manos: ReturnType<typeof useManos>;
  vistas: { n: number; gesto: Gesto };
  errorCamara: ReturnType<typeof useCamara>["error"];
  alUsarCamara(): Promise<void>;
  alUsarDedo(): void;
  /** Texto extra cuando ya se ve la mano (p. ej. qué hacer con dos manos) */
  extra?: ReactNode;
}

const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Qué pasa con la cámara y el detector de manos, y qué hacer */
export function EstadoManos({ conCamara, camara, manos, vistas, errorCamara, alUsarCamara, alUsarDedo, extra }: PropsEstado) {
  const reintentar = useRef<HTMLButtonElement>(null);
  const hayError = Boolean(errorCamara) || manos.estado === "error";
  useEffect(() => {
    if (hayError) reintentar.current?.focus();
  }, [hayError]);

  if (!conCamara) {
    return (
      <div className="manos-estado">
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
      <div className="manos-estado">
        <AvisoCamara error={errorCamara} />
        <div className="manos-estado__botones">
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
      <div className="manos-estado">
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
        <div className="manos-estado__botones">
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
      <div className="manos-estado carga">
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
      <div className="manos-estado">
        <p>{camara.estado === "pidiendo" ? "Esperando permiso…" : "Preparando el detector en tu teléfono…"}</p>
      </div>
    );
  }
  return (
    <div className="manos-estado">
      <p>
        {vistas.n === 0 ? "Muestra tu mano a la cámara." : vistas.n === 1 ? `Veo tu mano: ${NOMBRE_GESTO[vistas.gesto]}.` : "Veo tus dos manos."}
        {manos.delegado === "CPU" && <span className="texto-suave"> Tu equipo usa la CPU: la mano puede ir un poco más lenta.</span>}
      </p>
      {extra}
      {camara.variasCamaras && (
        <button className="boton boton--secundario boton--compacto" type="button" onClick={() => void camara.cambiar()}>
          Cambiar cámara
        </button>
      )}
    </div>
  );
}

