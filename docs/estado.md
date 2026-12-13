# Estado de TáctilIA

Última actualización: 2026-12-12.

## Stack
- **Base:** Vite 8 + React 19 + TypeScript (estricto), **sin Tailwind ni shadcn**. Los estilos son CSS normal con variables.
- **Dependencias:** react-router-dom, vite-plugin-pwa, firebase, d3, @tensorflow/tfjs, @tensorflow-models/mobilenet y @tensorflow-models/knn-classifier.
- **Fuentes:** locales con @fontsource: JetBrains Mono (400 y 700) e IBM Plex Sans (400 y 600).
- **Firebase:** proyecto `tactilia`, con Auth anónima, Firestore y Analytics.

## Hecho

### Diseño
- **Dirección visual C («Faro») aprobada.** Las decisiones están en `docs/notas.md`.
- **Sistema de diseño** en `src/estilos/`:
  - `tokens.css`, `base.css`, `componentes.css` y `pantallas.css`.
  - La guía completa es `guia-visual.html`.
  - Las propuestas A, B y C quedan archivadas.
- **Contraste:** `scripts/contraste.py`, 38 de 38.

### App
- **`<FondoAnimado />`:**
  - Canvas 2D dibujado siempre a 30 fps, mientras la interfaz va a 60.
  - Modo ligero si la interfaz baja de 40 fps durante 2 s.
  - Se detiene con la pestaña oculta y va lento con movimiento reducido.
  - Herramientas: `?fps` y `?motion=on|reduced`.
  - Botón «Pausar fondo», que se recuerda entre visitas.
- **`<TextoDecodificado />`:** el texto real va en sr-only y no hay saltos de maquetación.
- **Portada:** las cuatro tarjetas de módulo. `/modulo/:id` es un marcador «en construcción».
- **PWA:**
  - Manifiesto e íconos.
  - Service worker con precache de 954 KB (incluye Auth y Firestore).
  - Funciona sin conexión.

### Firebase (verificado en el proyecto real)
- **`src/servicios/firebase.ts`:** lee `VITE_FIREBASE_*` de `.env.local`, que no se sube al repositorio. Sin configuración, la app funciona sin Firebase.
- **Sesión anónima** (`src/servicios/sesion.ts`): un usuario por navegador, recordado entre visitas.
- **Documento `users/{uid}`:** `{ creadoEn, ultimaVisita, version: 1 }`, sin datos personales.
- **`firestore.rules` publicadas:**
  - Cada usuario solo lee y crea su propio documento, con esos campos exactos.
  - Después, solo puede cambiar `ultimaVisita`.
  - Todo lo demás está cerrado.
- **Consentimiento de métricas:**
  - Aviso con «Aceptar» y «Ahora no».
  - Analytics apagado por defecto.
  - La decisión se guarda en `localStorage` y se cambia desde el pie.
  - Accesible: foco gestionado, botones de 44 px.
  - Solo aparece en la portada, así que nunca tapa la cámara.
- **Analytics** (`track()`):
  - Eventos `modulo_abierto` y `fondo_pausado`.
  - Sin señales de Google ni personalización de anuncios.
- **Modo tester** (`?tester=1` / `?tester=0`): propiedad de usuario `tester` y `traffic_type: "internal"`. Cómo filtrarlo: `docs/analytics.md`.

## Falta
- **Pantallas de los módulos:** Dibuja un número (convolución), ¿Qué ve la cámara? (MobileNet), Entrena tu modelo (KNN) y Ajusta la temperatura (muestreo).
  - Al entrar en las de cámara, usar `useFondoSutil()`.
- **Activar el filtro de tráfico interno** en GA4 (opción A de `docs/analytics.md`).
- **Restringir la clave web** a los dominios permitidos (Google Cloud → Credenciales).
- **App Check (reCAPTCHA Enterprise),** para que solo la app pueda escribir en Firestore.
- **Limpieza de usuarios anónimos inactivos:** hoy se acumulan sin límite. Se puede activar en Identity Platform o con una tarea programada.
- **Privacidad con menores:** revisar con el colegio la política de privacidad y el consentimiento de madres, padres o tutores para estudiantes menores de edad. En Perú aplica la Ley 29733 de protección de datos personales.
- **Pruebas automáticas en el repo:** las verificaciones con Playwright (fondo, texto, consentimiento, PWA) se corrieron fuera del repositorio. Conviene pasarlas a `tests/` y a CI.
- **Publicación en Vercel:** `vercel.json` ya está listo (ver «Despliegue»). Falta crear el proyecto en Vercel, cargar las variables `VITE_FIREBASE_*` y añadir el dominio final a la restricción de la clave web.

## Despliegue (Vercel)
- `vercel.json` compila con `npm run build` y publica `dist/`.
- **Rutas:** todas las rutas sin extensión (`/`, `/modulo/:id`, etc.) se reescriben a `/index.html`. Así funcionan al recargar o al abrir un enlace directo.
- **Archivos:** los que existen (`sw.js`, el manifiesto, los íconos, `guia-visual.html`) se sirven tal cual. Un asset que falta responde 404 en lugar del HTML, para que una versión vieja nunca ejecute HTML como JavaScript.
- **Caché:** `/sw.js` se revalida siempre, para que las actualizaciones de la PWA lleguen. `/assets/*` es inmutable, porque cada archivo lleva su hash.
- **Service worker:** sirve `index.html` para las navegaciones de la app (también sin conexión) y deja pasar las guías.
- **Probado** con un emulador de las reglas de Vercel: enlace directo y recarga en `/modulo/:id`, con y sin service worker, sin conexión, rutas desconocidas y guía.
- **Variables de entorno:** en Vercel hay que cargar las mismas `VITE_FIREBASE_*` de `.env.local`, en Settings → Environment Variables.

## Rendimiento

App en un móvil emulado de 360×740, sin GPU, 10 s por caso. CPU es el uso del hilo principal.

**Fondo dibujado a 30 fps** (antes, 60 en modo completo):

| Gama | Modo | Uso | Antes: UI y CPU | Ahora: UI y CPU |
|---|---|---|---|---|
| Media (CPU ×4) | completo | en reposo | 57 fps, 82 % | 60 fps, 41 % |
| Media (CPU ×4) | completo | con toques | 60 fps, 80 % | 60 fps, 50 % |
| Baja (CPU ×6) | completo | en reposo | 57 fps, 99 % | 59 fps, 68 % |
| Baja (CPU ×6) | completo | con toques | 49 fps, 99 % | 57 fps, 82 % |
| Media (CPU ×4) | reducido | con toques | 60 fps, 46 % | 60 fps, 50 % |
| Baja (CPU ×6) | reducido | con toques | 58 fps, 74 % | 60 fps, 73 % |

- El modo reducido ya dibujaba a 30 fps, así que no cambia; las diferencias que se ven son ruido de la medición.
- Con CPU ×20, el modo ligero entra solo y la interfaz vuelve a unos 57 fps.

## Cómo verlo
- `npm run dev -- --host` abre la app en `/` y la guía en `/guia-visual.html`.
- Herramientas de prueba en la dirección:
  - `?fps`: los fps de la interfaz y los del fondo.
  - `?motion=on` y `?motion=reduced`: fuerzan el modo de movimiento.
  - `?nivel=N`: fuerza un nivel de calidad del fondo.
  - `?tester=1`: marca tus visitas como de prueba.
- `npm run build` incluye la comprobación de tipos con `tsc`.
- Para publicar las reglas: `npx firebase-tools deploy --only firestore:rules`.
