/* Cierre del módulo, al final del laboratorio:
 *   completado → «Lo que descubriste» (si el módulo lo tiene) y el quiz final → resultado con explicaciones → «¿Qué tal estuvo?» → gracias
 * y siempre, abajo, «Compartir TáctilIA». */
import { useEffect, useRef, useState } from "react";
import { useAnunciar } from "../componentes/Anunciador";
import { Compartir } from "../componentes/Compartir";
import { Feedback } from "../componentes/Feedback";
import type { Resumen } from "../misiones/motor";
import { track, type IdModuloAnalytics } from "../servicios/analytics";
import { OPINION_ACEPTADA } from "../servicios/feedback";
import { LoQueDescubriste } from "./LoQueDescubriste";
import { tieneQuiz } from "./preguntas";
import type { ResultadoPrevio } from "./estado";
import { Quiz, ResultadoQuiz, type Respuestas } from "./Quiz";

type Paso = { tipo: "quiz"; desde: number } | { tipo: "resultado"; respuestas: Respuestas; score: number; total: number } | { tipo: "sin_quiz" };

interface Props {
  modulo: IdModuloAnalytics;
  completado: boolean;
  /** Lo que pasó con el quiz previo (null: no se hizo en esta ni en otra visita) */
  previo: ResultadoPrevio | null;
  /** «Lo que descubriste», justo antes del quiz final */
  resumen?: Resumen;
}

export function Cierre({ modulo, completado, previo, resumen }: Props) {
  const anunciar = useAnunciar();
  const [paso, setPaso] = useState<Paso | null>(null);
  // Sin reglas de Firestore para este módulo, no se pide opinión (fallaría al enviar)
  const [opinion, setOpinion] = useState<"pendiente" | "enviada" | "omitida">(() =>
    OPINION_ACEPTADA.includes(modulo) ? "pendiente" : "omitida",
  );
  const gracias = useRef<HTMLParagraphElement>(null);

  // Al completar: aparece el quiz final (una vez por visita) y se avisa.
  // Un módulo sin preguntas todavía (lista vacía en preguntas.ts) pasa directo al final.
  const conQuiz = tieneQuiz(modulo);
  useEffect(() => {
    if (!completado || paso) return;
    if (!conQuiz) {
      setPaso({ tipo: "sin_quiz" });
      anunciar("¡Completaste el módulo!");
      return;
    }
    setPaso({ tipo: "quiz", desde: performance.now() });
    anunciar(
      resumen
        ? "¡Completaste el módulo! Abajo verás lo que descubriste y las mismas 3 preguntas del principio."
        : "¡Completaste el módulo! Abajo te esperan las mismas 3 preguntas del principio.",
    );
  }, [completado, paso, anunciar, conQuiz, resumen]);

  const pedida = useRef(opinion === "pendiente");
  useEffect(() => {
    if (opinion !== "pendiente" && pedida.current) gracias.current?.focus();
  }, [opinion]);

  return (
    <div className="cierre">
      {paso && resumen && <LoQueDescubriste modulo={modulo} resumen={resumen} />}
      {paso?.tipo === "quiz" && (
        <Quiz
          modulo={modulo}
          modo="post"
          alTerminar={(respuestas, score, total) => {
            track("quiz_post_score", { module: modulo, score, total, seconds: Math.round((performance.now() - paso.desde) / 1000) });
            setPaso({ tipo: "resultado", respuestas, score, total });
          }}
        />
      )}
      {/* Sin preguntas: solo la felicitación (y la opinión, si las reglas la aceptan) */}
      {paso?.tipo === "sin_quiz" &&
        (opinion === "pendiente" ? (
          <>
            <p className="panel cierre__gracias">¡Completaste el módulo!</p>
            <Feedback modulo={modulo} alTerminar={(enviada) => setOpinion((o) => (o === "pendiente" ? (enviada ? "enviada" : "omitida") : o))} />
          </>
        ) : (
          <p className="panel cierre__gracias" tabIndex={-1} ref={gracias}>
            {opinion === "enviada" ? "¡Gracias por tu opinión!" : "¡Completaste el módulo! Si quieres, comparte TáctilIA:"}
          </p>
        ))}
      {paso?.tipo === "resultado" && (
        <>
          <ResultadoQuiz
            modulo={modulo}
            respuestas={paso.respuestas}
            score={paso.score}
            total={paso.total}
            previo={previo && previo !== "saltado" ? previo.score : null}
          />
          {opinion === "pendiente" ? (
            <Feedback modulo={modulo} alTerminar={(enviada) => setOpinion((o) => (o === "pendiente" ? (enviada ? "enviada" : "omitida") : o))} />
          ) : (
            <p className="panel cierre__gracias" tabIndex={-1} ref={gracias}>
              {opinion === "enviada" ? "¡Gracias por tu opinión!" : "Listo. Si quieres, comparte TáctilIA:"}
            </p>
          )}
        </>
      )}
      <Compartir modulo={modulo} />
    </div>
  );
}
