import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAnunciar } from "../componentes/Anunciador";
import { decidirMetricas, useDecisionMetricas } from "../servicios/consentimiento";
import { firebaseConfigurado, obtenerAuth } from "../servicios/firebase";
import { sesionEnCurso } from "../servicios/sesion";
import { useEnfocarAlEntrar } from "./useEnfocarAlEntrar";

/* TáctilIA · /privacidad.
 *
 * Describe solo lo que la app hace de verdad (revisado contra el código):
 *  - Firestore: users/{uid} { creadoEn, ultimaVisita, version } (sesion.ts) y,
 *    si la persona la envía, feedback/{id} { uid, modulo, rating, comentario?,
 *    creadoEn, version } (feedback.ts).
 *  - Analytics solo con «Aceptar» (consentimiento.ts, analytics.ts), sin
 *    señales de Google ni anuncios, sin uid (no hay setUserId).
 *  - Cámara: todo en el dispositivo; modelos y wasm desde /modelos/ (recursos.ts).
 *  - localStorage tactilia-*, sessionStorage tactilia-origen-contado, la sesión
 *    de Firebase Auth (IndexedDB) y las cachés del service worker.
 *  - Visitar /privacidad no crea el identificador: App.tsx no inicia la sesión
 *    en esta ruta, e <Identificador> solo lee la que ya existe.
 * Si cambia algo de eso, cambia esta página y FECHA. */

const FECHA = "15 de diciembre de 2026";

const CORREO_CONTACTO = "ypdv.26@gmail.com";

/** mailto para pedir el borrado, con el identificador ya escrito si lo hay */
function correoBorrado(uid?: string): string {
  const asunto = encodeURIComponent("Borrar mis datos de TáctilIA");
  const cuerpo = encodeURIComponent(
    uid ? `Hola. Quiero que borren mis datos. Mi identificador anónimo es: ${uid}` : "Hola. Quiero que borren mis datos.",
  );
  return `mailto:${CORREO_CONTACTO}?subject=${asunto}&body=${cuerpo}`;
}

export default function Privacidad() {
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  return (
    <main>
      <section className="privacidad pantalla" aria-labelledby="titulo-privacidad-pagina">
        <div className="barra-modulo">
          <Link className="volver" to="/" aria-label="Volver al inicio">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </Link>
          <h1 className="velo" id="titulo-privacidad-pagina" tabIndex={-1} ref={titulo}>
            Privacidad
          </h1>
        </div>

        <p className="privacidad__resumen velo">
          <strong>En corto:</strong> no te pedimos nombre ni correo, la cámara no sale de tu dispositivo y las métricas
          solo se activan si tú dices que sí.
        </p>

        <section aria-labelledby="p-que-es">
          <h2 id="p-que-es">Qué es TáctilIA</h2>
          <p>
            Experimentos de inteligencia artificial que se tocan, pensados para estudiantes. La hace Yamile Del Aguila,
            en Perú.
          </p>
          <p>Contacto, para dudas o para pedir que borremos tus datos:</p>
          <a className="enlace privacidad__correo" href={`mailto:${CORREO_CONTACTO}`}>
            {CORREO_CONTACTO}
          </a>
        </section>

        <section aria-labelledby="p-datos">
          <h2 id="p-datos">Qué datos guardamos</h2>
          <ul>
            <li>
              <strong>Un identificador anónimo</strong> para este navegador: una serie de letras y números, sin tu nombre
              ni tu correo.
            </li>
            <li>
              <strong>Cuándo entraste:</strong> la fecha de tu primera visita y de la última.
            </li>
            <li>
              <strong>Tu opinión, solo si la envías:</strong> las estrellas (de 1 a 5), el comentario si escribes uno, y
              de qué experimento es.
            </li>
          </ul>
          <p className="privacidad__aviso">
            En el comentario, no escribas tu nombre, tu correo, tu colegio ni otros datos personales.
          </p>
          <p>Se guardan en Firebase, un servicio de Google. No vendemos ni compartimos estos datos.</p>
        </section>

        <section aria-labelledby="p-camara">
          <h2 id="p-camara">La cámara</h2>
          <ul>
            <li>Solo se enciende si la activas, y se apaga al salir del experimento.</li>
            <li>
              El video se procesa <strong>en tu dispositivo</strong>. No se graba ni se sube a ningún servidor. Tampoco
              las fotos que le enseñas al modelo ni los puntos de tu mano: se borran al salir.
            </li>
            <li>Los modelos de inteligencia artificial se descargan de nuestro propio sitio, no de otras empresas.</li>
            <li>Todos los experimentos se pueden usar sin cámara.</li>
          </ul>
        </section>

        <section aria-labelledby="p-metricas">
          <h2 id="p-metricas">Métricas (Google Analytics)</h2>
          <p>
            Están <strong>apagadas</strong> hasta que pulsas «Aceptar». Si aceptas, usamos Google Analytics (a través de
            Firebase) para saber:
          </p>
          <ul>
            <li>qué experimentos se abren y cuáles se completan;</li>
            <li>cuánto tiempo toman;</li>
            <li>cuántas respuestas del quiz se aciertan, antes y después;</li>
            <li>qué controles se usan (por ejemplo, si con la mano o con el dedo).</li>
          </ul>
          <p>
            No medimos nada personal: ni tu nombre, ni lo que escribes, ni imágenes. Sin publicidad ni seguimiento para
            anuncios. Google Analytics guarda sus propias cookies en tu navegador.
          </p>
          <EstadoMetricas />
        </section>

        <section aria-labelledby="p-navegador">
          <h2 id="p-navegador">Qué guarda tu navegador</h2>
          <ul>
            <li>
              Tus elecciones, para no preguntarte cada vez: si aceptaste las métricas, si ya viste las instrucciones o el
              quiz de cada experimento y si pausaste el fondo animado.
            </li>
            <li>El identificador anónimo, para reconocerte en la próxima visita.</li>
            <li>
              Una copia de la app y de los modelos (la caché), para que cargue rápido y funcione sin conexión.
            </li>
          </ul>
          <p>Puedes borrarlo todo desde la configuración de tu navegador («borrar datos de sitios»).</p>
        </section>

        {/* PENDIENTE(revisión legal Ley 29733): Yamile confirma esta sección (y la edad) con asesoría legal */}
        <section aria-labelledby="p-menores">
          <h2 id="p-menores">Menores de edad</h2>
          <p>
            TáctilIA no pide datos personales: ni nombre, ni correo, ni fotos que salgan del dispositivo. Aun así,
            recomendamos que <strong>los menores de 14 años la usen con permiso de una persona adulta</strong> (su
            madre, padre, tutor o docente).
          </p>
        </section>

        <section aria-labelledby="p-borrar">
          <h2 id="p-borrar">Borrar tus datos</h2>
          <p>
            Para que borremos lo que está guardado de este navegador (el identificador, las fechas y tus opiniones),
            envíanos el identificador de abajo a {CORREO_CONTACTO}. Lo borramos y te avisamos.
          </p>
          <Identificador />
          <p>
            <strong>Cuánto tiempo los guardamos:</strong> hasta que pidas borrarlos. Las métricas de Google Analytics no
            van unidas a este identificador; Google las conserva un tiempo limitado y luego las borra.
          </p>
        </section>

        <p className="privacidad__fecha velo">Última actualización: {FECHA}.</p>
      </section>
    </main>
  );
}

/** Estado de las métricas y el botón para cambiarlo, aquí mismo */
function EstadoMetricas() {
  const decision = useDecisionMetricas();
  const anunciar = useAnunciar();
  const activas = decision === "aceptadas";
  const cambiar = () => {
    decidirMetricas(activas ? "rechazadas" : "aceptadas");
    anunciar(activas ? "Métricas apagadas." : "Métricas anónimas activadas.");
  };
  return (
    <div className="privacidad__caja">
      <p>
        Ahora mismo, en este navegador: <strong>{activas ? "activadas" : "apagadas"}</strong>.
      </p>
      <button className="boton boton--secundario" type="button" onClick={cambiar}>
        {activas ? "Apagar las métricas" : "Activar las métricas"}
      </button>
    </div>
  );
}

type EstadoId = { tipo: "cargando" } | { tipo: "ninguno" } | { tipo: "id"; uid: string };

/** El identificador anónimo de este navegador, si ya existe (no crea uno nuevo) */
function Identificador() {
  const [estado, setEstado] = useState<EstadoId>({ tipo: firebaseConfigurado ? "cargando" : "ninguno" });
  const [copiado, setCopiado] = useState<"si" | "no" | null>(null);
  const anunciar = useAnunciar();

  useEffect(() => {
    if (!firebaseConfigurado) return;
    let vivo = true;
    void (async () => {
      try {
        // Si se vino de otra pantalla y la sesión aún se está creando, espera a que termine
        await sesionEnCurso();
        const auth = await obtenerAuth();
        await auth?.authStateReady();
        const uid = auth?.currentUser?.uid;
        if (vivo) setEstado(uid ? { tipo: "id", uid } : { tipo: "ninguno" });
      } catch {
        if (vivo) setEstado({ tipo: "ninguno" });
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const copiar = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      setCopiado("si");
      anunciar("Identificador copiado");
    } catch {
      setCopiado("no");
      anunciar("No se pudo copiar. Selecciona el texto y cópialo a mano.");
    }
  };

  return (
    <div className="privacidad__caja" aria-live="polite">
      {estado.tipo === "cargando" && <p>Buscando el identificador de este navegador…</p>}
      {estado.tipo === "ninguno" && <p>Este navegador no tiene un identificador guardado: no hay datos tuyos que borrar.</p>}
      {estado.tipo === "id" && (
        <>
          <p>Tu identificador anónimo:</p>
          <code className="privacidad__id">{estado.uid}</code>
          <button className="boton boton--secundario" type="button" onClick={() => void copiar(estado.uid)}>
            Copiar identificador
          </button>
          <a className="enlace" href={correoBorrado(estado.uid)}>
            Pedir el borrado por correo
          </a>
          {copiado === "si" && <p>Copiado.</p>}
          {copiado === "no" && <p>No se pudo copiar: selecciona el texto y cópialo a mano.</p>}
        </>
      )}
    </div>
  );
}
