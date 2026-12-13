import { track } from "../servicios/analytics";
import { useFondo } from "./contexto";

/** Interruptor: el nombre no cambia («Pausar fondo»), cambia aria-pressed */
export function BotonPausarFondo() {
  const { pausado, setPausado } = useFondo();
  return (
    <button
      className="boton boton--secundario boton--compacto boton-fondo"
      type="button"
      aria-pressed={pausado}
      onClick={() => {
        setPausado(!pausado);
        track("fondo_pausado", { pausado: !pausado });
      }}
    >
      <svg className="boton-fondo__pausa" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M9 5v14M15 5v14" />
      </svg>
      <svg className="boton-fondo__animar" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M7 4v16l13-8z" />
      </svg>
      Pausar fondo
    </button>
  );
}
