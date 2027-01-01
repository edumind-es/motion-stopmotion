# Registro de cambios

Formato libre, una entrada por versión publicada. Las versiones anteriores a la 3.0.1 no
tenían etiqueta; su historia está en los mensajes de commit.

## 4.0.0 — 2026-11-11

Reforma completa. Los proyectos guardados con versiones anteriores se siguen abriendo: la
base de datos del navegador no cambia.

### Lo que cambia para quien la usa
- **Una sola pantalla para todo el alumnado.** Desaparecen los modos Aula y Pro. Siempre a
  la vista: Foto, Ver, Deshacer, Terminar y la tira de fotos. Lo demás está en «Más
  herramientas», cerrado por defecto.
- **«Terminar»** reúne las tres salidas: vídeo, juguetes ópticos y guardar en un archivo.
- **100 % local.** Se retiran el inicio de sesión, la nube, la galería y todo lo que
  sonaba a «Premium». La app no tiene cuentas ni servidor. Para llevar un proyecto a otro
  dispositivo se guarda en un archivo, que ahora incluye la narración.
- **Aspecto nuevo**, claro, con botones grandes con icono y texto.
- **Galego** completo, además del castellano.

### Juguetes ópticos
- Zoótropo y fenaquistiscopio rehechos: plantilla en PDF vectorial a tamaño real, con
  rendijas, pestañas, regla de control de 5 cm e instrucciones de montaje. Antes no se
  podían construir.
- Nuevos: folioscopio y taumatropo.
- Simulador en pantalla de los cuatro, con velocidad regulable y, en los dos primeros, la
  opción de mirar con y sin rendijas.
- Las fotos se eligen repartidas por toda la animación, no las primeras.

### Vídeo
- El vídeo sale en MP4 (H.264) con la duración exacta y la narración dentro; en los
  navegadores que no pueden, en WebM. También GIF. Se puede cancelar.
- La narración suena al ver la animación en pantalla.

### No perder trabajo
- Corregido el guardado, que fallaba en silencio al guardar fotos nuevas.
- Deshacer y rehacer recuperan siempre las fotos, también después del autoguardado.
- «Vaciar», «Borrar todos los datos» y abrir un archivo actúan sobre el proyecto abierto.
- Si el dispositivo se queda sin espacio, la app avisa.
- Espacio y Enter solo hacen foto cuando el foco no está en otro botón.
- «Grabar clip» fallaba siempre con los vídeos grabados por el propio navegador: corregido.
- Preguntas y avisos propios, accesibles, en lugar de las ventanas del navegador.

### Accesibilidad y PWA
- Auditada con axe-core (WCAG 2.2 AA) en todas las pantallas y en móvil; contraste
  calculado; botones de al menos 48 px; se respeta «reducir movimiento».
- Un solo manifiesto, orientación libre. Cuando hay versión nueva la app avisa y espera:
  no se recarga sola.
- La instalación pesa mucho menos: se retiran 9 MB de logotipos que no se usaban.

### Documentación
- Guía del alumnado rehecha para la pantalla nueva y guía docente nueva, con los juguetes
  ópticos. Las dos se imprimen en A4 y se enlazan desde «Ayuda y créditos».
- `PRIVACIDAD.md` reescrita: no hay nube.
- `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` y `SECURITY.md`, que el README citaba y no
  existían.
- Licencia doble declarada en `package.json` y en la cabecera de cada archivo.

### Por dentro
- `main.ts` pasa de 2692 líneas a unas 900, repartido en módulos; el CSS, de 4860 a unas
  1400. Todos los textos pasan por un único sistema de idiomas.
- Pruebas unitarias del guardado, el historial, la geometría de los juguetes y los PDF, y
  pruebas en un navegador real que recorren la app entera. El CI pasa ambas.
- Se retiran `Dockerfile`, `docker-compose.yml`, la tipografía Inter y documentos internos
  obsoletos. Se quita la dependencia `oidc-client-ts`; se añaden `mp4-muxer` y `gifenc`.
- Dependencias actualizadas por avisos de seguridad (Capacitor 8.6, Vite 8.3 y varias
  indirectas). Ninguna de las afectadas viajaba dentro de la app.
- `server/` se conserva como referencia, sin uso.

## 3.0.1 — 2026-09-26

Corrección tras la evaluación VCER del 2026-09-25 (rúbrica de recursos educativos).

### Privacidad
- Retirada la analítica (Matomo) por completo: la app no lleva ningún contador.
- Inter se sirve en local (`public/fonts/inter`, OFL 1.1) en vez de desde Google Fonts.
  Al abrir la app no sale ninguna petición a otro dominio.
- Retirados los dos `.woff2` de Geist, que eran páginas HTML 404 guardadas como fuente.

### Contenido
- `guia-alumnado.html`: «cuanto más rápido muevas el objeto → más fluida» corregido a
  «cuanto menos muevas el objeto entre foto y foto → más fluida».
- Los pictogramas locales `feliz`, `camara`, `comer` y `jugar` eran páginas 404 guardadas
  como PNG, y `escuela.png` era el pictograma de «pregunta»: sustituidos por los
  pictogramas ARASAAC reales.
- La guía del alumnado se publica junto a la app y se enlaza desde «Guía rápida».

### Funcionamiento
- Retirado el panel «Expansiones premium», que anunciaba chroma key, MP4, render HD+ y
  edición colaborativa sin que existieran. La exportación a 1080p deja de estar bloqueada
  por nivel de cuenta. Nube y galería siguen igual.

### Accesibilidad
- Contraste de los botones «Proyectos» e «Iniciar sesión» de la barra.
- Etiquetas visibles para la cámara, la opacidad del onion skin, los FPS y el zoom.
- La tira de fotogramas recibe foco de teclado.

### Documentación y créditos
- `CREDITS.md` con ARASAAC, Inter y librerías; atribución visible en el pie.
- `PRIVACIDAD.md`, README, guía rápida y FAQ dicen exactamente qué se guarda dónde y con
  qué dominios se comunica la app y cuándo.
- README: secciones «Cómo modificarlo» y «Hecho con IA»; `.env.example` en la raíz.
- `COPYRIGHT` y `AUTHORS` coherentes con la doble licencia AGPL-3.0-or-later / EUPL-1.2.
- Fuera `public/vite.svg`.
