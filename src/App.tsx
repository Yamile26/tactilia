import { Route, Routes } from "react-router-dom";
import { ProveedorAnuncios } from "./componentes/Anunciador";
import { DefinicionSol } from "./componentes/Sol";
import { FondoAnimado } from "./fondo/FondoAnimado";
import { ProveedorFondo } from "./fondo/ProveedorFondo";
import { Inicio } from "./pantallas/Inicio";
import { ModuloPendiente } from "./pantallas/ModuloPendiente";

export function App() {
  return (
    <ProveedorFondo>
      <ProveedorAnuncios>
        {/* El fondo vive fuera de las rutas: no se reinicia al cambiar de pantalla */}
        <FondoAnimado modo="mixto" />
        <DefinicionSol />
        <Routes>
          <Route path="/" element={<Inicio />} />
          <Route path="/modulo/:id" element={<ModuloPendiente />} />
          <Route path="*" element={<Inicio />} />
        </Routes>
      </ProveedorAnuncios>
    </ProveedorFondo>
  );
}
