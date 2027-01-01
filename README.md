# Motion

Editor de **stop-motion** para el aula, en el navegador: se hacen fotos con la cámara, se ordenan, se ajusta el ritmo y la animación sale como vídeo o como **juguete óptico imprimible** (zoótropo, fenaquistiscopio, folioscopio y taumatropo). PWA, funciona sin conexión, en castellano y en galego.

> Grabar una animación fotograma a fotograma obliga a planificar, a repartir tareas y a repetir sin frustrarse. Ese es el objetivo pedagógico; el vídeo es la excusa.

La aplicación funciona **entera en el dispositivo**: no hay cuentas, ni nube, ni servidor. Este repositorio es una *release saneada* para revisión de código, reutilización educativa y auditoría. No incluye secretos de producción, copias de seguridad ni contenido de nadie.

## Arrancar en local

```bash
npm install
npm run dev
```

No hace falta nada más: ni servidor, ni base de datos, ni variables de entorno.

## Pruebas

```bash
npm test            # pruebas unitarias (Vitest): guardado, deshacer, geometría de los juguetes, PDF, idiomas
npm run build       # comprueba tipos y compila; deja la app y las dos guías en dist/
npm run test:e2e    # la app entera en un Chromium real: fotos, vídeo, juguetes, sin conexión y accesibilidad
```

`npm run test:e2e` necesita Chromium y `ffprobe`; cómo instalarlos y qué mira cada batería está en [scripts/e2e/README.md](scripts/e2e/README.md).

El CI de GitHub (`.github/workflows/ci.yml`) pasa tipos, pruebas unitarias, compilación y pruebas en navegador en cada PR. No despliega.

## Arquitectura en dos líneas

`src/` es la aplicación web (TypeScript + Vite, empaquetada como PWA); guarda los proyectos en el navegador (IndexedDB). No hay servidor de aplicación: lo que se publica es la carpeta estática `dist/`.

## Alcance del repositorio

- **Lo que es Motion**: `src/`, `public/`, las dos guías (`guia-alumnado.html`, `guia-docente.html`), las pruebas (`src/__tests__/`, `scripts/e2e/`) y la documentación.
- **Lo que se conserva solo como referencia**: `server/` es la API de proyectos en la nube de las versiones anteriores a la 4.0.0; la aplicación ya no se comunica con ella. Motion no se distribuye como app nativa.
- **Lo que no hay**: secretos de producción, copias de seguridad ni contenido de nadie.

## Qué datos se tratan y con qué se comunica

- **No sale nada del dispositivo.** Fotos, narración, proyectos y ajustes viven en el navegador (IndexedDB y localStorage). Para llevar un proyecto a otro dispositivo se descarga como archivo y se abre allí.
- **Sin analítica.** No hay Matomo, Google Analytics ni ningún contador. Las tipografías se sirven desde el propio sitio, no desde Google Fonts. Al abrir la app no se hace ninguna petición a otro dominio.
- **Solo a petición del usuario** la app se comunica con `api.arasaac.org` y `static.arasaac.org`, al buscar pictogramas online (envía el término buscado).
- **Borrado real**: «Borrar todos los datos» (en «Más herramientas») elimina todos los proyectos, fotos, narraciones y ajustes del dispositivo.

Ver [PRIVACIDAD.md](PRIVACIDAD.md).

## Guías

Las dos se publican junto a la app, se enlazan desde «Ayuda y créditos» y están pensadas para imprimirse en A4. Son un único archivo HTML cada una, sin compilación.

- [`guia-alumnado.html`](guia-alumnado.html) — para el alumnado de Primaria: siete pasos, qué hace cada botón y seis reglas de oro.
- [`guia-docente.html`](guia-docente.html) — para docentes: preparación, una propuesta de sesión, dónde está cada herramienta, cómo imprimir y montar los cuatro juguetes ópticos y por qué se ve movimiento.

De momento solo están en castellano.

## Cómo modificarlo

- **Pantalla**: la estructura HTML está en `src/app-shell.ts` y los estilos en `src/style.css` (modo EDUmind-Alumno: papel claro, Fraunces y Space Grotesk, colores de los Cinco Mundos). `src/main.ts` solo conecta las piezas.
- **Piezas**: cada función vive en su módulo — `capture.ts` (hacer fotos y foto automática), `playback.ts` (ver la animación), `filmstrip.ts` (tira de fotos), `narration.ts` (voz), `video-panel.ts` (vídeo a fotos), `picto-modal.ts` (pictogramas), `project-manager.ts` (mis proyectos), `shortcuts.ts` (teclado), `dialogs.ts` (preguntas y avisos), `icons.ts` (iconos), `state.ts` y `storage.ts` (proyecto y guardado).
- **Textos e idiomas**: todos los textos de la interfaz están en `src/locales/es.ts` (idioma de referencia) y `src/locales/gl.ts` (galego); `src/i18n.ts` elige idioma. Una clave mal escrita no compila.
- **Añadir un pictograma al catálogo local**: pon el PNG en `public/pictos/arasaac/` y añade la entrada en `public/pictos/catalogs/arasaac.json` (`id`, `label`, `emoji` de respaldo, `img`, `keywords`). Anota el id de ARASAAC en `arasaacIds` y en `CREDITS.md`. Otro catálogo (por ejemplo `senas.json`) se registra en `src/pictograms.ts`, función `loadPictoCatalogs`.
- **Juguetes ópticos (zoótropo, fenaquistiscopio, folioscopio y taumatropo)**: `src/optical/` — geometría en milímetros (`geometry.ts`), plantilla PDF (`pdf.ts`), simulador (`simulator.ts`) y diálogo (`workshop.ts`). El vídeo (MP4 con narración, o WebM si el navegador no puede) y el GIF, en `src/video-export.ts`; el ZIP y el archivo de proyecto, en `src/exporters.ts`.
- **Tipografía**: `public/fonts/edumind/`, con su licencia OFL. Fraunces y Space Grotesk son las de la app y la guía del alumnado (`@font-face` al principio de `src/style.css`); Archivo y JetBrains Mono, las de la guía docente. Si añades otra, incluye su licencia y anótala en `CREDITS.md`.
- **Compilar**: `npm run build`; el resultado está en `dist/` y es estático (cualquier servidor web sirve).
- **Uso sin conexión (PWA)**: la configuración y el único manifiesto están en `vite.config.ts`; el registro, en `src/pwa.ts`. Cuando hay una versión nueva la app avisa y espera a que se pulse «Actualizar»: no se recarga sola. Lo que la app no usa no debe ir a `includeAssets` ni dejar de estar en `globIgnores`, o se descargará en cada instalación.

## Hecho con IA

Este recurso se ha desarrollado con *vibe coding* con asistencia de IA (Claude Code y ChatGPT). La versión 4.0.0 es una reforma completa hecha así.

Lo que se comprueba de forma automática, en local y en el CI de GitHub en cada PR:

- los tipos, las pruebas unitarias y la compilación;
- la app entera en un navegador real (Chromium), con cámara y micrófono simulados, incluidos el vídeo, las plantillas de los juguetes ópticos, el uso sin conexión y la accesibilidad con axe-core (WCAG 2.2 AA);
- que al usarla no sale ninguna petición a otro dominio.

Lo que ninguna prueba automática sustituye y hace una persona antes de cada publicación:

- probarla en las tabletas del aula y en Safari y Firefox, que las pruebas automáticas no cubren;
- imprimir y montar los juguetes ópticos;
- revisar los textos que ve el alumnado, en castellano y en galego, y las dos guías;
- revisar las licencias del material ajeno ([CREDITS.md](CREDITS.md)) y las dependencias (`npm audit`).

Política de uso de IA de EDUmind: <https://edumind.es/es/legal/ia>.

## Colaborar

Se puede colaborar **sin programar**: contar cómo te ha ido en clase, reportar un fallo, revisar los textos o traducir. Todo el proyecto está en español. Empieza por [CONTRIBUTING.md](CONTRIBUTING.md) y el [código de conducta](CODE_OF_CONDUCT.md).

¿Un fallo de seguridad? No abras un issue público: ver [SECURITY.md](SECURITY.md).

## Más documentación

Cambios por versión: [CHANGELOG.md](CHANGELOG.md). Material ajeno: [CREDITS.md](CREDITS.md). Privacidad: [PRIVACIDAD.md](PRIVACIDAD.md).

## Licencia

Licencia doble **AGPL-3.0-or-later** *o* **EUPL-1.2**, a elección de quien la reutilice. Ver [LICENSE](LICENSE) y [NOTICE](NOTICE).

EDUmind® es marca registrada en España (OEPM). Puedes usar y compartir gratis la app sin modificar, con su nombre y su logotipo. Si publicas una versión modificada, ponle los tuyos: ver [TRADEMARKS.md](TRADEMARKS.md).

**EDUmind® · Luis Vilela Acuña**
