import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useFondo } from "../fondo/contexto";
import type { Modulo } from "../modulos";
import { track } from "../servicios/analytics";
import { Sol } from "./Sol";
import { TextoDecodificado } from "./TextoDecodificado";

/**
 * Tarjeta de módulo. Disponible: enlace, y al tocarla la luz del fondo vuela
 * hacia ella. No disponible: tarjeta sin enlace con la marca «Próximamente»
 * (no es un control, así que no recibe foco ni promete una pantalla).
 */
export function Tesela({ modulo, retraso }: { modulo: Modulo; retraso: number }) {
  const { control } = useFondo();
  const contenido = (
    <>
      <Sol />
      <span className="tesela__texto">
        <span className="tesela__concepto">{modulo.concepto}</span>
        <strong>
          <TextoDecodificado retraso={retraso}>{modulo.nombre}</TextoDecodificado>
        </strong>
        <span className="tesela__descripcion">{modulo.descripcion}</span>
        {!modulo.disponible && <span className="tesela__pronto">Próximamente</span>}
      </span>
    </>
  );

  if (!modulo.disponible) return <div className="tesela tesela--pronto">{contenido}</div>;

  const alTocar = (e: MouseEvent<HTMLAnchorElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Con teclado no hay coordenadas: el centro de la tarjeta
    control?.atraer(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
    track("modulo_abierto", { modulo: modulo.id });
  };
  return (
    <Link className="tesela" to={`/modulo/${modulo.id}`} onClick={alTocar}>
      {contenido}
    </Link>
  );
}
