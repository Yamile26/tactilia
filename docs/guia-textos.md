# Textos de las misiones guiadas

Para revisar. Todos los textos que dice la guía, por módulo y paso. Ningún texto está marcado PENDIENTE. Lo que se simplificó, y por qué, está al final, en «Notas de precisión».

**Reglas:**
- Español muy sencillo (nivel de secundaria) y sin jerga.
- Primero la idea, con un ejemplo cotidiano. El nombre técnico va después y entre paréntesis.
- Frases de 12 palabras como mucho en las instrucciones, ideas y pistas.
- Capa de sentido (propósito, analogía, «qué acaba de pasar», predicción y «Lo que descubriste»): frases de 15 palabras como mucho. La excepción es la frase de vida real de k-NN, que escribiste tú y se usa tal cual.

`tests/unit/misiones.test.ts` comprueba que cada texto del código esté aquí, escrito igual, y que ninguna frase pase de su límite. Si cambias un texto aquí, cámbialo también en el archivo de la misión (se indica en cada módulo), o la prueba avisará.

**PENDIENTE** marca lo que necesita revisión técnica antes de publicarse.

## Cómo se ve cada paso

La barra va fija al pie de la pantalla y muestra:
1. El orbe de TáctilIA.
2. «Paso N de M» y las marcas de los pasos (✓ en los hechos).
3. **La idea:** una frase corta, en gris.
4. **La instrucción:** en negrita.
5. **La pista:** solo si pasan unos 8 segundos sin hacer nada. Hay dos como mucho por paso.

Si el paso no se puede hacer ahora (por ejemplo, sin cámara o mientras carga), la instrucción se cambia por un **texto de espera**, y ese paso no da pistas.

Algunos pasos tienen una **variante**: otra instrucción, demostración o pistas según con qué se juega. Por ejemplo, con la cámara se pide el pellizco y con el dedo, tocar. Sin cámara, el primer paso resalta la alternativa («Probar sin cámara» o «Jugar con el dedo»).

## Textos comunes (todos los módulos)

| Dónde | Texto |
|---|---|
| Nombre de la barra (lector de pantalla) | Guía paso a paso |
| Cabecera | Paso N de M |
| Marcas de los pasos (lector) | Paso N: hecho / ahora / pendiente |
| Etiqueta de la pista | Pista |
| Botón | Explorar por mi cuenta |
| Botón | Saltar guía |
| Botón (tras «Explorar por mi cuenta») | Seguir la guía |
| Botón (al terminar) | Cerrar |
| En las instrucciones reabiertas con «?» o «Ver instrucciones» | Ver la guía otra vez |
| Demostración (lector, con animación) | Ver otra vez cómo se hace: *gesto* |
| Demostración (lector, movimiento reducido) | Dibujo: *gesto* |

**Nombres de los gestos** (los usa la demostración para el lector de pantalla):

| Gesto | Texto |
|---|---|
| tocar | tocar el botón |
| mantener | mantener pulsado el botón |
| deslizar | deslizar el control |
| arrastrar | arrastrar con el dedo |
| pellizco | juntar pulgar e índice (pellizco) |
| palma | abrir la mano para soltar |
| lienzo | tocar un punto de la imagen |

**Capa de sentido** (los 4 módulos):

| Dónde | Texto |
|---|---|
| «Qué acaba de pasar» (unos 7 s tras completar un paso, en el lugar de la idea; en el paso de la pregunta, encima de ella; no se va mientras el puntero está sobre la barra) | ✓ *texto del paso* |
| Etiqueta de la pregunta | Predice |
| Etiqueta tras responder | Tu respuesta |
| Si eligió lo que pasa de verdad (solo cuando ya se ve el resultado) | ¡Bien pensado! |
| Botón tras ver el resultado | Seguir |
| Lector de pantalla, al aparecer la pregunta | Predice: *pregunta* |
| Título de la pantalla de cierre | Lo que descubriste |
| Subtítulo | Dónde se usa en la vida real |
| Subtítulo | La idea en una frase |
| Botón (lector: «Cerrar «Lo que descubriste»») | Cerrar |
| Aviso al completar el módulo (lector) | ¡Completaste el módulo! Abajo verás lo que descubriste y las mismas 3 preguntas del principio. |

**Cómo funciona la predicción:**
- Sale en un solo paso por módulo, antes de que se vea el resultado. No es un quiz: no da nota ni resta.
- La respuesta correcta no depende de lo que la persona haga ni de lo que tenga delante: es una regla del código, y una prueba (`tests/unit/misiones.test.ts`) la comprueba con las funciones del módulo.
- Al responder, la tarjeta dice qué elegiste y el resultado real, leído del módulo, en vivo.
- Después viene la frase que lo explica. «¡Bien pensado!» solo aparece si eligió lo que pasa de verdad. Si no, no se dice nada negativo.
- Si se hace el paso sin responder, la pregunta desaparece: ya se vio el resultado.

**Qué hace cada botón:**
- **«Saltar guía»** cierra la guía. Vuelve con «Ver la guía otra vez».
- **«Explorar por mi cuenta»** la esconde y deja el botón «Seguir la guía». Mientras tanto, los pasos se siguen marcando solos.

## ¿Qué ve la cámara? (k-NN)

Código: `src/experimentos/camara/mision.ts`.

### Para qué sirve y la analogía
- **Propósito** (arriba en la intro, y como idea del paso 1): Vas a enseñarle a tu cámara a reconocer cosas, como una app que reconoce caras.
- **Analogía** (intro, en «Qué vas a aprender»): Como el refrán: dime con quién andas y te diré quién eres (vecinos más cercanos, k-NN).

### Paso 1 · Encender la cámara
- **Control resaltado:** botón «Activar cámara».
- **Demostración:** tocar.
- **Se completa** cuando la cámara está encendida y se ve el laboratorio.
- **Idea:** el propósito (arriba).
- **Qué acaba de pasar:** Encendiste la cámara, así que ya puedo ver lo que me muestras.
- **Instrucción:** Toca «Activar cámara» para empezar.
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** Si el navegador pregunta, elige «Permitir».
- **Espera (mientras carga el modelo):** Estoy preparando todo. Espera unos segundos.
- **Espera (sin cámara o sin permiso):** Sin cámara no puedo aprender. Puedes saltar la guía.

### Paso 2 · Enseñar el grupo A
- **Control resaltado:** botón «Mantén pulsado para enseñar» de la clase A.
- **Demostración:** mantener pulsado.
- **Se completa** cuando la clase A tiene 5 ejemplos más que al empezar la guía (o está llena).
- **Idea:** Cada foto que guardas es un ejemplo para aprender (datos de entrenamiento).
- **Instrucción:** Muestra tu mano abierta y mantén pulsado el botón A.
- **Pista 1:** Deja el dedo apretado sobre el botón unos segundos.
- **Pista 2:** Mueve un poco la mano mientras aprietas. Así aprendo mejor.
- **Qué acaba de pasar:** Me diste fotos del grupo A: así aprendo, viendo ejemplos.
- **Espera (cámara encendiéndose):** Espera a que se encienda la cámara.
- **Espera (sin cámara):** Sin cámara no puedo aprender. Puedes saltar la guía.

### Paso 3 · Enseñar el grupo B
- **Control resaltado:** botón «Mantén pulsado para enseñar» de la clase B.
- **Demostración:** mantener pulsado.
- **Se completa** cuando la clase B tiene 5 ejemplos más que al empezar la guía (o está llena).
- **Idea:** Ahora otro grupo distinto, para poder comparar (otra clase).
- **Instrucción:** Haz un puño y mantén pulsado el botón B.
- **Pista 1:** El botón B está debajo del grupo A.
- **Pista 2:** Cada grupo necesita al menos 5 fotos.
- **Espera:** las mismas del paso 2.
- **Qué acaba de pasar:** Ya tengo dos grupos para comparar: por eso empecé a adivinar.
- **Predice antes de ver** (en lugar de la idea; la cámara aún no adivina, porque falta el grupo B):
  - **Pregunta:** Si me muestras algo nuevo, como una taza, ¿qué diré?
  - **Botones:** «No sé» · «Taza» · «A» o «B»
  - **Lo que pasa de verdad:** «A» o «B». La votación siempre elige uno de los grupos enseñados: no tiene «no sé». Lo comprueba una prueba con `votar()`.
  - **Tras responder, mientras no adivina:** Enseña el grupo B. Después muéstrame algo nuevo y mira qué digo.
  - **Resultado real (en vivo):** Ahora digo «*nombre del grupo*».
  - **Explicación:** Solo conozco tus grupos: siempre elijo el más parecido, aunque sea otra cosa.
  - La tarjeta sigue en el paso 4, hasta «Seguir» o hasta cambiar k.

### Paso 4 · Cambiar cuántos votan
- **Control resaltado:** el control «k: cuántos vecinos votan», con sus botones − y +.
- **Demostración:** deslizar.
- **Se completa** cuando se cambia k (con el deslizador, los botones o el teclado).
- **Idea:** Ya adivino: las fotos más parecidas votan (vecinos más cercanos, k-NN).
- **Instrucción:** Mueve el control k para cambiar cuántas fotos votan.
- **Pista 1:** Busca «Quién votó» y arrastra el círculo del control.
- **Pista 2:** También puedes tocar los botones − y + junto al control.
- **Qué acaba de pasar** (junto a la felicitación): Cambiaste k: votan más o menos fotos, y eso puede cambiar mi respuesta.

### Al terminar
¡Lo lograste! Ya enseñaste a una IA. Ahora explora libre.

### Lo que descubriste (antes del quiz final)
- Aprendió de los ejemplos que tú le diste.
- Para adivinar, compara lo que ve con esos ejemplos.
- Los k ejemplos más parecidos votan, y gana el grupo con más votos.
- **Dónde se usa en la vida real** (tu texto, tal cual): Algunos sistemas de recomendación buscan a las personas más parecidas a ti y te sugieren lo que a ellas les gustó.
- **La idea en una frase:** Una IA puede reconocer cosas comparándolas con ejemplos que ya conoce.

### Decisiones confirmadas
- «Fotos» simplifica «cuadros de la cámara» (cada ejemplo es una imagen del video).
- «Mano abierta» y «puño» son una sugerencia: se puede enseñar cualquier cosa. La intro usa el mismo ejemplo.

### Para revisar (capa de sentido)
- La idea del paso 1 era «Voy a aprender a reconocer cosas, como un niño mirando fotos.». Ahora es el propósito, que usa tu ejemplo de las caras.
- La analogía del refrán es mía. Encaja con lo que ya dice la intro: «te pareces a tus vecinos más cercanos».
- La predicción va en el paso 3 y no en el 4, porque es el último momento en que aún no se ve ninguna respuesta. Pregunta por algo que nunca vio porque eso es fijo: siempre elige A o B. Lo que pasa al cambiar k depende de lo que haya frente a la cámara.

## Filtros en vivo (convolución)

Código: `src/experimentos/filtros/mision.ts`.

### Para qué sirve y la analogía
- **Propósito** (arriba en la intro, y como idea del paso 1): Vas a crear filtros que desenfocan o dan nitidez, como en una app de fotos.
- **Analogía** (intro, en «Qué vas a aprender»): Como una ventanita de 3 × 3 que recorre la foto mezclando vecinos (convolución).

### Paso 1 · Elegir la imagen
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Probar sin cámara».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con la imagen de ejemplo.
- **Idea:** el propósito (arriba). Antes era «Cada puntito de una foto es un número para la computadora (píxel).»; esa idea pasa a «qué acaba de pasar».
- **Instrucción:** Toca «Activar cámara» para empezar.
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Probar sin cámara». Funciona igual.
- **Variante sin cámara (sin permiso o sin dispositivo; sin pistas):** Sin cámara, toca «Probar sin cámara». Funciona igual.
- **Qué acaba de pasar:** Ya hay imagen: para la computadora, cada puntito es un número del 0 al 255.

### Paso 2 · Probar un filtro listo
- **Control resaltado:** los botones de «Filtros listos».
- **Demostración:** tocar.
- **Se completa** al tocar cualquier filtro listo.
- **Idea:** Un filtro mezcla cada puntito con sus vecinos (convolución).
- **Instrucción:** Toca un filtro listo, por ejemplo «Bordes».
- **Pista 1:** Baja hasta «Filtros listos», debajo de la cuadrícula.
- **Pista 2:** Prueba «Desenfoque»: la imagen se suaviza.
- **Qué acaba de pasar:** Elegiste un filtro: sus 9 números son ahora la receta para toda la imagen.
- **Predice antes de ver** (en lugar de la idea):
  - **Pregunta:** Con el filtro «Bordes», ¿de qué color se verá una pared de un solo color?
  - **Botones:** Negra · Blanca · Igual que antes
  - **Lo que pasa de verdad:** negra. Los números de «Bordes» suman 0. Si los 9 vecinos son iguales, la cuenta da 0, sea cual sea el gris. La prueba lo comprueba con `convolucionar()` y 6 grises.
  - **Tras responder, mientras no se aplica «Bordes»:** Toca «Bordes» y mira las zonas lisas de la imagen.
  - **Resultado real** (cuando se aplicó «Bordes»): Con «Bordes», lo liso se ve negro o casi, y brillan los cambios.
  - **Explicación:** Los números de «Bordes» suman 0: donde todo es igual, la cuenta da 0, que es negro.
  - La tarjeta sigue en el paso 3, hasta «Seguir» o hasta cambiar un número.

### Paso 3 · Cambiar un número
- **Control resaltado:** la cuadrícula de 3×3 con sus botones − y +.
- **Demostración:** tocar.
- **Se completa** al cambiar cualquier número (con − y +, arrastrando o con el teclado).
- **Idea:** Los 9 números son la receta del filtro (kernel).
- **Instrucción:** Cambia un número de la cuadrícula con − o +.
- **Pista 1:** Toca un número para elegirlo. Después usa − o +.
- **Pista 2:** También puedes arrastrar el número hacia arriba o abajo.
- **Qué acaba de pasar:** Cambiaste un número: esa casilla ahora pesa distinto en la cuenta de cada puntito.

### Paso 4 · Congelar la imagen
- **Control resaltado:** botón «Congelar imagen».
- **Demostración:** tocar.
- **Se completa** cuando la imagen está quieta. Con la imagen de ejemplo ya lo está: el paso se marca solo.
- **Idea:** Como pausar un video, para mirar un solo puntito.
- **Instrucción:** Toca «Congelar imagen».
- **Pista 1:** El botón está debajo de las dos imágenes.
- **Qué acaba de pasar:** La imagen está quieta: así puedes revisar la cuenta de un solo puntito.

### Paso 5 · Ver la cuenta de un píxel
- **Control resaltado:** la imagen «Original».
- **Demostración:** tocar un punto de la imagen.
- **Se completa** al elegir un píxel (tocando o con las flechas).
- **Idea:** Cada puntito nuevo suma sus 9 vecinos, multiplicados por la receta.
- **Instrucción:** Toca un punto de la imagen para ver su cuenta.
- **Pista 1:** Toca la imagen de la izquierda, la «Original».
- **Pista 2:** Con el teclado, usa las flechas sobre la imagen.
- **Qué acaba de pasar** (junto a la felicitación): Viste la cuenta: 9 vecinos por 9 números, sumados, dan el puntito nuevo.

### Al terminar
¡Lo lograste! Ya sabes cómo ve una computadora. Ahora explora libre.

### Lo que descubriste (antes del quiz final)
- Para la computadora, una foto es una cuadrícula de números.
- Un filtro calcula cada puntito nuevo con sus 9 vecinos y una receta.
- Si cambias los 9 números de la receta, cambias el filtro.
- **Dónde se usa en la vida real:** Muchas IA que reconocen imágenes aprenden solas recetas como estas.
- **La idea en una frase:** Un filtro es una receta de números que mezcla cada puntito con sus vecinos.

### Para revisar
- «Un número» por píxel es exacto aquí porque el módulo trabaja en blanco y negro (en color serían tres).
- La idea del paso 5 sigue al texto del laboratorio («multiplica sus 9 vecinos por esos números y suma»). Los 9 incluyen al propio píxel.

## Recta con la mano (regresión lineal)

Código: `src/experimentos/recta/mision.ts`.

### Para qué sirve y la analogía
- **Propósito** (arriba en la intro, y como idea del paso 1): Buscarás la recta que mejor predice, como el precio de una casa según su tamaño.
- **Analogía** (intro, en «Qué vas a aprender»): Como un promedio, pero en forma de recta: la que menos falla con todos (mínimos cuadrados).

### Paso 1 · Elegir cómo jugar
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Jugar con el dedo».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con el dedo.
- **Idea:** el propósito (arriba). Antes era «Una IA aprende de ejemplos, como tú al practicar.».
- **Instrucción:** Toca «Activar cámara» o «Jugar con el dedo».
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.
- **Variante sin cámara (sin pistas):** Sin cámara, toca «Jugar con el dedo». Es lo mismo.
- **Qué acaba de pasar:** Ya puedes jugar: cada punto que pongas será un dato para aprender.

### Paso 2 · Poner 5 puntos
- **Control resaltado:** el gráfico.
- **Se completa** cuando hay 5 puntos o más (también con «Datos de ejemplo»).
- **Idea:** Cada punto es un dato, como horas de estudio y nota.
- **Con el dedo:**
  - **Demostración:** tocar un punto de la imagen.
  - **Instrucción:** Toca el gráfico para poner 5 puntos.
  - **Pista 1:** Toca en distintos lugares del gráfico.
  - **Pista 2:** ¿Sin ideas? Toca «Datos de ejemplo».
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Junta pulgar e índice en el aire para poner 5 puntos.
  - **Pista 1:** Junta los dedos frente a la cámara, como una pinza.
  - **Pista 2:** También puedes tocar el gráfico con el dedo.
- **Qué acaba de pasar:** Pusiste 5 puntos: ya hay datos para buscar una tendencia.

### Paso 3 · Pasar a mover la recta
- **Control resaltado:** el selector «Poner puntos / Mover recta».
- **Demostración:** tocar.
- **Se completa** al elegir «Mover recta» (o si ya se movió la recta con los controles).
- **Idea:** La recta es una regla para adivinar datos nuevos (modelo).
- **Instrucción:** Toca «Mover recta».
- **Pista 1:** Está junto a «Poner puntos».
- **Pista 2 (solo con la cámara):** Con la mano: cierra el puño un segundo.
- **Qué acaba de pasar:** Pasaste a mover la recta: ahora pruebas reglas distintas para predecir.

### Paso 4 · Acercar la recta a los puntos
- **Control resaltado:** el gráfico.
- **Se completa** al mover la recta (con la mano, el dedo, los controles «La recta en números» o el teclado).
- **Idea:** Las rayitas punteadas muestran cuánto falla con cada punto (residuo).
- **Con el dedo:**
  - **Demostración:** arrastrar.
  - **Instrucción:** Arrastra la recta para acercarla a los puntos.
  - **Pista 1:** Mira el error: si baja, vas bien.
  - **Pista 2:** Con un segundo dedo, o con el rombo, la inclinas.
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Pellizca cerca de la recta y mueve la mano.
  - **Pista 1:** Mira el error: si baja, vas bien.
  - **Pista 2:** Con la otra mano, la inclinas.
- **Qué acaba de pasar:** Moviste la recta: el error mide sus fallos.

### Paso 5 · Comparar con la mejor
- **Control resaltado:** botón «Ajuste óptimo».
- **Demostración:** tocar.
- **Se completa** cuando «Ajuste óptimo» lleva la recta a la mejor.
- **Idea:** La mejor recta es la que menos se equivoca (mínimos cuadrados).
- **Instrucción:** Toca «Ajuste óptimo» para ver la mejor recta.
- **Pista 1:** Está junto a «Poner puntos» y «Mover recta».
- **Pista 2:** Fíjate cuánto baja el error al tocarlo.
- **Qué acaba de pasar:** Tocaste «Ajuste óptimo»: la computadora calculó la recta de menor error. (Si respondiste la pregunta, en su lugar va el resultado.)
- **Predice antes de ver** (en lugar de la idea):
  - **Pregunta:** Tras el «Ajuste óptimo», ¿podrás mover la recta y bajar más el error?
  - **Botones:** Sí, un poco · No, nunca
  - **Lo que pasa de verdad:** no, nunca. `minimosCuadrados()` da la recta de menor error cuadrático medio, y con dos x distintas es la única. Sin dos x distintas, el botón no hace nada. La prueba mueve la recta óptima al azar en 40 conjuntos de puntos, y el error nunca baja.
  - **Tras responder, mientras no se ve:** Toca «Ajuste óptimo» y mira el error.
  - **Resultado real** (cuando la recta llega a la óptima): El error quedó en *mínimo*: el más bajo posible con estos puntos.
  - **Explicación:** Esa recta deja el error más bajo posible: cualquier otra recta falla más.
  - Es el último paso: la tarjeta se ve junto a la felicitación.

### Al terminar
¡Lo lograste! Ahora intenta llegar al mínimo por tu cuenta.

(Invita a la meta del módulo: dejar la recta, uno mismo, cerca del mínimo.)

### Lo que descubriste (antes del quiz final)
- Cada punto es un dato, y la recta es una regla para predecir.
- El error promedia las distancias de los puntos a la recta, al cuadrado.
- La recta con menos error se puede calcular: es el ajuste óptimo.
- **Dónde se usa en la vida real:** Se usa para predecir ventas, precios o temperaturas a partir de datos.
- **La idea en una frase:** Aprender de datos es buscar la regla que menos se equivoca con ellos.

### Para revisar
- «Horas de estudio y nota» es un ejemplo mío, no sale del módulo. Se puede cambiar por otro (por ejemplo, edad y estatura).
- «Modelo» no aparece en el módulo. Es el nombre técnico correcto de la recta que se usa para predecir.

## Bajar la montaña (descenso de gradiente)

Código: `src/experimentos/descenso/mision.ts`.

### Para qué sirve y la analogía
- **Propósito** (arriba en la intro, y como idea del paso 1): Verás la idea con que se entrenan muchas IA, como las que traducen textos.
- **Analogía** (intro, en «Qué vas a aprender»): Como bajar una montaña con niebla: tanteas el suelo y das un paso cuesta abajo (descenso de gradiente).

### Paso 1 · Elegir cómo jugar
- **Control resaltado:** botón «Activar cámara». Sin cámara: «Jugar con el dedo».
- **Demostración:** tocar.
- **Se completa** al entrar al laboratorio, con la cámara o con el dedo.
- **Idea:** el propósito (arriba). Antes era «Una IA aprende equivocándose cada vez menos, paso a paso.».
- **Instrucción:** Toca «Activar cámara» o «Jugar con el dedo».
- **Pista 1:** Busca el botón azul que dice «Activar cámara».
- **Pista 2:** ¿Sin cámara? Toca «Jugar con el dedo». Es lo mismo.
- **Variante sin cámara (sin pistas):** Sin cámara, toca «Jugar con el dedo». Es lo mismo.
- **Qué acaba de pasar:** Ya puedes jugar: el mapa muestra el error en cada lugar.

### Paso 2 · Mover la bolita
- **Control resaltado:** el mapa.
- **Se completa** al mover la bolita (al soltar el arrastre, o con las flechas).
- **Idea:** El mapa es el error: lo oscuro es poco error, lo claro mucho.
- **Con el dedo:**
  - **Demostración:** arrastrar.
  - **Instrucción:** Arrastra la bolita hacia la zona más oscura.
  - **Pista 1:** Toca el mapa: la bolita te sigue.
  - **Pista 2:** Mira el número del error: más bajo es mejor.
- **Con la cámara:**
  - **Demostración:** pellizco.
  - **Instrucción:** Pellizca y mueve la mano para llevar la bolita.
  - **Pista 1:** Junta los dedos frente a la cámara, como una pinza.
  - **Pista 2:** También puedes tocar el mapa con el dedo.
- **Qué acaba de pasar:** Moviste la bolita: el error depende del lugar donde está.

### Paso 3 · Soltarla
- **Control resaltado:** botón «Soltar».
- **Se completa** al soltar la bolita (botón, palma abierta o Enter sobre el mapa).
- **Idea:** Sola, cada paso apunta cuesta abajo, como el agua (descenso de gradiente). **Cambiada:** antes decía «siempre cuesta abajo», que no es exacto (ver «Notas de precisión»).
- **Con el dedo:**
  - **Demostración:** tocar.
  - **Instrucción:** Toca «Soltar» y mira cómo baja sola.
  - **Pista 1:** Busca el botón «Soltar», junto a «Reiniciar».
  - **Pista 2:** Con el teclado: Enter sobre el mapa.
- **Con la cámara:**
  - **Demostración:** abrir la mano (palma).
  - **Instrucción:** Abre la mano para soltar la bolita.
  - **Pista 1:** Abre bien los cinco dedos frente a la cámara.
  - **Pista 2:** También puedes tocar «Soltar».
- **Qué acaba de pasar:** La soltaste: sola, da cada paso hacia donde el mapa baja.
- **Predice antes de ver** (en lugar de la idea):
  - **Pregunta:** Si la bolita llega justo al fondo, ¿qué hará después?
  - **Botones:** Se queda quieta · Sigue bajando · Vuelve a subir
  - **Lo que pasa de verdad:** se queda quieta, con cualquier tasa y en los dos paisajes. Cada paso es la tasa por el gradiente, y el recorrido termina cuando el gradiente baja de 0,01. La prueba lo comprueba con `paso()` en cada mínimo (también los locales del nivel 2) y con las tasas mínima, inicial, 1 y máxima.
  - **Tras responder, mientras no llega:** Suéltala y mira qué hace al llegar abajo.
  - **Resultado real** (cuando el recorrido termina en un fondo; si se sale del mapa, no): Llegó a un fondo y se quedó quieta.
  - **Explicación:** Cada paso es la tasa por la pendiente: en el fondo, la pendiente es casi 0.
  - La tarjeta sigue en el paso 4, hasta «Seguir» o hasta cambiar la tasa.
- **Control resaltado:** el control «Tasa», con sus botones − y +.
- **Demostración:** deslizar.
- **Se completa** al cambiar la tasa (control, botones o dos manos; con las manos, cuando se quedan quietas).
- **Idea:** La tasa decide el largo de cada paso (tasa de aprendizaje). **Cambiada:** antes decía «es el largo» (ver «Notas de precisión»).
- **Instrucción:** Mueve el control «Tasa» a otro valor.
- **Pista 1:** Busca el panel «Tasa de aprendizaje».
- **Pista 2:** También sirven los botones − y +.
- **Qué acaba de pasar:** Cambiaste la tasa: desde ahora, los pasos serán más largos o más cortos.

### Paso 5 · Soltarla con la nueva tasa
- **Control resaltado:** botón «Soltar».
- **Demostración:** ninguna (ya se vio en el paso 3).
- **Se completa** al soltar la bolita con una tasa distinta de la vez anterior. «Seguir» tras una pausa no cuenta: no es una salida nueva.
- **Idea:** Pasos muy largos se pasan del fondo y rebotan.
- **Instrucción:** Suelta la bolita otra vez, con la nueva tasa.
- **Pista 1:** Toca «Reiniciar» y después «Soltar».
- **Pista 2:** Prueba una tasa muy alta: ¿se sale del mapa?
- **Qué acaba de pasar** (junto a la felicitación): Con otra tasa, cada paso tiene otro largo: compara cómo baja ahora.

### Al terminar
¡Lo lograste! Así aprende una IA: paso a paso, cuesta abajo.

### Lo que descubriste (antes del quiz final)
- El mapa es el error: cuanto más abajo, menos error.
- Sola, la bolita da cada paso hacia donde el error baja.
- La tasa decide el largo de los pasos: si es muy alta, se pasa del fondo.
- **Dónde se usa en la vida real:** Variantes de este método entrenan muchas IA, como las que reconocen voz.
- **La idea en una frase:** Aprender es bajar el error poco a poco, siguiendo la pendiente.

### Para revisar
- El paso 2 no lleva nombre técnico: el módulo lo llama «Mapa del error» y no usa otro término.

## Notas de precisión

Qué se simplificó en cada módulo, por qué, y por qué sigue siendo verdad. Ningún punto queda PENDIENTE: si dudas de alguno, márcalo y lo cambio.

### k-NN
- **«Fotos»** son los cuadros del video que se guardan como ejemplos. La red (MobileNet) convierte cada uno en una lista de números, y se comparan esas listas, no las imágenes píxel a píxel. «Compara lo que ve con esos ejemplos» es verdad con esa salvedad.
- **«Siempre elijo el más parecido»:** `votar()` siempre devuelve un grupo enseñado. Gana el de más votos entre los k más parecidos, y en un empate, el del vecino más cercano. No existe «no sé»: la prueba lo comprueba.
- **«Aprendió de los ejemplos que tú le diste»:** k-NN solo conoce tus ejemplos. La red que convierte las imágenes en números sí viene entrenada de antes; la guía no lo dice, para no mezclar dos ideas.
- **Vida real (tu texto):** el filtrado colaborativo por vecinos más cercanos es una técnica real de recomendación. El «algunos» evita decir que todos la usan.
- **Analogía del refrán:** es una imagen, no una definición. Juzga por los más parecidos, que es lo que hace k-NN.

### Filtros
- **«Un número del 0 al 255»:** el módulo pasa la imagen a gris (`aGrises`). En color serían tres números por puntito; aquí es uno.
- **«Mezclando vecinos»:** cada puntito nuevo es la suma de sus 9 vecinos (él incluido), cada uno multiplicado por su número. Con números negativos, «mezclar» es una forma suave de decirlo: también puede restar.
- **«Sumados, dan el puntito nuevo»:** después de sumar, el resultado se recorta a 0–255 para poder verlo. Lo negativo se ve negro y lo que pasa de 255, blanco. La cuenta del laboratorio lo muestra.
- **«Convolución»:** el código recorre la ventana sin darle la vuelta al kernel. En matemáticas estrictas eso se llama correlación cruzada; en visión por computadora y en las redes neuronales se le dice convolución igual. El módulo ya usaba ese nombre.
- **Predicción («negra»):** es exacta con una zona perfectamente lisa. Con la cámara nada es perfectamente liso (hay ruido), por eso el resultado dice «negro o casi».
- **Propósito:** dice que los filtros hacen lo mismo que los de una app de fotos (desenfocar, dar nitidez), no cómo los programa cada app.
- **Vida real:** las redes neuronales convolucionales aprenden sus propios kernels a partir de los datos. «Recetas como estas» se refiere a eso.

### Recta
- **«Error»:** es el error cuadrático medio. Se promedian los cuadrados de las distancias verticales de cada punto a la recta (los residuos), no la distancia más corta. La intro ya lo explicaba así.
- **«Como un promedio»:** el promedio es el número que deja el menor error al cuadrado con todos los datos. La recta de mínimos cuadrados hace lo mismo, pero con rectas. Además pasa por el punto promedio de los datos.
- **«La recta de menor error» / «No, nunca»:** con dos x distintas, la óptima es la única de error mínimo. Cualquier otra tiene más error. Si todas las x son iguales no hay óptima, y el botón no hace nada.
- **«Pruebas reglas distintas para predecir»:** cada recta es una regla, y = m·x + b. El nombre técnico es «modelo».
- **Vida real y propósito:** la regresión lineal se usa para estimar precios, ventas o temperaturas. Casi siempre usa más de un dato de entrada; aquí se ve con uno.

### Bajar la montaña
- **«Cada paso apunta cuesta abajo»** (antes «siempre cuesta abajo»): el paso va en la dirección en que el error baja más rápido. Con una tasa alta, el paso se pasa y puede caer más arriba. Por eso «apunta» es exacto y «siempre baja» no lo era.
- **«La tasa decide el largo de cada paso»** (antes «es el largo»): el paso mide la tasa por la pendiente. A igual pendiente, la tasa decide cuán largo es, pero no es el largo.
- **«En el fondo, la pendiente es casi 0»:** en el mínimo exacto es 0. El módulo termina el recorrido cuando el gradiente baja de 0,01, así que la bolita se queda quieta. En el nivel 2, «un fondo» puede ser un mínimo local; el resultado dice «un fondo», no «el fondo».
- **«Si es muy alta, se pasa del fondo»:** en el valle simple pasa con tasas mayores que 0,42, y desde 0,83 se sale del mapa (comentario de `paisajes.ts`).
- **«Más abajo, menos error»:** el mapa pinta el error con colores. La «altura» es la metáfora de la montaña: más oscuro es menos error.
- **Propósito y vida real:** las IA que traducen o reconocen voz se entrenan con variantes de este método (por ejemplo, Adam), no con la versión simple. Por eso dice «la idea» y «variantes».
