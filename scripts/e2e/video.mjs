// Comprueba el vídeo y el GIF que salen de la app, mirando los archivos por
// dentro con ffprobe, y que la narración suena al ver la animación.
// Ver scripts/e2e/README.md. Necesita ffprobe (viene con ffmpeg).
//
//   node scripts/e2e/video.mjs http://127.0.0.1:5173/ /ruta/para/descargas
import { execFileSync } from 'node:child_process'
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const [url, out] = process.argv.slice(2)
if (!url || !out) {
  console.error('Uso: node scripts/e2e/video.mjs <url de la app> <carpeta para las descargas>')
  process.exit(2)
}
const errores = []; const resultados = []
const comprobar = (nombre, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  resultados.push(ok)
  console.log(`${ok ? 'OK   ' : 'FALLO'} ${nombre}: ${JSON.stringify(real)}${ok ? '' : ' (esperado ' + JSON.stringify(esperado) + ')'}`)
}
const sonda = (archivo) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,codec_name,width,height,nb_read_frames,duration,sample_rate,channels:format=format_name,duration', '-of', 'json', archivo]).toString())
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, locale: 'es-ES', permissions: ['camera', 'microphone'], acceptDownloads: true })
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error') errores.push('consola: ' + m.text()) })
page.on('pageerror', (e) => errores.push('excepción: ' + e.message))
// Espía de la reproducción de audio: cuándo suena la narración y desde dónde
await page.addInitScript(() => {
  window.__audio = []
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function () { if (this instanceof HTMLAudioElement) window.__audio.push(['play', Math.round(this.currentTime * 10) / 10]); return play.call(this) }
  const pause = HTMLMediaElement.prototype.pause
  HTMLMediaElement.prototype.pause = function () { if (this instanceof HTMLAudioElement) window.__audio.push(['pause']); return pause.call(this) }
})
const pausa = (ms) => page.waitForTimeout(ms)
const fotos = () => page.evaluate(() => document.querySelectorAll('.thumb').length)
const capturar = async (n) => { for (let i = 0; i < n; i += 1) { const antes = await fotos(); await page.click('#capture'); await page.waitForFunction((p) => document.querySelectorAll('.thumb').length > p, antes) } }
const texto = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim().replace(/\s+/g, ' ') ?? null, sel)
const bajar = async (selector, nombre) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click(selector)]); await d.saveAs(`${out}/${nombre}`); return d.suggestedFilename() }

await page.goto(url, { waitUntil: 'networkidle' }); await page.click('#welcomeStart'); await pausa(1800)
await capturar(18)

// ── Vídeo sin narración ─────────────────────────────────────────────────
await page.click('#finish'); await pausa(300)
let nombre = await bajar('#finishVideo', 'sin-voz.mp4')
await page.waitForFunction(() => /descargado/.test(document.getElementById('finishStatus').textContent))
let info = sonda(`${out}/sin-voz.mp4`)
let video = info.streams.find((s) => s.codec_type === 'video')
comprobar('1. el vídeo sale en MP4 con el nombre del proyecto', [/^motion-proyecto-\d{4}-\d{2}-\d{2}\.mp4$/.test(nombre), await texto('#finishStatus')], [true, 'Vídeo descargado.'])
comprobar('2. es H.264 dentro de un MP4, sin pista de audio', [video.codec_name, /mp4/.test(info.format.format_name), info.streams.length], ['h264', true, 1])
comprobar('3. tiene una imagen por foto y dura lo que debe (18 fotos a 6 por segundo = 3 s)', [Number(video.nb_read_frames), Math.round(Number(info.format.duration) * 100) / 100], [18, 3])
comprobar('4. sus medidas son pares, como exige el formato', [video.width % 2, video.height % 2, video.width > 0], [0, 0, true])
await page.keyboard.press('Escape'); await pausa(200)

// ── Narración: se graba, suena al ver y va dentro del vídeo ─────────────
await page.click('#toolsBtn'); await pausa(200)
await page.click('#audioRecordBtn'); await pausa(300)
await page.click('dialog.app-dialog[open] .app-dialog__btn--primary'); await pausa(2600)
await page.click('#audioRecordBtn'); await pausa(1200)
await page.click('#toolsDrawer [data-close]'); await pausa(200)
await page.evaluate(() => { window.__audio = [] })
await page.click('#play'); await pausa(700)
comprobar('5. al pulsar «Ver» suena la narración desde el principio', await page.evaluate(() => window.__audio[0]), ['play', 0])
await page.click('#play'); await pausa(300)
comprobar('6. al parar, la narración se calla', await page.evaluate(() => window.__audio.at(-1)), ['pause'])
await page.click('.thumb:nth-child(7)'); await pausa(300)
await page.evaluate(() => { window.__audio = [] })
await page.click('#play'); await pausa(500)
comprobar('7. si se empieza en la foto 7, la narración empieza en su segundo', await page.evaluate(() => window.__audio[0]), ['play', 1])
await page.click('#play'); await pausa(300)

await page.click('#finish'); await pausa(300)
await bajar('#finishVideo', 'con-voz.mp4')
await page.waitForFunction(() => /descargado/.test(document.getElementById('finishStatus').textContent))
info = sonda(`${out}/con-voz.mp4`)
video = info.streams.find((s) => s.codec_type === 'video')
const audio = info.streams.find((s) => s.codec_type === 'audio')
comprobar('8. con narración, el vídeo lleva pista de audio y lo dice', [info.streams.length, ['aac', 'opus'].includes(audio?.codec_name), await texto('#finishStatus')], [2, true, 'Vídeo descargado, con la narración.'])
comprobar('9. la narración no alarga el vídeo: sigue durando 3 s', [Number(video.nb_read_frames), Math.round(Number(info.format.duration) * 10) / 10 <= 3.1, Number(audio.duration) > 2], [18, true, true])
console.log('     audio:', audio.codec_name, audio.sample_rate + ' Hz', audio.channels + ' canal(es)', Number(audio.duration).toFixed(2) + ' s')

// ── Cancelar ────────────────────────────────────────────────────────────
await page.keyboard.press('Escape'); await pausa(200)
await capturar(30)
await page.click('#finish'); await pausa(300)
await page.click('#finishVideo')
await page.waitForFunction(() => !document.getElementById('finishCancel').hidden, null, { timeout: 5000 }).catch(() => {})
const habiaCancelar = await page.evaluate(() => !document.getElementById('finishCancel').hidden)
if (habiaCancelar) await page.click('#finishCancel')
await pausa(700)
comprobar('10. mientras se prepara hay un botón para cancelar, y cancela', [habiaCancelar, await texto('#finishStatus'), await page.evaluate(() => [document.getElementById('finishCancel').hidden, document.getElementById('finishVideo').disabled])], [true, 'Vídeo cancelado.', [true, false]])
await page.keyboard.press('Escape'); await pausa(200)

// ── GIF ─────────────────────────────────────────────────────────────────
await page.click('#toolsBtn'); await pausa(200)
nombre = await bajar('#exportGif', 'animacion.gif')
info = sonda(`${out}/animacion.gif`)
video = info.streams[0]
comprobar('11. el GIF se descarga y contiene todas las fotos', [/\.gif$/.test(nombre), video.codec_name, Number(video.nb_read_frames), video.width <= 640], [true, 'gif', 48, true])

comprobar('errores de consola', errores, [])
console.log(resultados.every(Boolean) ? `\nTODO OK (${resultados.length} comprobaciones)` : `\nHAY FALLOS: ${resultados.filter((r) => !r).length} de ${resultados.length}`)
await browser.close()
process.exit(resultados.every(Boolean) ? 0 : 1)
