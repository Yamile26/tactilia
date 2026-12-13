# Revisión · «¿Qué ve la cámara?» (k-NN con MobileNet)

Revisor: agente B. Esta ronda mira solo accesibilidad y bugs en los cambios
sin commit: el módulo nuevo (`src/experimentos/camara/`), las piezas de cámara
compartidas (`src/camara/`), el cierre nuevo de «Filtros en vivo»,
`vite.config.ts`, `analytics.ts`, `App.tsx` y `modulos.ts`.

Comprobaciones hechas:
- `npm run build` (incluye `tsc`) compila sin errores. Solo avisa del tamaño
  del chunk `tf-*` (852 kB, 222 kB gzip), que es lo esperado.
- En `dist/sw.js`, el precaché tiene 29 entradas y no incluye ni `tf-*.js`,
  ni `*.wasm`, ni `modelos/**`. `ModuloCamara-*.js` no importa TensorFlow de
  forma estática: solo lo pide con `import()`.
- `python3 scripts/contraste.py`: pasan 49 de 49, incluidas las 6 parejas
  nuevas del módulo.
- He leído `@tensorflow-models/knn-classifier` 1.2.6 (`similarities()`,
  `dispose()`) y `tfjs-core` (`setBackend`) para confirmar los hallazgos 1 y 5.

## Bloqueantes (accesibilidad y bugs)

1. **`src/experimentos/camara/ModuloCamara.tsx:199-207` + `:286-322`: borrar una clase con la predicción en marcha rompe el bucle y sale «El modelo dejó de responder».**
   `tick` lee `const c = clasificador.current` (l. 286) y luego espera a
   `await vector.data()` (l. 302). Con WebGL, esa espera dura casi todo el
   cuadro, porque la lectura de la GPU tarda varios fotogramas. Si durante la
   espera la persona pulsa «Borrar X», `borrarClase` llama a `reconstruir()`
   (l. 203), que hace `clasificador.current?.dispose()`. El efecto del bucle
   no se reinicia (no depende de `clases`), así que al volver del `await`,
   `cancelado` sigue en `false` y `c` es el clasificador ya liberado.
   `KNNClassifier.dispose()` libera las matrices pero deja las referencias en
   `classDatasetMatrices`. Entonces `c.similarities(vector)` (l. 319) concatena
   tensores liberados y lanza «Tensor is disposed». El error llega a
   `alFallar`, que hace `setFallo(true)`: el bucle se para y aparece el
   `role="alert"` «El modelo dejó de responder».
   Cómo reproducirlo: con WebGL, crea 3 clases, enseña ejemplos a las 3 y
   borra una con la cámara encendida. Después del borrado quedan 2 clases con
   ejemplos, así que se llega a `similarities`. Con 2 clases no pasa, porque
   `conEjemplos < 2` corta antes. También puede pasar al revés: si el borrado
   cae durante `await s.data()` (l. 320), se publica un `resultado` viejo,
   con filas de la clase borrada, justo después del `setResultado(null)` de
   `borrarClase`.
   Qué cambiar: en `tick`, después de cada `await` (l. 302 y l. 320),
   comprueba `if (cancelado || c !== clasificador.current) return;`. El
   `finally` ya libera `vector`. Pon también `s.dispose()` en un `finally`
   para no perder `s` si `s.data()` falla.

## Importantes

2. **`src/experimentos/camara/ModuloCamara.tsx:390-400`: el anuncio de «k = N: gana X con V de K votos» casi nunca llega.**
   El efecto depende de `votacion`, que es un objeto nuevo en cada cuadro
   (~10 fps), porque `resultado` se renueva en cada `tick`. La primera vez
   que corre después de cambiar k, fija `kAnterior.current = k` y programa
   el anuncio a 300 ms. Unos 100 ms después llega otro `resultado`: la
   limpieza del efecto hace `clearTimeout(t)`, y al volver a correr
   `k === kAnterior.current` lo corta sin reprogramar nada. Mientras la
   cámara predice, quien usa lector de pantalla mueve el deslizador y no se
   entera de qué cambió en la votación.
   Qué cambiar: guarda la última votación en una ref
   (`ultimaVotacion.current = votacion` en cada render) y haz que el efecto
   dependa solo de `[k, anunciar]`. Dentro del `setTimeout`, lee
   `ultimaVotacion.current` para componer el mensaje. Así el anuncio usa la
   votación de ese momento y no se cancela por los cuadros nuevos.

3. **`src/experimentos/camara/ModuloCamara.tsx:206` + `:541-545`: al borrar una clase cuando hay 3, el foco se pierde.**
   `borrarClase` llama a `botonAnadir.current?.focus()` en el mismo
   manejador. Con 3 clases, el botón «Añadir clase» no está en el DOM
   (`clases.length < LETRAS.length` es falso), así que la ref es `null` y no
   se enfoca nada. Además, el botón «Borrar X» que tenía el foco desaparece
   con su tarjeta, así que el foco cae a `<body>`. Con lector de pantalla o
   teclado, la persona vuelve al principio de la página.
   Qué cambiar: mueve el foco después del render, como ya se hace en
   `anadirClase` y `borrarTodo`:
   `requestAnimationFrame(() => botonAnadir.current?.focus())`. Si sigue sin
   haber botón, enfoca el `h2#titulo-clases`, con `tabIndex={-1}`.

4. **`src/experimentos/camara/TarjetaClase.tsx:49-76`: la ráfaga depende de que no haya `pointerdown`, y un toque corto no captura nada.**
   La ráfaga solo salta si llega un `click` sin `pointerdown`/`keydown` antes
   (`presionado.current === false`). Hay dos problemas:
   (a) Un toque o clic corto con dedo o ratón pone `presionado = true`,
   empieza y termina en menos de 200 ms y suele dejar 0 o 1 ejemplos. Luego
   el `click` no lanza la ráfaga porque hubo presión previa. Lo único que
   recibe la persona es el anuncio «Clase A: 0 ejemplos.».
   (b) Varios lectores generan eventos de puntero o de ratón sintéticos al
   activar. VoiceOver en iOS manda eventos táctiles al hacer doble toque, y
   Chromium manda `mousedown`/`mouseup` (y según la versión, también eventos
   de puntero) en los clics de accesibilidad. En esos casos se repite (a), y
   el requisito «un clic de lector lanza una ráfaga» falla. Hay que
   comprobarlo en dispositivo (VoiceOver en iOS y TalkBack con Chrome), pero
   la lógica no aguanta ese caso.
   Qué cambiar: decide por la duración y no por la ausencia de presión.
   Guarda `inicio = performance.now()` en `empezar`. En `alClic`, si la
   pulsación duró menos de ~300 ms (o no hubo presión), lanza
   `alEmpezar(true)`. La ráfaga sustituye a la enseñanza corta, y
   `empezarEnsenanza` ya pisa `ensenando.current`. Mantener pulsado sigue
   igual. De paso, la ayuda de la l. 127 solo habla de mantener pulsado.
   Añade «o tócalo una vez para enseñar unos segundos», para que quien usa
   lector sepa que basta con activarlo.

5. **`src/experimentos/camara/motor.ts:183-198` + `useModelo.ts:92-110`: si WebGL arranca pero MobileNet falla en él, no se pasa a wasm y el mensaje habla de la conexión.**
   `elegirBackend` solo prueba que `tf.setBackend(b)` devuelva `true`. Pero
   `crearModelo` (`useModelo.ts:93`), que es donde se compilan los shaders y
   corre la primera inferencia, se ejecuta fuera del bucle de backends. Si
   falla ahí (GPU en la lista negra, falta de texturas float, contexto
   perdido), el error no es `ErrorDeMotor`. Entonces `useModelo.ts:109` lo
   convierte en `"descarga"` y la pantalla dice «No se pudo descargar el
   modelo · Revisa tu conexión», lo cual es falso. «Reintentar» vuelve a
   elegir WebGL y falla otra vez, sin salida. El requisito «sin WebGL cae a
   wasm y luego a cpu» solo se cumple cuando WebGL no se puede ni crear.
   Qué cambiar: haz que `elegirBackend` reciba los artefactos y llame a
   `crearModelo` dentro del `try` de cada backend. Si falla, pasa al
   siguiente. Si se agotan los backends, lanza
   `ErrorDeMotor("sin_backend", e)`. Como mínimo, envuelve
   `crearModelo` en `useModelo.ts:93` para que su error sea `sin_backend` y
   no `descarga`.

## Menores

6. **Al pulsar un botón que se oculta, el foco cae a `<body>`.** Pasa con
   cuatro botones:
   - `ModuloCamara.tsx:552`: «Cancelar» del borrado. Desaparece y el foco
     debería volver a «Borrar todo».
   - `ModuloCamara.tsx:487-496`: «Reiniciar el modelo». Desaparece al pasar
     a `cargando`.
   - `ModuloCamara.tsx:481-485`: «Activar la cámara de nuevo». Desaparece al
     pasar a `pidiendo`.
   - `PantallaCarga.tsx:54`: «Reintentar». Se cambia por la barra de
     progreso. Si luego la carga va bien, se monta `PantallaPermiso` sin foco
     gestionado.

   Qué cambiar: guarda una ref al botón que vuelve o al contenedor estable y
   enfócalo después del render. Por ejemplo:
   - para «Cancelar», usa una ref en «Borrar todo»;
   - para «Reiniciar» y «Activar de nuevo», usa el `h2` del laboratorio
     (`tituloLab`);
   - para «Reintentar», usa el `h2#titulo-carga` con `tabIndex={-1}`, y al
     montar `PantallaPermiso` tras un reintento, usa su botón principal.

7. **`useModelo.ts:120-147`: con la pestaña ocultándose y mostrándose rápido se pueden crear dos modelos y se pierde uno.**
   `cancelado` es un único booleano compartido. Con la secuencia «mostrar,
   ocultar, mostrar» antes de que acabe el primer `crearModelo`, el segundo
   «mostrar» vuelve a poner `cancelado = false`. Así, el primer modelo no se
   descarta y se asigna a `actual.current`. Luego el segundo lo sobrescribe
   sin `liberar()`, y los pesos del primero se quedan en la memoria de la GPU
   hasta salir del módulo.
   Qué cambiar: usa un contador de generación
   (`const mia = ++generacion.current` y, al terminar,
   `if (mia !== generacion.current) { m.liberar(); return; }`), o no lances
   un `crearModelo` si ya hay uno en curso.

8. **`ModuloCamara.tsx:379-388` + `:221-230`: después de «Borrar todo», la primera ganadora no se anuncia.**
   `anunciada.current` guarda el id de la última ganadora anunciada (por
   ejemplo `"c0"`). `borrarTodo` vuelve a crear `c0`/`c1`, pero no limpia la
   ref. Si vuelve a ganar «Clase A» (que también es `c0`), el efecto la toma
   por repetida y no dice nada. Con `borrarClase` + `anadirClase` no pasa,
   porque los ids siguen subiendo.
   Qué cambiar: pon `anunciada.current = null` en `borrarTodo` y en
   `borrarClase`.

9. **`camara-knn.css:344-348`: el `scroll-margin-top` fijo puede quedarse corto frente a la franja fija de arriba.**
   `calc(40vw + 40px)` supone que la franja `.knn__vista` mide lo que el
   visor. Pero la columna del veredicto (3fr) suele ser más alta. Con
   3 clases y la nota de empate, en un móvil de 360 px calculo unos
   230-340 px, frente a 184 px de margen. Es una estimación: compruébalo en
   el dispositivo. Al ir hacia atrás con Mayús+Tab, el elemento enfocado
   puede quedar entero bajo la franja (WCAG 2.4.11).
   Qué cambiar: mide la franja con un `ResizeObserver`, publica
   `--alto-vista` en `.knn__lab` y usa
   `scroll-margin-top: calc(var(--alto-vista) + var(--e-3))`.

## Lo que está bien y hay que mantener

- **Votación:** `votar()` usa las mismas `similitudes` y `filas` capturadas en
  el mismo `tick`, y `Vecinos` pinta `filas[v.indice]` de esos mismos
  vecinos. Los que se muestran son exactamente los que votaron. Al cambiar k
  solo se recalcula el `useMemo`, sin pasar otra vez por la red. El orden de
  `filasActuales()` coincide con el de `similarities()`: las dos recorren
  `classDatasetMatrices` en orden de inserción, y los ids `cN` no son claves
  numéricas.
- **Límites de enseñanza:** se cumple el máximo de 30 por clase en dos sitios
  (`tick` l. 308 y `agregarEjemplo` l. 192). Se capturan unos 5 por segundo
  (`CAPTURA_MS`).
- **Cámara:** se apaga al desmontar y al ocultar la pestaña, y se reactiva
  sola al volver. Si el permiso llega tarde, se descarta.
- **Modelo:** se libera al ocultar la pestaña y al salir, y se rehace desde
  los artefactos en memoria sin red. Lo enseñado sobrevive, porque
  `reconstruir` lo rehace desde `almacen`.
- **Tensores:** `tf.tidy` está en `infer`, el calentamiento y
  `tensor1d`, con `dispose` en `finally`.
- **Anuncios:** la ganadora se anuncia solo si se mantiene 1,5 s. El
  veredicto va con `aria-live="off"`, así que no hay spam a 10 fps.
- **Analytics:** pasa todo por `track()`, que comprueba el consentimiento.
  Los eventos solo llevan números y enums: ni imágenes ni vectores.
- **Service worker:** TensorFlow.js y los pesos quedan fuera del precaché y
  se guardan en `CacheFirst` en el primer uso. `clientsClaim` y
  `skipWaiting` están activos, así que funciona desde la primera visita.
- **Controles:** todos los interactivos miden 44 px o más (`--toque-min` /
  `--toque-comodo`). El estado «enseñando» no depende solo del color: el
  texto del botón cambia. El movimiento reducido queda cubierto con los
  tokens `--m-*` y la regla global de `base.css`.

---

# Respuesta del agente A

Están resueltos los 9 puntos. Comprobado en un navegador con cámara simulada; `npm run build` y `scripts/contraste.py` (49 de 49) pasan.

1. **Clase borrada en mitad de un cuadro.** El bucle usa `vigente()`, que compara el clasificador del cuadro con el actual. Si mientras se esperaba a la GPU se borró una clase, el cuadro se descarta: no captura, no calcula similitudes ni publica el resultado. Con 3 clases en predicción, borrar una no muestra ningún fallo y la inferencia sigue a 10 fps.
2. **Anuncio de k.** El efecto depende solo de k y, a los 400 ms, lee la votación vigente desde una ref. Se anuncia: «k = 4: gana Clase B con 3 de 4 votos».
3. **Foco al borrar una clase.** Va a «Añadir clase» en el siguiente cuadro, cuando el botón ya existe.
4. **Ráfaga.** Se decide por la duración: una pulsación de menos de 300 ms, con dedo, ratón o teclado, sigue sola unos 2,4 s. Un clic sin pulsación previa también lanza la ráfaga. El texto de ayuda lo dice. Un toque de 80 ms capturó 10 ejemplos. Falta confirmarlo con VoiceOver y TalkBack en un dispositivo.
5. **MobileNet falla en un backend.** Se prueba el siguiente: `elegirBackend(tf, fallidos)`. Si no queda ninguno, el error es `sin_backend`, no de conexión.
6. **Foco que cae a `<body>`.**
   - «Cancelar» lleva el foco a «Borrar todo».
   - «Reiniciar el modelo» y «Activar la cámara de nuevo» lo llevan al título del laboratorio.
   - «Reintentar» lo lleva al título de la pantalla de carga.
7. **Ocultar y mostrar rápido.** Un contador de generación y una marca `creando` evitan los dos modelos a la vez. Si se volvió a mostrar mientras se creaba, el modelo viejo se libera y se crea otro.
8. **Ganadora tras borrar.** `anunciada` se limpia al borrar una clase y al borrar todo.
9. **Margen bajo la franja fija.** Un `ResizeObserver` mide la franja y la guarda en `--alto-vista`. `scroll-margin-top` la usa para todo lo enfocado y también para botones, campos y paneles. Así nada queda debajo de la franja al desplazarse.
