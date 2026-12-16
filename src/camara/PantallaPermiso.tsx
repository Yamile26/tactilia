import type { ReactNode } from "react";
import type { ErrorCamara } from "./useCamara";
import "./camara.css";

const ERRORES: Record<ErrorCamara, [string, string]> = {
  denegado: [
    "No tenemos permiso para usar la cámara",
    "Actívalo en los ajustes del navegador (el candado junto a la dirección) y vuelve a intentarlo.",
  ],
  sin_camara: ["No encontramos una cámara", "Conecta una o prueba desde el teléfono."],
  no_compatible: [
    "Este navegador no puede abrir la cámara aquí",
    "Hace falta abrir la app con https y un navegador actualizado.",
  ],
  ocupada: ["La cámara está ocupada", "Ciérrala en otras apps y vuelve a intentarlo."],
  cortada: ["La cámara se apagó", "Otra app la tomó o el sistema la cerró. Vuelve a activarla."],
  otro: ["La cámara no respondió", "Vuelve a intentarlo en un momento."],
};

/** Aviso de error de cámara, con qué pasó y qué hacer */
export function AvisoCamara({ error }: { error: ErrorCamara }) {
  return (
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
  );
}

interface PropsPermiso {
  /** Qué va a pasar con la cámara en este módulo */
  children: ReactNode;
  /** La promesa de privacidad: qué no sale del dispositivo */
  privacidad: ReactNode;
  error: ErrorCamara | null;
  pidiendo: boolean;
  alActivar(): void;
  /** Otra forma de seguir sin cámara (por ejemplo, una imagen de ejemplo) */
  alternativa?: { texto: string; alUsar(): void };
}

/**
 * Pantalla previa a pedir la cámara, común a los módulos con cámara: explica
 * qué se hará, promete privacidad, muestra el error si lo hubo y ofrece
 * reintentar. El navegador pide el permiso solo al pulsar «Activar cámara».
 */
export function PantallaPermiso({ children, privacidad, error, pidiendo, alActivar, alternativa }: PropsPermiso) {
  return (
    <div className="panel permiso">
      {children}
      <p className="permiso__privacidad">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        <span>{privacidad}</span>
      </p>
      {error && <AvisoCamara error={error} />}
      <div className="permiso__acciones">
        <button className="boton" type="button" data-mision="activar-camara" aria-busy={pidiendo || undefined} onClick={() => !pidiendo && alActivar()}>
          {pidiendo ? "Esperando permiso…" : error ? "Intentar de nuevo" : "Activar cámara"}
        </button>
        {alternativa && (
          <button className="boton boton--secundario" type="button" data-mision="sin-camara" onClick={alternativa.alUsar}>
            {alternativa.texto}
          </button>
        )}
      </div>
      <p className="permiso__nota">El navegador te pedirá permiso para usar la cámara.</p>
    </div>
  );
}
