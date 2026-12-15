import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { ProveedorAnuncios } from "./componentes/Anunciador";
import { DefinicionSol } from "./componentes/Sol";
import { FondoAnimado } from "./fondo/FondoAnimado";
import { ProveedorFondo } from "./fondo/ProveedorFondo";
import { Inicio } from "./pantallas/Inicio";

// Cada módulo se carga solo al entrar: la portada no paga su peso
const ModuloFiltros = lazy(() => import("./experimentos/filtros/ModuloFiltros"));
const ModuloCamara = lazy(() => import("./experimentos/camara/ModuloCamara"));
const ModuloRecta = lazy(() => import("./experimentos/recta/ModuloRecta"));
const ModuloDescenso = lazy(() => import("./experimentos/descenso/ModuloDescenso"));
const Privacidad = lazy(() => import("./pantallas/Privacidad"));

export function App() {
  return (
    <ProveedorFondo>
      <ProveedorAnuncios>
        {/* El fondo vive fuera de las rutas: no se reinicia al cambiar de pantalla */}
        <FondoAnimado modo="mixto" />
        <DefinicionSol />
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Inicio />} />
            <Route path="/modulo/filtros" element={<ModuloFiltros />} />
            <Route path="/modulo/camara" element={<ModuloCamara />} />
            <Route path="/modulo/recta" element={<ModuloRecta />} />
            <Route path="/modulo/descenso" element={<ModuloDescenso />} />
            <Route path="/privacidad" element={<Privacidad />} />
            {/* Módulos «Próximamente» o inexistentes: a la portada, nunca una ruta rota */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </ProveedorAnuncios>
    </ProveedorFondo>
  );
}
