/* «¿Qué tal estuvo?»: 1 a 5 estrellas y un comentario opcional. Se guarda
 * en Firestore solo al pulsar «Enviar» (voluntario: no depende del
 * consentimiento de métricas). Sin conexión, avisa y deja reintentar sin
 * duplicar. */
import { useRef, useState, type FormEvent } from "react";
import { track, type IdModuloAnalytics } from "../servicios/analytics";
import { enviarFeedback, ErrorFeedback, MAX_COMENTARIO, nuevoIdFeedback, type MotivoFallo } from "../servicios/feedback";
import "./feedback.css";

const FALLOS: Record<MotivoFallo, string> = {
  sin_conexion: "No hay conexión, así que no se envió. Revisa la conexión y pulsa «Reintentar».",
  tiempo: "Está tardando más de lo normal. Revisa la conexión y pulsa «Reintentar» (no se enviará dos veces).",
  sin_servicio: "No se pudo enviar ahora. Pulsa «Reintentar» en un momento.",
  rechazado: "No se pudo guardar tu opinión. Pulsa «Reintentar»; si se repite, prueba más tarde.",
};

const NOMBRES = ["Muy mal", "Mal", "Regular", "Bien", "Muy bien"];

interface Props {
  modulo: IdModuloAnalytics;
  /** Al enviarse o al pulsar «Ahora no» */
  alTerminar(enviado: boolean): void;
}

export function Feedback({ modulo, alTerminar }: Props) {
  const [id] = useState(nuevoIdFeedback);
  const [rating, setRating] = useState(0);
  const [comentario, setComentario] = useState("");
  const [estado, setEstado] = useState<"editando" | "enviando" | MotivoFallo>("editando");
  const [sinRating, setSinRating] = useState(0); // intentos sin estrellas (0: ninguno)
  // Lo enviado: si quedó en cola («Está tardando…»), el reintento espera ese
  // mismo envío, así que los campos no se pueden cambiar hasta que se resuelva
  const enviado = useRef<{ rating: number } | null>(null);
  const primera = useRef<HTMLInputElement>(null);
  const aviso = useRef<HTMLParagraphElement>(null);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    if (estado === "enviando") return;
    if (!rating) {
      setSinRating((n) => n + 1);
      primera.current?.focus();
      return;
    }
    enviado.current ??= { rating };
    setEstado("enviando");
    try {
      await enviarFeedback(id, { modulo, rating, comentario });
      track("feedback_sent", { module: modulo, rating: enviado.current.rating });
      alTerminar(true);
    } catch (error) {
      const motivo = error instanceof ErrorFeedback ? error.motivo : "sin_servicio";
      // Solo «tiempo» deja el envío en cola; con los demás no se guardó nada y se puede corregir
      if (motivo !== "tiempo") enviado.current = null;
      setEstado(motivo);
      // El aviso recibe el foco (y así se lee): sin role="alert", para no leerlo dos veces
      requestAnimationFrame(() => aviso.current?.focus());
    }
  };

  const fallo = estado !== "editando" && estado !== "enviando" ? estado : null;
  const bloqueado = estado === "enviando" || estado === "tiempo";

  return (
    <section className="panel feedback" aria-labelledby={`feedback-${modulo}`}>
      <h2 id={`feedback-${modulo}`}>¿Qué tal estuvo?</h2>
      <form className="feedback__form" onSubmit={(e) => void enviar(e)} noValidate>
        <fieldset
          className="feedback__estrellas"
          disabled={bloqueado}
          aria-describedby={sinRating ? `sin-rating-${modulo}` : undefined}
        >
          <legend className="solo-lector">Tu valoración, de 1 a 5 estrellas</legend>
          {NOMBRES.map((nombre, i) => {
            const v = i + 1;
            return (
              <label key={v} className="estrella" data-lleno={v <= rating || undefined}>
                <input
                  ref={v === 1 ? primera : undefined}
                  type="radio"
                  name={`rating-${modulo}`}
                  value={v}
                  checked={rating === v}
                  onChange={() => {
                    setRating(v);
                    setSinRating(0);
                  }}
                />
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6-5.4-2.9-5.4 2.9 1.1-6-4.5-4.2 6.1-.8z" />
                </svg>
                <span className="solo-lector">
                  {v} {v === 1 ? "estrella" : "estrellas"}: {nombre}
                </span>
              </label>
            );
          })}
          <span className="feedback__valor mono" aria-hidden="true">
            {rating ? NOMBRES[rating - 1] : ""}
          </span>
        </fieldset>
        {sinRating > 0 && (
          <p key={sinRating} id={`sin-rating-${modulo}`} className="feedback__error" role="alert">
            Elige de 1 a 5 estrellas para enviar.
          </p>
        )}

        <label className="feedback__comentario">
          <span>Comentario (opcional)</span>
          <textarea
            value={comentario}
            maxLength={MAX_COMENTARIO}
            rows={3}
            readOnly={bloqueado}
            aria-describedby={`nota-feedback-${modulo} contador-feedback-${modulo}`}
            onChange={(e) => setComentario(e.target.value)}
          />
        </label>
        {/* Fuera de la etiqueta y sin aria-live: se lee al entrar al campo, no en cada tecla */}
        <span id={`contador-feedback-${modulo}`} className="feedback__contador mono">
          {comentario.length >= MAX_COMENTARIO - 50 ? `${comentario.length} de ${MAX_COMENTARIO} caracteres` : ""}
        </span>
        <p id={`nota-feedback-${modulo}`} className="feedback__nota">
          No escribas datos personales. Tu opinión se guarda solo si pulsas «Enviar», aunque no hayas aceptado las
          métricas.
        </p>

        {fallo && (
          <p key={estado} className="feedback__error" tabIndex={-1} ref={aviso}>
            {FALLOS[fallo]}
          </p>
        )}

        <div className="feedback__acciones">
          <button className="boton" type="submit" aria-disabled={estado === "enviando" || undefined}>
            {estado === "enviando" ? "Enviando…" : fallo ? "Reintentar" : "Enviar"}
          </button>
          <button
            className="boton boton--secundario"
            type="button"
            aria-disabled={estado === "enviando" || undefined}
            onClick={() => estado !== "enviando" && alTerminar(false)}
          >
            Ahora no
          </button>
        </div>
      </form>
    </section>
  );
}
