import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./App";
import { registrarOrigen } from "./servicios/origen";
import { iniciarSesion } from "./servicios/sesion";
import "./lib/movimiento"; // fija <html data-movimiento> y lo sigue
import "./estilos/tokens.css";
import "./estilos/base.css";
import "./estilos/componentes.css";
import "./estilos/pantallas.css";

/* iOS Safari no aplica :active sin un listener de toque */
document.addEventListener("touchstart", () => {}, { passive: true });

/* Vibración corta al tocar un botón habilitado */
document.addEventListener("click", (e) => {
  const boton = (e.target as Element | null)?.closest("button");
  if (boton && !boton.disabled && navigator.vibrate) navigator.vibrate(8);
});

// Sesión anónima y users/{uid}: en segundo plano, sin bloquear la portada
void iniciarSesion();

// ?utm_source=… → app_open(source), con consentimiento
registrarOrigen();

createRoot(document.getElementById("raiz")!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
