/* Quiz de 3 preguntas, antes (se puede saltar) y después del módulo.
 * Opción múltiple con radios nativos (teclado y lector de pantalla tal cual),
 * opciones de 44 px como mínimo, sin límite de tiempo. El orden de las
 * opciones se baraja en cada intento. */
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { IdModuloAnalytics } from "../servicios/analytics";
import { barajar, PREGUNTAS, puntuar, type Pregunta } from "./preguntas";
import "./quiz.css";

export type Respuestas = Record<string, string>;

interface Props {
  modulo: IdModuloAnalytics;
  modo: "pre" | "post";
  alTerminar(respuestas: Respuestas, score: number, total: number): void;
  /** Solo en el previo */
  alSaltar?(): void;
}

export function Quiz({ modulo, modo, alTerminar, alSaltar }: Props) {
  const [preguntas] = useState(() => PREGUNTAS[modulo].map((p) => ({ ...p, opciones: barajar(p.opciones) })));
  const [respuestas, setRespuestas] = useState<Respuestas>({});
  const [faltan, setFaltan] = useState(0); // intentos con preguntas sin responder (0: ninguno)
  const titulo = useRef<HTMLHeadingElement>(null);
  const id = `quiz-${modo}-${modulo}`;

  // Sin foco automático: el previo aparece bajo la intro (que lleva el foco)
  // y el final aparece mientras se juega (se anuncia, no interrumpe)

  const enviar = (e: FormEvent) => {
    e.preventDefault();
    const sin = preguntas.find((p) => !respuestas[p.id]);
    if (sin) {
      setFaltan((n) => n + 1);
      document.querySelector<HTMLInputElement>(`input[name="${id}-${sin.id}"]`)?.focus();
      return;
    }
    alTerminar(respuestas, puntuar(preguntas, respuestas), preguntas.length);
  };

  return (
    <section className="panel quiz" aria-labelledby={`${id}-titulo`}>
      <header>
        <h2 id={`${id}-titulo`} tabIndex={-1} ref={titulo}>
          {modo === "pre" ? "Antes de empezar: 3 preguntas rápidas" : "Ahora, las mismas 3 preguntas"}
        </h2>
        <p className="quiz__nota">
          {modo === "pre"
            ? "No cuentan: solo miden cuánto aprendes. Sin límite de tiempo."
            : "Completaste el módulo. Responde otra vez para ver cuánto aprendiste."}
        </p>
      </header>
      <form className="quiz__form" onSubmit={enviar} noValidate>
        {preguntas.map((p, i) => (
          <fieldset key={p.id} className="quiz__pregunta">
            <legend>
              <span className="quiz__numero mono" aria-hidden="true">
                {i + 1}
              </span>
              <span className="solo-lector">Pregunta {i + 1} de {preguntas.length}: </span>
              {p.enunciado}
            </legend>
            <div className="quiz__opciones">
              {p.opciones.map((o) => (
                <label key={o.id} className="quiz__opcion">
                  <input
                    type="radio"
                    name={`${id}-${p.id}`}
                    value={o.id}
                    checked={respuestas[p.id] === o.id}
                    onChange={() => {
                      setRespuestas((r) => ({ ...r, [p.id]: o.id }));
                      setFaltan(0);
                    }}
                  />
                  <span>{o.texto}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ))}
        {faltan > 0 && (
          // key: un nodo nuevo en cada intento, para que el lector lo anuncie otra vez
          <p key={faltan} className="quiz__falta" role="alert">
            Te falta responder {preguntas.filter((p) => !respuestas[p.id]).length === 1 ? "una pregunta" : "algunas preguntas"}.
          </p>
        )}
        <div className="quiz__acciones">
          <button className="boton" type="submit">
            {modo === "pre" ? "Listo, empezar" : "Ver mi resultado"}
          </button>
          {alSaltar && (
            <button className="boton boton--secundario" type="button" onClick={alSaltar}>
              Saltar
            </button>
          )}
        </div>
      </form>
    </section>
  );
}

interface PropsResultado {
  modulo: IdModuloAnalytics;
  respuestas: Respuestas;
  score: number;
  total: number;
  /** null si se saltó el previo o no se hizo */
  previo: number | null;
}

/** «Pasaste de X/3 a Y/3», con la explicación de cada respuesta */
export function ResultadoQuiz({ modulo, respuestas, score, total, previo }: PropsResultado) {
  const titulo = useRef<HTMLHeadingElement>(null);
  useEffect(() => titulo.current?.focus(), []);
  const texto = (p: Pregunta, id: string | undefined) => p.opciones.find((o) => o.id === id)?.texto ?? "—";
  return (
    <section className="panel quiz quiz--resultado" aria-labelledby={`resultado-${modulo}`}>
      <h2 id={`resultado-${modulo}`} tabIndex={-1} ref={titulo}>
        {previo === null ? `Obtuviste ${score}/${total}` : `Pasaste de ${previo}/${total} a ${score}/${total}`}
      </h2>
      <ol className="quiz__explicaciones" role="list">
        {PREGUNTAS[modulo].map((p, i) => {
          const bien = respuestas[p.id] === p.correcta;
          return (
            <li key={p.id} className="quiz__explicacion" data-bien={bien || undefined}>
              <p className="quiz__enunciado">
                <span className="quiz__numero mono" aria-hidden="true">
                  {i + 1}
                </span>
                {p.enunciado}
              </p>
              <p>
                <span className="quiz__marca" aria-hidden="true">
                  {bien ? "✓" : "✗"}
                </span>{" "}
                <strong>{bien ? "Correcta" : "Incorrecta"}:</strong> {texto(p, respuestas[p.id])}
              </p>
              {!bien && (
                <p>
                  <strong>La correcta:</strong> {texto(p, p.correcta)}
                </p>
              )}
              <p className="quiz__porque">{p.explicacion}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
