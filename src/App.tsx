import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { ProveedorAnuncios } from "./componentes/Anunciador";
import { DefinicionSol } from "./componentes/Sol";
import { FondoAnimado } from "./fondo/FondoAnimado";
import { ProveedorFondo } from "./fondo/ProveedorFondo";
import { Inicio } from "./pantallas/Inicio";
import { iniciarSesion } from "./servicios/sesion";

// Cada módulo se carga solo al entrar: la portada no paga su peso
const ModuloFiltros = lazy(() => import("./experimentos/filtros/ModuloFiltros"));
const ModuloCamara = lazy(() => import("./experimentos/camara/ModuloCamara"));
const ModuloRecta = lazy(() => import("./experimentos/recta/ModuloRecta"));
const ModuloDescenso = lazy(() => import("./experimentos/descenso/ModuloDescenso"));
const Privacidad = lazy(() => import("./pantallas/Privacidad"));

/** Rutas que no inician la sesión anónima: /privacidad promete que visitarla no crea un identificador */
const SIN_SESION = new Set(["/privacidad"]);

export function App() {
  const { pathname } = useLocation();

  // Sesión anónima y users/{uid}: en segundo plano, sin bloquear la pantalla.
  // Se inicia en la primera ruta que no sea /privacidad (iniciarSesion es idempotente).
  useEffect(() => {
    if (!SIN_SESION.has(pathname.replace(/\/+$/, "") || "/")) void iniciarSesion();
  }, [pathname]);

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
