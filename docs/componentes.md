# Componentes candidatos (21st.dev)

No hay nada instalado. Son referencias para elegir. Ninguna de las guías A, B o C usa código de estos componentes: los fondos están hechos a mano en Canvas 2D (hoy `src/fondo/motor.ts`), como piden las notas. Todos son componentes de React. Si eliges uno, sirve como referencia de estructura o comportamiento, no para copiarlo tal cual.

## 1. Fondo de red de nodos (dirección A y C)

| Opción | Autor | Link | Qué rescatar | Cuidado |
|---|---|---|---|---|
| InteractiveSynapseNetwork | @dhileepkumargm | https://21st.dev/@dhileepkumargm/components/interactive-synapse-network | El cursor «excita» las conexiones cercanas: es justo la reacción al dedo que queremos | Demasiados nodos y líneas largas para un móvil: hay que limitarlo a unos 30 |
| Constellation Field | @mengto | https://21st.dev/@mengto/components/constellation-field | Red de nodos cian con líneas finas; muy cercana a la del logo de referencia | Es para escritorio y no trae control de fps |
| Kinetic Grid | @satoriui | https://21st.dev/@satoriui/components/kinetic-grid | Rejilla que se deforma hacia el puntero y hace una onda al tocar. Encaja muy bien con el toque | Es una rejilla, no una red neuronal; habría que adaptar la idea |

## 2. Fondo de ondas de líneas finas (dirección B y C)

| Opción | Autor | Link | Qué rescatar | Cuidado |
|---|---|---|---|---|
| Wave Lines | @balick | https://21st.dev/@balick/components/wave-lines | Muchas líneas finas en abanico, igual que `ondas-carga.png` | Es de fondo claro; hay que invertirlo |
| Animated Background Lines | @minhxthanh | https://21st.dev/@minhxthanh/components/animated-background-lines | Líneas que fluyen lento, en Canvas | No vimos el código; revisar su consumo |
| Dynamic Wave Canvas Background | @minhxthanh | https://21st.dev/@minhxthanh/components/dynamic-wave-canvas-background | Ondas en Canvas 2D, sin librerías | Por la miniatura parece más denso de lo que queremos |

Descartada: Wavy Background (Aceternity). Usa bandas desenfocadas de colores en vez de líneas finas, y eso choca con «líneas de 1 a 1,5 px».

## 3. Tarjeta de módulo

| Opción | Autor | Link | Qué rescatar | Cuidado |
|---|---|---|---|---|
| Glowing Effect | @manuarora700 (Aceternity UI) | https://21st.dev/@manuarora700/components/glowing-effect | Borde que se ilumina siguiendo el dedo; marca la tarjeta sin hacerla pesada | Depende de motion/react; en táctil no hay hover, así que tendría que reaccionar al toque |
| Glass Shine Card | @dhileepkumargm | https://21st.dev/@dhileepkumargm/components/glass-shine-card | Cristal oscuro con un punto de luz en la esquina, como el «sol» del logo | El desenfoque de fondo (backdrop-filter) cuesta mucho en móviles de gama baja |
| Animated Border | @kevingirelli | https://21st.dev/@kevingirelli/components/animated-border | Un trazo de luz recorre el borde: sirve para «modelo trabajando» | Si se mueve sin parar distrae; úsalo solo como estado de carga |

## 4. Botón principal

| Opción | Autor | Link | Qué rescatar | Cuidado |
|---|---|---|---|---|
| Glow Button | @louisstudios | https://21st.dev/@louisstudios/components/glow-button | Pastilla oscura con un filo de luz en el borde inferior: elegante sobre azul noche | El filo es multicolor; habría que dejarlo solo en cian |
| Glow Button | @waleedkibhen | https://21st.dev/@waleedkibhen/components/glow-button | Relleno azul con halo suave; es lo más parecido a nuestro botón principal | Se acerca a lo genérico; necesita nuestro estado de pulsación |
| Cursor Edge Glow Button | @henriquegpb | https://21st.dev/@henriquegpb/components/microkit-cursor-edge-glow-button | El borde brilla donde está el puntero; en táctil, donde cae el dedo | Tiene muy poco uso; revisa su calidad antes de adoptarlo |

## Si eliges una dirección

Mi recomendación es no instalar ninguno. Lo que aportan (la reacción al dedo, el filo de luz, el borde que se ilumina) ya está resuelto en CSS y Canvas dentro de las guías, sin React y sin dependencias. Si alguno te gusta más que lo que ves en las guías, dime cuál y saco su código para adaptarlo.

## 5. Efecto de texto «decodificar» (adoptado)

| Opción | Autor | Link | Qué rescatamos | Cuidado |
|---|---|---|---|---|
| Text Decode (`ericts-text-decode`) | ericts-ui (@erictsai83) | https://21st.dev/@erictsai83/components/ericts-text-decode | Caracteres al azar que se asientan de izquierda a derecha. El texto real va aparte para el lector de pantalla y una copia invisible fija el tamaño | Es un componente de React; aquí no hay React |

- **Dónde está:**
  - `src/componentes/TextoDecodificado.tsx`, el componente de React que usa la app.
  - `src/lib/decodificar.ts`, el núcleo de la animación, compartido con la guía en HTML.
  - Se conservaron la estructura, el reloj único y el tope de 25 cambios por segundo.
  - Sin Tailwind ni `cn` (el stack no usa Tailwind) y sin lucide-react (solo aparecía en la demo).
  - React no escribe texto en la capa animada; la llena `useLayoutEffect` antes de pintar, así React nunca choca con las mutaciones.
- **Cambios propios:**
  - Un temporizador de respaldo garantiza el texto final aunque la pestaña se oculte a mitad del efecto.
  - Retraso opcional para escalonar.
  - Con movimiento reducido (`src/lib/movimiento.ts`, que también lee `?motion=`), el texto aparece directo.
- **Uso:**
  - Se marca con `data-decodificar`, solo en títulos cortos y nunca en párrafos.
  - Dura 900 ms con los caracteres `01<>/{}`.
  - Se aplica al logo «TáctilIA» y a los nombres de los módulos al cargar, escalonados 70 ms.
  - En el título de cada módulo (`data-decodificar="al-ver"`) se dispara la primera vez que aparece.
- **Verificado:**
  - El texto real está en `.solo-lector`; las capas animadas llevan `aria-hidden`.
  - El tamaño de las cajas no cambia en ningún cuadro.
  - El texto final queda idéntico al original.
