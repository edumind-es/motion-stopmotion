# Cómo colaborar

Motion es software libre pensado para el aula. Cualquier ayuda es
bienvenida, y la mayor parte no requiere programar. Todo el proyecto está en español; se
puede escribir también en galego.

## Sin programar

- **Contar cómo te ha ido en clase.** Qué curso, qué dispositivos, qué funcionó y qué no.
  Es lo que más ayuda.
- **Avisar de un fallo.** Abre un issue diciendo qué hiciste, qué esperabas y qué pasó, y
  con qué dispositivo y navegador. Una captura vale mucho. No adjuntes fotos ni vídeos en
  los que se vea o se oiga a alumnado.
- **Revisar los textos.** Los que ve el alumnado tienen que entenderse en 1.º de Primaria.
  El galego está pendiente de revisión por hablantes: `src/locales/gl.ts`.
- **Montar los juguetes ópticos** e indicar qué plantilla, qué papel y qué salió mal.
- **Traducir.** Copia `src/locales/es.ts`, tradúcelo y cuéntalo en un issue.

Los fallos de seguridad o privacidad no van en un issue público: ver
[SECURITY.md](SECURITY.md).

## Programando

```bash
npm install
npm run dev
```

Antes de enviar un cambio:

```bash
npx tsc --noEmit
npm test
npm run build
npm run test:e2e   # necesita Chromium y ffprobe: ver scripts/e2e/README.md
```

Dónde está cada cosa: sección «Cómo modificarlo» del [README](README.md).

### Lo que no se negocia

Un cambio que rompa alguna de estas reglas no se acepta, por bueno que sea lo demás:

1. **Nada sale del dispositivo.** Sin cuentas, sin nube, sin analítica, sin tipografías ni
   scripts de terceros. La única excepción es la búsqueda de pictogramas en ARASAAC, y
   solo cuando alguien la pide.
2. **Sin publicidad, sin funciones de pago, sin «versión Premium».**
3. **Los proyectos ya guardados se tienen que seguir abriendo.** Si cambias cómo se guarda
   algo, hace falta migración y una prueba que lo demuestre.
4. **Una sola pantalla sencilla.** Lo que se añada va a «Más herramientas», no a la
   pantalla principal.
5. **Accesible.** Botones de 48 px como mínimo, con icono y texto, manejables con teclado y
   con contraste suficiente. Las pruebas en navegador pasan axe-core.

### Convenciones

- Comentarios de código y mensajes de commit en español.
- Los textos de la interfaz, siempre en `src/locales/es.ts` y `src/locales/gl.ts`, con las
  mismas claves. Si no sabes galego, deja el texto en castellano y dilo en el PR.
- Cambios pequeños y de una sola cosa. Un arreglo va con la prueba que lo habría detectado.
- Antes de añadir una dependencia, pregunta en un issue: cada una es código ajeno que se
  ejecuta en la tableta de un niño.
- Material ajeno (imágenes, tipografías, pictogramas): solo con licencia libre, y anotado
  en [CREDITS.md](CREDITS.md).
- Cada archivo de código empieza con la cabecera de copyright y licencia que llevan los
  demás.

### Licencia de lo que aportes

Lo que envíes se publica con la misma licencia doble del proyecto, AGPL-3.0-or-later o
EUPL-1.2 a elección de quien lo reutilice (ver [LICENSE](LICENSE) y [AUTHORS](AUTHORS)).
Envía solo trabajo tuyo o que puedas licenciar así. Puedes compartir gratis el proyecto con el nombre y el
logotipo de EDUmind®; una versión modificada lleva los tuyos: ver [TRADEMARKS.md](TRADEMARKS.md).

### Si usas IA para programar

Este proyecto se hace con asistencia de IA y no se esconde (README, «Hecho con IA»).
Puedes usarla, con dos condiciones: dilo en el PR, y no envíes nada que no hayas probado
tú. Quien firma el cambio responde de él.

## Trato

Se aplica el [código de conducta](CODE_OF_CONDUCT.md).

Contacto: <contacto@edumind.es>
