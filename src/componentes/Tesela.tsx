import type { MouseEvent } from "react";
import { Link } from "react-router-dom";
import { useFondo } from "../fondo/contexto";
import { track } from "../servicios/analytics";
import type { Modulo } from "../modulos";
import { Sol } from "./Sol";
import { TextoDecodificado } from "./TextoDecodificado";

/** Tarjeta de módulo: al tocarla, la luz del fondo vuela hacia ella */
export function Tesela({ modulo, retraso }: { modulo: Modulo; retraso: number }) {
  const { control } = useFondo();
  const alTocar = (e: MouseEvent<HTMLAnchorElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    // Con teclado no hay coordenadas: el centro de la tarjeta
    control?.atraer(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
    track("modulo_abierto", { modulo: modulo.id });
  };
  return (
    <Link className="tesela" to={`/modulo/${modulo.id}`} onClick={alTocar}>
      <Sol />
      <span className="tesela__texto">
        <span className="tesela__concepto">{modulo.concepto}</span>
        <strong>
          <TextoDecodificado retraso={retraso}>{modulo.nombre}</TextoDecodificado>
        </strong>
        <span className="tesela__descripcion">{modulo.descripcion}</span>
      </span>
    </Link>
  );
}
