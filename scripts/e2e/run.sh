#!/usr/bin/env bash
# Pasa todas las pruebas en navegador contra el paquete compilado, que es lo
# que se publica: compila, lo sirve en local y lanza cada batería.
#
#   npm run test:e2e
#
# Necesita Chromium (npx playwright-core install chromium) y ffprobe (ffmpeg).
set -e
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

PUERTO="${E2E_PORT:-4179}"
URL="http://127.0.0.1:$PUERTO/"
SALIDA="$(mktemp -d)"

npx vite build >/dev/null
node node_modules/vite/bin/vite.js preview --port "$PUERTO" --strictPort --host 127.0.0.1 >"$SALIDA/servidor.log" 2>&1 &
SERVIDOR=$!
trap 'kill $SERVIDOR 2>/dev/null || true; rm -rf "$SALIDA"' EXIT

# Espera a que el servidor responda
for intento in $(seq 1 30); do
  curl -fsS "$URL" >/dev/null 2>&1 && break
  sleep 0.5
done

fallos=0
lanzar() {
  local nombre="$1"; shift
  printf '\n── %s ──\n' "$nombre"
  if ! "$@" | grep -vE '^OK '; then fallos=$((fallos + 1)); fi
}
# pipefail: que el filtro de líneas no esconda un fallo de la prueba
set -o pipefail

lanzar "Aplicación"               node scripts/e2e/app.mjs "$URL" "$SALIDA" || fallos=$((fallos + 1))
lanzar "Vídeo y GIF"              node scripts/e2e/video.mjs "$URL" "$SALIDA" || fallos=$((fallos + 1))
lanzar "PWA y galego"             node scripts/e2e/pwa.mjs "$URL" "$SALIDA" || fallos=$((fallos + 1))
lanzar "Accesibilidad (español)"  node scripts/e2e/a11y.mjs "$URL" es || fallos=$((fallos + 1))
lanzar "Accesibilidad (galego)"   node scripts/e2e/a11y.mjs "$URL" gl || fallos=$((fallos + 1))

if [ "$fallos" -gt 0 ]; then
  printf '\nHAN FALLADO %s baterías.\n' "$fallos"
  exit 1
fi
printf '\nTodas las pruebas en navegador han pasado.\n'
