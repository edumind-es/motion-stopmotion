// Auditoría de accesibilidad con axe-core (WCAG 2.2 AA y buenas prácticas)
// sobre cada pantalla y ventana de la app, y en móvil.
//
//   node scripts/e2e/a11y.mjs http://127.0.0.1:5173/ [es|gl]
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const [url, lang = 'es'] = process.argv.slice(2)
const axePath = process.env.AXE_CORE ?? new URL('../../node_modules/axe-core/axe.min.js', import.meta.url).pathname
if (!url) {
  console.error('Uso: node scripts/e2e/a11y.mjs <url de la app> [es|gl]')
  process.exit(2)
}
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, locale: lang === 'gl' ? 'gl-ES' : 'es-ES', permissions: ['camera', 'microphone'], bypassCSP: true })
// bypassCSP: axe-core se inyecta como script en línea, que la CSP de producción
// (y la de la vista previa, que la copia) bloquea. Solo afecta a esta auditoría.
const page = await ctx.newPage()
const pausa = (ms) => page.waitForTimeout(ms)
let total = 0
async function auditar(nombre) {
  await page.addScriptTag({ path: axePath })
  const r = await page.evaluate(async () => {
    const res = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } })
    return res.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodos: v.nodes.length, ejemplo: v.nodes[0].target.join(' '), detalle: v.nodes[0].failureSummary?.split('\n').slice(1, 3).join(' | ') }))
  })
  total += r.length
  console.log(`${r.length ? 'FALLO' : 'OK   '} ${nombre}${r.length ? '' : ': sin infracciones'}`)
  for (const v of r) console.log(`        [${v.impact}] ${v.id} ×${v.nodos}: ${v.help}\n          ${v.ejemplo}\n          ${v.detalle}`)
}
const capturar = async (n) => { for (let i = 0; i < n; i += 1) { const antes = await page.evaluate(() => document.querySelectorAll('.thumb').length); await page.click('#capture'); await page.waitForFunction((p) => document.querySelectorAll('.thumb').length > p, antes) } }

await page.goto(url, { waitUntil: 'networkidle' }); await pausa(500)
await auditar('bienvenida')
await page.click('#welcomeStart'); await pausa(1800)
await auditar('pantalla vacía')
await capturar(5); await pausa(500)
await auditar('pantalla con fotos')
await page.click('.thumb:nth-child(2)'); await pausa(400)
await auditar('foto en grande con sus acciones')
await page.click('#backToCamera'); await page.click('#undo'); await pausa(300)
await auditar('con «Rehacer» a la vista')
await page.click('#toolsBtn'); await pausa(400)
await auditar('más herramientas')
await page.click('#guideToggle'); await page.click('#autoCapture10'); await pausa(300)
await auditar('más herramientas, con guía y foto sola activas')
await page.click('#autoCaptureStop'); await page.click('#guideToggle')
await page.click('#openPictoModal'); await pausa(500)
await auditar('pictogramas')
await page.keyboard.press('Escape'); await pausa(200)
await page.click('#helpBtn'); await pausa(400)
await auditar('ayuda y créditos')
await page.keyboard.press('Escape'); await pausa(200)
await page.click('#reset'); await pausa(300)
await auditar('pregunta de confirmación')
await page.keyboard.press('Escape'); await pausa(200)
await page.click('#targetBtn'); await pausa(300)
await auditar('elegir objetivo de fotos')
await page.keyboard.press('Escape'); await pausa(200)
await page.click('#toolsDrawer [data-close]'); await pausa(200)
await page.click('#projectsBtn'); await pausa(400)
await auditar('mis proyectos')
await page.keyboard.press('Escape'); await pausa(200)
await page.click('#finish'); await pausa(400)
await auditar('terminar')
await page.click('#finishToys'); await page.waitForSelector('dialog.toy-workshop[open]'); await pausa(700)
await auditar('taller de juguetes ópticos')
await page.click('input[name="toy"][value="flipbook"]', { force: true }); await pausa(500)
await auditar('taller: folioscopio')
await page.click('input[name="toy"][value="thaumatrope"]', { force: true }); await pausa(500)
await auditar('taller: taumatropo')
await page.keyboard.press('Escape'); await pausa(200)
await page.setViewportSize({ width: 390, height: 780 }); await pausa(400)
await auditar('móvil en vertical')

// Las dos guías que se publican junto a la app (solo existen en castellano)
if (lang === 'es') {
  for (const guia of ['guia-alumnado', 'guia-docente']) {
    for (const [tamano, width, height] of [['ordenador', 1180, 820], ['móvil', 390, 780]]) {
      await page.setViewportSize({ width, height })
      await page.goto(new URL(`${guia}.html`, url).href, { waitUntil: 'networkidle' })
      await page.evaluate(() => document.fonts.ready)
      // Si la guía faltase, el servidor devolvería la app en su lugar
      if (await page.evaluate(() => Boolean(document.querySelector('#capture')))) { total += 1; console.log(`FALLO ${guia}: no está publicada`); continue }
      await auditar(`${guia}, ${tamano}`)
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (sobra > 0) { total += 1; console.log(`FALLO ${guia}, ${tamano}: se sale ${sobra} px por la derecha`) }
    }
  }
}
console.log(total ? `\nINFRACCIONES: ${total}` : '\nSIN INFRACCIONES en ninguna pantalla')
await browser.close()
process.exit(total ? 1 : 0)
