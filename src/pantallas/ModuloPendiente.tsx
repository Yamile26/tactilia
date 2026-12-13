import { Link, Navigate, useParams } from "react-router-dom";
import { TextoDecodificado } from "../componentes/TextoDecodificado";
import { MODULOS } from "../modulos";
import { useEnfocarAlEntrar } from "./useEnfocarAlEntrar";

/** Marcador mientras se construye cada módulo (las pantallas reales llegan después) */
export function ModuloPendiente() {
  const { id } = useParams();
  const modulo = MODULOS.find((m) => m.id === id);
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  if (!modulo) return <Navigate to="/" replace />;
  return (
    <main>
      <section className="modulo pantalla" aria-labelledby="titulo-modulo">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-modulo" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>{modulo.nombre}</TextoDecodificado>
          </h1>
        </div>
        <p className="velo">Este experimento todavía se está construyendo.</p>
      </section>
    </main>
  );
}
