import simbolo from "../assets/simbolo.png";
import { PrivacidadPortada } from "../componentes/Consentimiento";
import { TextoDecodificado } from "../componentes/TextoDecodificado";
import { Tesela } from "../componentes/Tesela";
import { BotonPausarFondo } from "../fondo/BotonPausarFondo";
import { MODULOS } from "../modulos";
import { Compartir } from "../componentes/Compartir";
import { useEnfocarAlEntrar } from "./useEnfocarAlEntrar";

/** Escalonado del efecto de texto: logo y luego cada módulo */
const PASO = 70;

export function Inicio() {
  const titulo = useEnfocarAlEntrar<HTMLHeadingElement>();
  return (
    <main>
      <section className="inicio pantalla" aria-labelledby="titulo-app">
        <div className="barra-inicio">
          <BotonPausarFondo />
        </div>

        <header className="portada">
          {/* El símbolo del logo; el nombre lo dice el h1 (el wordmark con su cursor) */}
          <img className="portada__simbolo" src={simbolo} alt="" width={112} height={112} decoding="async" />
          <h1 className="logo velo" id="titulo-app" tabIndex={-1} ref={titulo}>
            <TextoDecodificado>TáctilIA</TextoDecodificado>
            <span className="logo__cursor" aria-hidden="true" />
          </h1>
          <p className="velo">Experimentos de inteligencia artificial que se tocan. Toca y la luz te sigue.</p>
        </header>

        <nav className="modulos" aria-labelledby="titulo-modulos">
          <h2 id="titulo-modulos" className="velo">
            Elige un experimento
          </h2>
          <ul className="rejilla-modulos" role="list">
            {MODULOS.map((m, i) => (
              <li key={m.id}>
                <Tesela modulo={m} retraso={(i + 1) * PASO} />
              </li>
            ))}
          </ul>
        </nav>

        <div className="portada__compartir">
          <Compartir modulo="home" />
        </div>

        <PrivacidadPortada />
      </section>
    </main>
  );
}
