import { useEffect, useRef } from "react";
import type { ErrorMotor, ProgresoCarga } from "./motor";

const mb = (bytes: number) => (bytes / 1_000_000).toLocaleString("es", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const TEXTO_FASE: Record<ProgresoCarga["fase"], (p: ProgresoCarga) => string> = {
  pesos: (p) => (p.total ? `Descargando el modelo: ${mb(p.recibidos)} de ${mb(p.total)} MB` : "Descargando el modelo"),
  bibliotecas: () => "Descargando TensorFlow.js",
  preparando: () => "Preparando el modelo en tu dispositivo",
};

const ERRORES: Record<ErrorMotor, [string, string]> = {
  descarga: ["No se pudo descargar el modelo", "Revisa tu conexión y vuelve a intentarlo. Lo que ya bajó no se pierde."],
  sin_backend: [
    "Este navegador no puede ejecutar el modelo",
    "Prueba con un navegador actualizado (Chrome, Edge, Firefox o Safari).",
  ],
};

interface Props {
  progreso: ProgresoCarga;
  error: ErrorMotor | null;
  alReintentar(): void;
}

/** Descarga del modelo: progreso con texto claro, y error con «Reintentar» */
export function PantallaCarga({ progreso, error, alReintentar }: Props) {
  const pct = Math.round(progreso.fraccion * 100);
  const reintentar = useRef<HTMLButtonElement>(null);
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (error) reintentar.current?.focus();
  }, [error]);

  return (
    <div className="panel permiso" aria-labelledby="titulo-carga" role="region">
      <h2 id="titulo-carga" tabIndex={-1} ref={titulo}>
        Preparando el modelo
      </h2>
      <p>
        Descargando el modelo, una sola vez (cerca de 1 MB). La próxima vez se abre al instante, también sin conexión.
      </p>
      {error ? (
        <>
          <div className="aviso" role="alert">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v6M12 16.5v.5" />
            </svg>
            <p>
              <strong>{ERRORES[error][0]}</strong>
              <br />
              <span>{ERRORES[error][1]}</span>
            </p>
          </div>
          <div className="permiso__acciones">
            <button
              ref={reintentar}
              className="boton"
              type="button"
              onClick={() => {
                titulo.current?.focus(); // el botón desaparece: el foco no cae al <body>
                alReintentar();
              }}
            >
              Reintentar
            </button>
            <button className="boton boton--secundario" type="button" onClick={() => location.reload()}>
              Recargar la página
            </button>
          </div>
        </>
      ) : (
        <div className="carga">
          <div className="carga__fila">
            <span id="carga-texto">{TEXTO_FASE[progreso.fase](progreso)}</span>
            <span className="mono" aria-hidden="true">
              {pct} %
            </span>
          </div>
          <div
            className="carga__pista"
            role="progressbar"
            aria-labelledby="titulo-carga"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
            aria-valuetext={`${pct} %. ${TEXTO_FASE[progreso.fase](progreso)}`}
          >
            <span style={{ "--p": `${pct}%` } as React.CSSProperties} />
          </div>
        </div>
      )}
    </div>
  );
}
