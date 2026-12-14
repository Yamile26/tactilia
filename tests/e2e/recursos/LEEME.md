# Recursos de las pruebas e2e

- `mano-indice.jpg`: mano con el índice arriba. Es `pointing_up.jpg` de las imágenes de prueba de
  MediaPipe (https://storage.googleapis.com/mediapipe-assets/pointing_up.jpg), licencia Apache 2.0.
  `tests/e2e/recta.mjs` la convierte en un video y4m que se desliza de lado a lado, para la cámara
  falsa de Chromium (`--use-file-for-fake-video-capture`).
