import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { decidirMetricas, useDecisionMetricas } from "../servicios/consentimiento";
import { esTester } from "../servicios/tester";
import { useAnunciar } from "./Anunciador";

/**
 * Aviso de consentimiento de métricas y su enlace en el pie de página.
 *
 * - No es modal ni roba el foco al cargar: se anuncia por la región viva y
 *   queda al final de la portada, pegado abajo mientras se desplaza.
 * - Solo vive en la portada: nunca aparece encima de un módulo con cámara.
 * - Al reabrirlo desde el pie, el foco va al aviso; al decidir, vuelve al
 *   enlace del pie (donde se puede cambiar otra vez).
 */
export function PrivacidadPortada() {
  const decision = useDecisionMetricas();
  const anunciar = useAnunciar();
  const [reabierto, setReabierto] = useState(false);
  const visible = decision === null || reabierto;
  const titulo = useRef<HTMLHeadingElement>(null);
  const enlace = useRef<HTMLButtonElement>(null);
  const devolverFoco = useRef(false);

  // Primera visita: avisa al lector de pantalla sin mover el foco
  useEffect(() => {
    if (decision === null) anunciar("Aviso de privacidad al final de la página: ¿aceptas métricas anónimas?");
    // Solo al montar: anunciar no cambia y decision ya se leyó
  }, []);

  useEffect(() => {
    if (reabierto) titulo.current?.focus();
  }, [reabierto]);

  useEffect(() => {
    if (!visible && devolverFoco.current) {
      devolverFoco.current = false;
      enlace.current?.focus();
    }
  }, [visible]);

  const decidir = (nueva: "aceptadas" | "rechazadas") => {
    decidirMetricas(nueva);
    devolverFoco.current = true;
    setReabierto(false);
    anunciar(nueva === "aceptadas" ? "Métricas anónimas activadas." : "Métricas apagadas.");
  };

  return (
    <>
      <footer className="pie velo">
        <span>
          Métricas anónimas: {decision === "aceptadas" ? "activadas" : "apagadas"}.
          {esTester() && " Modo tester: tus visitas no cuentan."}
        </span>
        <button
          className="enlace"
          type="button"
          ref={enlace}
          aria-expanded={visible}
          aria-controls="aviso-privacidad"
          onClick={() => setReabierto(true)}
        >
          Privacidad y métricas
        </button>
        <Link className="enlace" to="/privacidad">
          Política de privacidad
        </Link>
      </footer>

      {visible && (
        <section className="consentimiento" id="aviso-privacidad" aria-labelledby="titulo-privacidad">
          <h2 id="titulo-privacidad" tabIndex={-1} ref={titulo}>
            ¿Nos ayudas a mejorar?
          </h2>
          <p>
            Contamos de forma anónima qué experimentos usas, para mejorar la app. Sin tu nombre ni tu correo. Puedes
            cambiarlo luego en «Privacidad y métricas», al pie.
          </p>
          <Link className="enlace consentimiento__mas" to="/privacidad">
            Qué guardamos y por qué
          </Link>
          <div className="consentimiento__acciones">
            <button className="boton" type="button" onClick={() => decidir("aceptadas")}>
              Aceptar
            </button>
            <button className="boton boton--secundario" type="button" onClick={() => decidir("rechazadas")}>
              Ahora no
            </button>
          </div>
        </section>
      )}
    </>
  );
}
