// La app en galego y como PWA: arranca en el idioma del navegador, tiene un
// solo manifiesto y funciona sin conexión. Hay que lanzarla contra el paquete
// compilado (npm run build && npx vite preview), que es donde hay service worker.
//
//   node scripts/e2e/pwa.mjs http://127.0.0.1:4173/ /ruta/para/capturas
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const [url, out] = process.argv.slice(2)
if (!url || !out) {
  console.error('Uso: node scripts/e2e/pwa.mjs <url del paquete compilado> <carpeta para las capturas>')
  process.exit(2)
}
const resultados = []
const comprobar = (nombre, real, esperado) => { const ok = JSON.stringify(real) === JSON.stringify(esperado); resultados.push(ok); console.log(`${ok ? 'OK   ' : 'FALLO'} ${nombre}: ${JSON.stringify(real)}${ok ? '' : ' (esperado ' + JSON.stringify(esperado) + ')'}`) }
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, locale: 'gl-ES', permissions: ['camera', 'microphone'] })
const page = await ctx.newPage()
const errores = []
page.on('pageerror', (e) => errores.push(e.message))
const pausa = (ms) => page.waitForTimeout(ms)
const texto = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim().replace(/\s+/g, ' ') ?? null, sel)
const capturar = async (n) => { for (let i = 0; i < n; i += 1) { const antes = await page.evaluate(() => document.querySelectorAll('.thumb').length); await page.click('#capture'); await page.waitForFunction((p) => document.querySelectorAll('.thumb').length > p, antes) } }

await page.goto(url, { waitUntil: 'networkidle' }); await pausa(800)
comprobar('1. con el navegador en galego, la app arranca en galego', [await page.evaluate(() => document.documentElement.lang), await texto('#welcomeTitle'), await texto('#welcomeStart')], ['gl', 'Imos facer unha animación', 'Comezar'])
await page.click('#welcomeStart'); await pausa(1800)
await capturar(7)
comprobar('2. botones y contador en galego', [await texto('#undo'), await texto('#finish'), await texto('#counter'), await texto('#toolsBtn')], ['Desfacer', 'Rematar', '7 fotos · 1,2 segundos', 'Máis ferramentas'])
await page.screenshot({ path: out + '/30-galego.png' })
await page.click('#toolsBtn'); await pausa(300); await page.screenshot({ path: out + '/31-galego-ferramentas.png' }); await page.keyboard.press('Escape')

// Service worker y manifiesto
await page.waitForFunction(() => navigator.serviceWorker?.controller || navigator.serviceWorker?.ready.then(() => true), null, { timeout: 15000 })
await page.evaluate(() => navigator.serviceWorker.ready); await pausa(2500)
const manifiesto = await page.evaluate(async () => { const link = document.querySelectorAll('link[rel="manifest"]'); const m = await (await fetch(link[0].href)).json(); return [link.length, m.short_name, m.orientation, m.lang, m.icons.length] })
comprobar('3. un solo manifiesto, con orientación libre', manifiesto, [1, 'Motion', 'any', 'es', 2])
await pausa(1600)

// Sin conexión
await ctx.setOffline(true)
await page.reload({ waitUntil: 'domcontentloaded' }); await pausa(2500)
comprobar('4. sin conexión la app abre, con sus fotos y su tipografía', [await page.evaluate(() => document.querySelectorAll('.thumb').length), await texto('#finish'), await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family).sort() })], [7, 'Rematar', ['Fraunces', 'Space Grotesk']])
await capturar(1)
await page.click('#finish'); await pausa(300); await page.click('#finishToys'); await page.waitForSelector('dialog.toy-workshop[open]', { timeout: 15000 }); await pausa(500)
comprobar('5. sin conexión se puede seguir trabajando y abrir el taller de juguetes', [await page.evaluate(() => document.querySelectorAll('.thumb').length), await texto('.toy-workshop__title')], [8, 'Xoguetes ópticos'])
await page.keyboard.press('Escape')
await page.click('#toolsBtn'); await pausa(300); await page.click('#openPictoModal'); await pausa(600)
comprobar('6. y el catálogo de pictogramas está disponible', await page.evaluate(() => document.querySelectorAll('#pictoGrid .picto').length > 5), true)
await ctx.setOffline(false)
comprobar('errores de página', errores, [])
console.log(resultados.every(Boolean) ? `\nTODO OK (${resultados.length} comprobaciones)` : `\nHAY FALLOS: ${resultados.filter((r) => !r).length} de ${resultados.length}`)
await browser.close()
process.exit(resultados.every(Boolean) ? 0 : 1)
