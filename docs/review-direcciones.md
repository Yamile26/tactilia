# Revisión de las direcciones A, B y C (agente B, una ronda)

Alcance: solo accesibilidad, contraste y bugs. El agente B no editó archivos. La columna «Estado» dice qué se hizo con cada punto después.

| # | Gravedad | Hallazgo | Estado |
|---|---|---|---|
| 1 | Bloqueante | En A, el bloque `.estados` no lleva `.velo`: los pies de figura y los botones sin relleno quedan sobre el lienzo sin atenuar | Corregido: velo en `.estados` de A y en la navegación de módulos de las tres |
| 2 | Importante | El tope de fps bajaba la calidad sin motivo en pantallas de 75, 90 y 144 Hz | Corregido: el tope sigue un calendario de cuadros ideales con un 25 % de tolerancia, y las ventanas miden con el tiempo real. Simulado: 60 fps exactos a 60, 75, 90, 120 y 144 Hz, y 30 fps en los niveles a 30 |
| 3 | Importante | El script no comprobaba el núcleo ni el halo del punto de luz en A, y el relleno de los nodos pasaba de `--alfa-trazo` | Corregido: el script usa como cota el lienzo a alfa 1 detrás del velo, que cubre núcleo, halo y cualquier apilado. Relleno de los nodos limitado a `alfa.trazo` |
| 4 | Importante | Al deshabilitar el botón de cámara se perdía el foco | Corregido: el botón ya no se deshabilita; una guarda evita la doble pulsación |
| 5 | Importante | Si `video.play()` fallaba, la cámara quedaba encendida | Corregido: se paran las pistas y se quita el video |
| 6 | Importante | En C, el texto deshabilitado quedaba sobre el lienzo | Corregido: los deshabilitados de A y C tienen fondo opaco |
| 7 | Importante | El anillo de foco y los contornos de los controles no se comprobaban sobre el lienzo | Corregido: el anillo lleva detrás un halo del color de fondo. Los botones con borde también, así que su contorno se mide contra `--c-fondo` |
| 8 | Menor | El modelo del velo en el script no coincidía con la composición real | Corregido: se sustituyó por la cota (alfa 1 × (1 − velo)) |
| 9 | Menor | El acento no se comprobaba sobre el halo | Corregido: se comprueba a 3:1 (solo hay acento grande sobre el lienzo) |
| 10 | Menor | El carrusel de B recortaba 1 px del anillo de foco | Corregido: padding de 6 px |
| 11 | Menor | Cada toque en una tarjeta lanzaba dos pulsos | Corregido: `atraer()` no repite un pulso reciente |
| 12 | Menor | Anuncio engañoso en los enlaces y en «Cómo funciona» | Corregido: los enlaces no anuncian; el texto viene de `data-anuncio` |
| 13 | Menor | `puntero.apretado` podía quedarse en verdadero | Corregido: se suelta con `blur` y al ocultar la pestaña |
| 14 | Menor | Al bajar de nivel, el punto de luz saltaba a su sitio | Corregido: el redimensionado se fuerza con una bandera |
| 15 | Menor | El observador de la cámara dependía de un detalle de Chrome | Corregido: usa `intersectionRatio` |
| 16 | Menor | No se detectaba el fin de la pista de cámara | Corregido: `ended` restaura el estado y lo anuncia |
| 17 | Menor | «Vista de ejemplo» seguía visible con la cámara en vivo | Corregido |
| 18 | Menor | En iOS, `:active` no responde sin un listener de `touchstart`; `color-mix` antes de iOS 16.2 | Corregido: listener pasivo y un valor previo sin `color-mix` |
| 19 | Menor | VoiceOver no anuncia como listas las que tienen `list-style: none` | Corregido: `role="list"` |
| 20 | Menor | Las muestras «Presionado» dejaban pies de figura huérfanos para el lector | Corregido: `aria-hidden` en toda la figura de muestra |
| 21 | Menor | Los nodos nuevos repetían posiciones | Corregido: el generador se conserva |

Sin problemas según la revisión: objetivos táctiles de al menos 44 px, sin desbordamiento a 320 px ni en horizontal, sin errores de consola, contenido de los botones válido, lienzo con `aria-hidden` y `pointer-events: none`, región viva presente desde la carga, cuadro fijo con reduced-motion y como mucho 30 nodos en móvil.
