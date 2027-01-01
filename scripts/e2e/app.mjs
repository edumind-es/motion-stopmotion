// Prueba de extremo a extremo de la interfaz en Chromium real, con la cámara
// y el micrófono simulados del navegador. Ver scripts/e2e/README.md.
//
//   node scripts/e2e/app.mjs http://127.0.0.1:5173/ /ruta/para/descargas
//
const { chromium } = await import(process.env.PLAYWRIGHT_CORE ?? 'playwright-core')
const [url, out] = process.argv.slice(2)
if (!url || !out) {
  console.error('Uso: node scripts/e2e/app.mjs <url de la app> <carpeta para las descargas>')
  process.exit(2)
}
const origen = new URL(url).origin
const errores = []; const resultados = []; const fuera = new Set()
const comprobar = (nombre, real, esperado) => {
  const ok = JSON.stringify(real) === JSON.stringify(esperado)
  resultados.push(ok)
  console.log(`${ok ? 'OK   ' : 'FALLO'} ${nombre}: ${JSON.stringify(real)}${ok ? '' : ' (esperado ' + JSON.stringify(esperado) + ')'}`)
}
const browser = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
const ctx = await browser.newContext({ viewport: { width: 1180, height: 820 }, locale: 'es-ES', permissions: ['camera', 'microphone'], acceptDownloads: true })
const page = await ctx.newPage()
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('Archivo de proyecto inválido')) errores.push('consola: ' + m.text()) })
page.on('pageerror', (e) => errores.push('excepción: ' + e.message))
page.on('dialog', (d) => { errores.push('diálogo NATIVO: ' + d.message()); void d.dismiss() })
page.on('request', (r) => { const u = r.url(); if (!u.startsWith(origen) && !u.startsWith('data:') && !u.startsWith('blob:')) fuera.add(new URL(u).host) })

const pausa = (ms) => page.waitForTimeout(ms)
const fotos = () => page.evaluate(() => document.querySelectorAll('.thumb').length)
const orden = () => page.evaluate(() => [...document.querySelectorAll('.thumb')].map((t) => t.dataset.id))
const esperarFotos = (n) => page.waitForFunction((min) => document.querySelectorAll('.thumb').length >= min, n, { timeout: 20000 })
const capturar = async (n) => { for (let i = 0; i < n; i += 1) { const antes = await fotos(); await page.click('#capture'); await esperarFotos(antes + 1) } }
const texto = (sel) => page.evaluate((s) => document.querySelector(s)?.textContent.trim().replace(/\s+/g, ' ') ?? null, sel)
const pulsado = (id) => page.evaluate((i) => document.getElementById(i).getAttribute('aria-pressed'), id)
const modo = () => page.evaluate(() => document.getElementById('stage').dataset.mode)
const abrirHerramientas = async () => { if (!(await page.evaluate(() => document.getElementById('toolsDrawer').open))) { await page.click('#toolsBtn'); await pausa(250) } }
const cerrarHerramientas = async () => { if (await page.evaluate(() => document.getElementById('toolsDrawer').open)) { await page.click('#toolsDrawer [data-close]'); await pausa(200) } }
const herramienta = async (id) => { await abrirHerramientas(); await page.click('#' + id); await pausa(200) }
const aceptar = () => page.click('dialog.app-dialog[open] .app-dialog__btn--primary, dialog.app-dialog[open] .app-dialog__btn--danger')
const enBase = () => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open('motion_v1_db')
  r.onsuccess = () => { const db = r.result; const tx = db.transaction(['projects', 'frames', 'audioTracks'])
    const p = tx.objectStore('projects').getAll(), f = tx.objectStore('frames').count(), a = tx.objectStore('audioTracks').getAllKeys()
    tx.oncomplete = () => res({ proyectos: p.result.map((x) => [x.name, x.frameOrder.length]).sort(), fotos: f.result, narraciones: a.result.length }) }
}))
const bajar = async (selector, nombre) => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click(selector)]); await d.saveAs(`${out}/${nombre}`); return d.suggestedFilename() }

// ── A · Arranque ────────────────────────────────────────────────────────
await page.goto(url, { waitUntil: 'networkidle' }); await pausa(500)
comprobar('A1. la primera vez hay bienvenida y la cámara aún no se ha pedido', await page.evaluate(() => [document.getElementById('welcomeDialog').open, document.getElementById('camera').srcObject === null]), [true, true])
await page.click('#welcomeStart'); await pausa(1800)
comprobar('A2. al empezar arranca la cámara y no hay aviso de permiso', await page.evaluate(() => [document.getElementById('camera').videoWidth > 0, document.getElementById('permissionAlert').hidden, document.getElementById('stage').dataset.mode]), [true, true, 'live'])
comprobar('A3. sin fotos: contador vacío, pista en la tira y Deshacer apagado', [await texto('#counter'), await texto('.strip__empty'), await page.evaluate(() => document.getElementById('undo').disabled)], ['Aún no hay fotos', 'Tus fotos aparecerán aquí. Pulsa «Foto» para hacer la primera.', true])
comprobar('A4. ya no existe nada de los modos antiguos', await page.evaluate(() => ['welcomeModeAula', 'floatingModeToggle', 'uiModeToggle', 'teacherSaveBtn'].filter((id) => document.getElementById(id)).length), 0)

// ── B · Fotos y guardado ────────────────────────────────────────────────
await capturar(6)
comprobar('B1. seis fotos: contador con fotos y duración', await texto('#counter'), '6 fotos · 1 segundo')
await capturar(1)
comprobar('B2. los decimales van con coma', await texto('#counter'), '7 fotos · 1,2 segundos')
await pausa(1500); await page.reload({ waitUntil: 'networkidle' }); await pausa(1500)
comprobar('B3. al recargar siguen las fotos y no vuelve la bienvenida', [await fotos(), await page.evaluate(() => document.getElementById('welcomeDialog').open)], [7, false])

// ── C · Ver ─────────────────────────────────────────────────────────────
await page.click('#play'); await pausa(350)
comprobar('C1. «Ver» reproduce y el botón pasa a «Parar»', [await modo(), await texto('#playLabel'), await texto('#stageLabel'), await page.evaluate(() => document.querySelectorAll('.thumb.is-playing').length)], ['playback', 'Parar', 'Viendo la animación', 1])
await page.click('#play'); await pausa(300)
comprobar('C2. «Parar» vuelve a la cámara', [await modo(), await texto('#playLabel'), await texto('#stageLabel')], ['live', 'Ver', 'Cámara'])
await herramienta('loopToggle'); await cerrarHerramientas()
await page.click('#play'); await pausa(2200)
comprobar('C3. sin repetir, se para sola al acabar', [await modo(), await texto('#playLabel')], ['live', 'Ver'])
await herramienta('loopToggle'); await cerrarHerramientas()

// ── D · Foto en grande, borrar, deshacer y rehacer ──────────────────────
await page.click('.thumb:nth-child(3)'); await pausa(400)
comprobar('D1. tocar una foto la enseña en grande con sus acciones', [await modo(), await texto('#stageLabel'), await page.evaluate(() => [...document.querySelectorAll('.thumb-tools button')].map((b) => b.textContent.trim())), await page.evaluate(() => document.getElementById('backToCamera').hidden)], ['review', 'Foto 3 de 7', ['Antes', 'Después', 'Repetir', 'Borrar'], false])
await page.click('.thumb:nth-child(3)'); await pausa(300)
comprobar('D2. tocarla otra vez vuelve a la cámara', [await modo(), await page.evaluate(() => document.querySelectorAll('.thumb-tools').length)], ['live', 0])
const antesDeBorrar = await orden()
await page.click('.thumb:nth-child(3)'); await pausa(200)
await page.click('[data-tool="delete"]'); await pausa(300)
comprobar('D3. «Borrar» quita la foto sin preguntar y lo dice', [await fotos(), await texto('#status'), await modo()], [6, 'Foto borrada. Puedes recuperarla con «Deshacer».', 'live'])
await pausa(1600)
await page.click('#undo'); await pausa(300)
comprobar('D4. «Deshacer» la recupera en su sitio aunque ya se había guardado', await orden(), antesDeBorrar)
comprobar('D5. aparece «Rehacer»', await page.evaluate(() => document.getElementById('redo').hidden), false)
await page.click('#redo'); await pausa(300)
comprobar('D6. «Rehacer» vuelve a quitarla', await fotos(), 6)
await page.click('#undo'); await pausa(300)

// ── E · Repetir y mover ─────────────────────────────────────────────────
await page.click('.thumb:nth-child(2)'); await pausa(200)
await page.click('[data-tool="duplicate"]'); await pausa(500)
comprobar('E1. «Repetir» añade una copia justo detrás y la deja elegida', [await fotos(), await texto('#stageLabel')], [8, 'Foto 3 de 8'])
const antesDeMover = await orden()
await page.click('[data-tool="earlier"]'); await pausa(300)
comprobar('E2. «Antes» la adelanta un puesto', [(await orden())[1] === antesDeMover[2], await texto('#stageLabel')], [true, 'Foto 2 de 8'])
await page.click('[data-tool="later"]'); await pausa(300)
comprobar('E3. «Después» la devuelve', await orden(), antesDeMover)
await page.click('.thumb:nth-child(1)'); await pausa(200)
comprobar('E4. la primera no puede ir más «Antes»', await page.evaluate(() => document.querySelector('[data-tool="earlier"]').disabled), true)
await page.click('#backToCamera'); await pausa(200)

// ── F · Teclado ─────────────────────────────────────────────────────────
await page.evaluate(() => document.activeElement?.blur())
let n = await fotos()
await page.keyboard.press('Space'); await esperarFotos(n + 1)
comprobar('F1. Espacio hace una foto', await fotos(), n + 1)
await page.focus('#toolsBtn'); await page.keyboard.press('Space'); await pausa(500)
comprobar('F2. Espacio sobre un botón pulsa ese botón, no hace foto', [await fotos(), await page.evaluate(() => document.getElementById('toolsDrawer').open)], [n + 1, true])
await page.keyboard.press('c'); await page.keyboard.press('g'); await pausa(500)
comprobar('F3. con una ventana abierta los atajos no actúan', [await fotos(), await pulsado('gridToggle')], [n + 1, 'false'])
await page.keyboard.press('Escape'); await pausa(200)
comprobar('F4. Escape cierra la ventana y devuelve el foco al botón que la abrió', await page.evaluate(() => [document.getElementById('toolsDrawer').open, document.activeElement?.id]), [false, 'toolsBtn'])
await page.evaluate(() => document.activeElement?.blur())
await page.keyboard.press('Control+c'); await page.keyboard.press('Backspace'); await pausa(400)
comprobar('F5. Ctrl+C no hace foto y Retroceso no borra si no se mira ninguna', await fotos(), n + 1)
await page.keyboard.press('ArrowLeft'); await pausa(300)
comprobar('F6. ← enseña en grande la última foto', await texto('#stageLabel'), `Foto ${n + 1} de ${n + 1}`)
await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Backspace'); await pausa(400)
comprobar('F7. Retroceso borra la foto que se está mirando', [await fotos(), await modo()], [n, 'live'])
await page.keyboard.press('g'); await page.keyboard.press('o'); await page.keyboard.press('m'); await page.keyboard.press('Shift+ArrowUp'); await pausa(300)
comprobar('F8. G, O, M y Mayús+↑ cambian rejilla, papel cebolla, espejo y ritmo', [await pulsado('gridToggle'), await pulsado('onionToggle'), await pulsado('mirror'), await texto('#fpsValue'), await page.evaluate(() => document.getElementById('camera').style.transform)], ['true', 'false', 'true', '7 fotos por segundo', 'scaleX(-1)'])
await page.keyboard.press('g'); await page.keyboard.press('o'); await page.keyboard.press('m'); await page.keyboard.press('Shift+ArrowDown'); await pausa(200)
await page.keyboard.press('p'); await pausa(300)
comprobar('F9. P reproduce', await modo(), 'playback')
await page.keyboard.press('p'); await pausa(300)

// ── G · Más herramientas ────────────────────────────────────────────────
await abrirHerramientas()
comprobar('G1. el panel refleja los ajustes guardados', [await pulsado('onionToggle'), await pulsado('loopToggle'), await pulsado('gridToggle'), await texto('#fpsValue'), await texto('#zoomValue')], ['true', 'true', 'false', '6 fotos por segundo', '1×'])
await page.fill('#zoomSlider', '1.5'); await pausa(200)
comprobar('G2. el zoom se aplica a la cámara', [await texto('#zoomValue'), await page.evaluate(() => document.getElementById('camera').style.transform)], ['1,5×', 'scale(1.5)'])
await page.fill('#zoomSlider', '1')
await page.click('#rotate'); await pausa(200)
comprobar('G3. «Girar» se marca y lo explica', [await pulsado('rotate'), await texto('#status')], ['true', 'Las próximas fotos saldrán giradas.'])
await page.click('#rotate')
await page.click('#targetBtn'); await pausa(300)
await page.click('dialog.app-dialog[open] [aria-label="Una menos"]'); await page.click('dialog.app-dialog[open] [aria-label="Una menos"]'); await aceptar(); await pausa(300)
comprobar('G4. el objetivo de fotos aparece en el panel y en el contador', [await texto('#targetLabel'), (await texto('#counter')).startsWith(`${n} de 10 fotos`)], ['Objetivo: 10 fotos', true])
await page.click('#targetBtn'); await pausa(300); await page.click('dialog.app-dialog[open] .app-dialog__btn--ghost'); await pausa(300)
comprobar('G5. y se puede quitar', await texto('#targetLabel'), 'Sin objetivo')

await page.click('#addText'); await pausa(300)
await page.fill('dialog.app-dialog[open] .app-dialog__input', 'Hola'); await page.keyboard.press('Enter'); await pausa(300)
comprobar('G6. el texto queda preparado y se avisa', [await texto('#overlayStatus'), await page.evaluate(() => document.getElementById('clearOverlays').hidden)], ['1 cosa preparada para la próxima foto', false])
await page.click('#openPictoModal'); await pausa(500)
comprobar('G7. se abre el selector de pictogramas con el catálogo', await page.evaluate(() => [document.getElementById('pictoModal').open, document.querySelectorAll('#pictoGrid .picto').length > 5]), [true, true])
await page.check('#pictoOverlay'); await page.click('#pictoGrid .picto'); await pausa(400)
comprobar('G8. marcado «pegar sobre la próxima foto», se prepara y se cierra', [await page.evaluate(() => document.getElementById('pictoModal').open), await texto('#overlayStatus')], [false, '2 cosas preparadas para la próxima foto'])
await cerrarHerramientas()
comprobar('G9. en el escenario se ve que hay algo preparado', await texto('#pendingNotice'), '2 cosas preparadas para la próxima foto')
await capturar(1); n = await fotos()
comprobar('G10. la foto siguiente lo consume', await page.evaluate(() => document.getElementById('pendingNotice').hidden), true)
await herramienta('openPictoModal'); await pausa(300)
await page.uncheck('#pictoOverlay'); await page.click('#pictoGrid .picto'); await esperarFotos(n + 1)
comprobar('G11. sin marcar, tocar un pictograma crea una foto', [await fotos(), (await texto('#pictoStatus')).startsWith('Foto creada con el pictograma')], [n + 1, true])
await page.keyboard.press('Escape'); await pausa(200)

await herramienta('drawingToggle'); await pausa(200)
comprobar('G12. «Dibujar» cierra el panel y avisa en el escenario', await page.evaluate(() => [document.getElementById('toolsDrawer').open, document.getElementById('drawingNotice').hidden]), [false, false])
const caja = await page.locator('#overlay').boundingBox()
await page.mouse.move(caja.x + caja.width * 0.4, caja.y + caja.height * 0.5); await page.mouse.down(); await page.mouse.move(caja.x + caja.width * 0.6, caja.y + caja.height * 0.6, { steps: 6 }); await page.mouse.up(); await pausa(200)
await page.click('#drawingDone'); await pausa(200)
comprobar('G13. el dibujo queda preparado para la próxima foto', [await page.evaluate(() => document.getElementById('drawingNotice').hidden), await texto('#pendingNotice')], [true, '1 cosa preparada para la próxima foto'])
await herramienta('clearOverlays'); await cerrarHerramientas()

await herramienta('countdownToggle'); await cerrarHerramientas()
n = await fotos(); await page.click('#capture'); await pausa(500)
comprobar('G14. con cuenta atrás, primero cuenta', await page.evaluate(() => [!!document.querySelector('.capture-countdown'), document.getElementById('capture').disabled]), [true, true])
await esperarFotos(n + 1)
await herramienta('countdownToggle')

n = await fotos(); await page.click('#autoCapture3'); await cerrarHerramientas()
comprobar('G15. la foto sola se anuncia en el escenario', [await page.evaluate(() => document.getElementById('autoIndicator').hidden), /^Foto sola en \d s$/.test(await texto('#autoIndicatorText')), await pulsado('autoCapture3')], [false, true, 'true'])
await esperarFotos(n + 1)
await page.click('#autoStopStage'); await pausa(300); const trasParar = await fotos(); await pausa(3600)
comprobar('G16. hace fotos sola y para al pulsar «Parar»', [trasParar > n, await fotos() === trasParar, await page.evaluate(() => document.getElementById('autoIndicator').hidden)], [true, true, true])

await herramienta('guideToggle')
comprobar('G17. la guía de movimiento muestra sus ajustes', [await pulsado('guideToggle'), await page.evaluate(() => document.getElementById('guideControls').hidden)], ['true', false])
await page.click('#guideToggle')
await page.click('.template-btn[data-template="movement"]'); await pausa(200)
comprobar('G18. la plantilla «Movimiento» deja 8 fotos por segundo con rejilla', [await texto('#fpsValue'), await pulsado('gridToggle'), (await texto('#templateStatus')).startsWith('Movimiento:')], ['8 fotos por segundo', 'true', true])
await page.click('#gridToggle'); await page.fill('#fps', '6'); await pausa(200)

n = await fotos()
await page.click('#videoRecordBtn'); await pausa(300)
comprobar('G19. antes de grabar sale el aviso, en lenguaje llano', await page.evaluate(() => { const d = document.querySelector('dialog.app-dialog[open]'); return [d?.querySelector('.app-dialog__title')?.textContent, /biom|Base legal/.test(d?.textContent ?? '')] }), ['Antes de grabar voz o vídeo', false])
await aceptar(); await pausa(1800)
comprobar('G20. se está grabando el clip', await texto('#videoRecordLabel'), 'Parar el clip')
await page.click('#videoRecordBtn')
await page.waitForFunction((min) => document.querySelectorAll('.thumb').length > min, n, { timeout: 40000 }).catch(() => {})
comprobar('G21. el clip se convierte en fotos', [await fotos() > n, /fotos añadidas desde el vídeo/.test(await texto('#status'))], [true, true])
await page.click('#audioRecordBtn'); await pausa(1600)
comprobar('G22. se graba la narración', [(await texto('#audioStatus')).startsWith('Grabando…'), await texto('#audioRecordLabel')], [true, 'Parar la grabación'])
await page.click('#audioRecordBtn'); await pausa(1200)
comprobar('G23. la narración queda guardada', [(await texto('#audioStatus')).startsWith('Narración de'), await page.evaluate(() => document.getElementById('audioPlayBtn').hidden), await texto('#audioRecordLabel')], [true, false, 'Grabar otra vez'])
const zip = await bajar('#exportZip', 'fotos.zip')
comprobar('G24. descarga las fotos sueltas en un ZIP', /^motion-proyecto-\d{4}-\d{2}-\d{2}\.zip$/.test(zip), true)
const gif = await bajar('#exportGif', 'animacion.gif')
comprobar('G25. descarga la animación en GIF', /^motion-proyecto-\d{4}-\d{2}-\d{2}\.gif$/.test(gif), true)
await cerrarHerramientas()

// ── H · Proyectos ───────────────────────────────────────────────────────
const fotosPrimero = await fotos()
await page.click('#projectsBtn'); await pausa(400)
await page.click('[data-action="rename"]'); await pausa(300)
await page.fill('dialog.app-dialog[open] .app-dialog__input', 'El caracol'); await page.keyboard.press('Enter'); await pausa(500)
comprobar('H1. cambiar el nombre se ve en la lista y en la barra', [await texto('.project-card.is-current .project-card__name'), await texto('#projectName')], ['El caracol', 'El caracol'])
comprobar('H2. el proyecto abierto no ofrece «Borrar»', await page.evaluate(() => document.querySelectorAll('.project-card.is-current [data-action="delete"]').length), 0)
await page.click('#projectNew'); await pausa(300)
await page.fill('dialog.app-dialog[open] .app-dialog__input', 'Segundo'); await page.keyboard.press('Enter'); await pausa(800)
comprobar('H3. el proyecto nuevo se abre vacío y sin narración', [await fotos(), await texto('#projectName'), await page.evaluate(() => document.getElementById('projectsDialog').open), await texto('#audioStatus')], [0, 'Segundo', false, 'Sin narración'])
await capturar(2); await pausa(1500)
comprobar('H4. cada proyecto guarda lo suyo', await enBase(), { proyectos: [['El caracol', fotosPrimero], ['Segundo', 2]], fotos: fotosPrimero + 2, narraciones: 1 })

// ── I · Terminar ────────────────────────────────────────────────────────
await page.click('#finish'); await pausa(400)
comprobar('I1. «Terminar» resume la animación y ofrece tres salidas', [await texto('#finishSummary'), await page.evaluate(() => [...document.querySelectorAll('.output__title')].map((e) => e.textContent))], ['2 fotos · menos de 1 segundo. ¿Qué quieres hacer con ella?', ['Vídeo', 'Juguetes ópticos', 'Guardar en un archivo']])
const video = await bajar('#finishVideo', 'video.mp4')
await page.waitForFunction(() => /Vídeo descargado/.test(document.getElementById('finishStatus').textContent), null, { timeout: 30000 })
comprobar('I2. descarga el vídeo en MP4 con el nombre del proyecto', [/^motion-segundo-\d{4}-\d{2}-\d{2}\.mp4$/.test(video), await texto('#finishStatus'), await page.evaluate(() => document.getElementById('finishCancel').hidden)], [true, 'Vídeo descargado.', true])
const archivo = await bajar('#finishSave', 'segundo.json')
comprobar('I3. guarda el proyecto en un archivo', /^motion-segundo-\d{4}-\d{2}-\d{2}\.json$/.test(archivo), true)
await page.click('#finishToys'); await page.waitForSelector('dialog.toy-workshop[open]'); await pausa(700)
comprobar('I4. «Juguetes ópticos» abre el taller', await page.evaluate(() => [document.getElementById('finishDialog').open, document.querySelector('dialog.toy-workshop').open]), [false, true])
const pdf = await bajar('dialog.toy-workshop [data-action="download"]', 'zootropo.pdf')
comprobar('I5. y descarga la plantilla en PDF', pdf, 'zootropo-segundo.pdf')
await page.screenshot({ path: out + '/20-taller.png' })
comprobar('I6. el taller ofrece los cuatro juguetes', await page.evaluate(() => [...document.querySelectorAll('.toy-card__name')].map((e) => e.textContent)), ['Zoótropo', 'Fenaquistiscopio', 'Folioscopio', 'Taumatropo'])
await page.click('input[name="toy"][value="flipbook"]', { force: true }); await pausa(600)
comprobar('I7. el folioscopio pregunta por hojas y no enseña el interruptor de rendijas', await page.evaluate(() => [document.querySelector('[data-role="countsLegend"]').textContent, [...document.querySelectorAll('input[name="count"]')].map((i) => i.value), document.querySelector('[data-role="slitsSwitch"]').hidden, document.querySelector('[data-role="sizeGroup"]').hidden]), ['Número de hojas', ['20', '30', '40'], true, true])
comprobar('I8. y descarga su plantilla', await bajar('dialog.toy-workshop [data-action="download"]', 'folioscopio.pdf'), 'folioscopio-segundo.pdf')
await page.screenshot({ path: out + '/21-folioscopio.png' })
await page.click('input[name="toy"][value="thaumatrope"]', { force: true }); await pausa(600)
comprobar('I9. el taumatropo deja elegir las dos caras: por defecto la primera foto y la última', await page.evaluate(() => [document.querySelector('[data-role="facesGroup"]').hidden, document.querySelector('[data-role="countsGroup"]').hidden, document.querySelector('[data-role="face-a"]').textContent, document.querySelector('[data-role="face-b"]').textContent]), [false, true, 'Foto 1', 'Foto 2'])
await page.click('[data-face="b"] [data-step="-1"]'); await pausa(300)
await page.click('[data-face="b"] [data-step="-1"]'); await pausa(300)
comprobar('I10. los botones cambian la foto de una cara sin salirse de la animación', await page.evaluate(() => document.querySelector('[data-role="face-b"]').textContent), 'Foto 1')
await page.click('[data-face="b"] [data-step="1"]'); await pausa(300)
comprobar('I11. y descarga su plantilla', await bajar('dialog.toy-workshop [data-action="download"]', 'taumatropo.pdf'), 'taumatropo-segundo.pdf')
await page.screenshot({ path: out + '/22-taumatropo.png' })
await page.keyboard.press('Escape'); await pausa(300)

// ── J · Abrir un archivo ────────────────────────────────────────────────
await abrirHerramientas()
await page.setInputFiles('#importFile', `${out}/segundo.json`); await pausa(2500)
comprobar('J1. con fotos en el proyecto abierto, el archivo se abre como proyecto nuevo', [await fotos(), await texto('#projectName'), await page.evaluate(() => document.getElementById('toolsDrawer').open)], [2, 'Segundo', false])
await pausa(1500)
comprobar('J2. y el que estaba abierto no se toca', (await enBase()).proyectos, [['El caracol', fotosPrimero], ['Segundo', 2], ['Segundo', 2]])
await page.setInputFiles('#importFile', { name: 'roto.json', mimeType: 'application/json', buffer: Buffer.from('{"nada": 1}') }); await pausa(600)
comprobar('J3. un archivo que no vale lo dice con un aviso propio', await texto('dialog.app-dialog[open] .app-dialog__title'), 'No se pudo abrir el archivo')
await page.keyboard.press('Escape'); await pausa(200)

// ── K · Volver a un proyecto y borrar otro ──────────────────────────────
await page.click('#projectsBtn'); await pausa(400)
await page.click('.project-card[data-name="El caracol"] [data-action="open"]'); await pausa(1200)
comprobar('K1. al volver al primer proyecto están sus fotos y su narración', [await fotos(), await texto('#projectName'), (await texto('#audioStatus')).startsWith('Narración de')], [fotosPrimero, 'El caracol', true])
await page.click('#projectsBtn'); await pausa(400)
await page.click('.project-card:not(.is-current) [data-action="delete"]'); await pausa(300)
comprobar('K2. borrar un proyecto pregunta, con el foco en «Cancelar»', [await texto('dialog.app-dialog[open] .app-dialog__title'), await page.evaluate(() => document.activeElement?.textContent)], ['¿Borrar el proyecto «Segundo»?', 'Cancelar'])
await aceptar(); await pausa(600)
comprobar('K3. y queda uno menos', (await enBase()).proyectos.length, 2)
await page.keyboard.press('Escape'); await pausa(200)
await page.reload({ waitUntil: 'networkidle' }); await pausa(1500)
comprobar('K4. al recargar se abre el último proyecto usado', [await texto('#projectName'), await fotos()], ['El caracol', fotosPrimero])

// ── L · Accesibilidad básica ────────────────────────────────────────────
comprobar('L1. todos los botones tienen nombre', await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => !(b.textContent.trim() || b.getAttribute('aria-label'))).map((b) => b.id || b.className)), [])
comprobar('L2. todas las ventanas tienen título', await page.evaluate(() => [...document.querySelectorAll('dialog')].filter((d) => !document.getElementById(d.getAttribute('aria-labelledby') ?? '')).map((d) => d.id)), [])
comprobar('L3. los controles de la pantalla principal miden al menos 44 px', await page.evaluate(() => [...document.querySelectorAll('.top button, .actions button, .thumb')].filter((b) => !b.hidden).map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0 && (r.width < 44 || r.height < 44)).length), 0)
await abrirHerramientas()
comprobar('L4. y los del panel de herramientas también', await page.evaluate(() => [...document.querySelectorAll('#toolsDrawer button, #toolsDrawer select')].filter((b) => !b.hidden && b.offsetParent).map((b) => [b.id, Math.round(b.getBoundingClientRect().height)]).filter(([, h]) => h < 44)), [])
comprobar('L5. los campos tienen etiqueta', await page.evaluate(() => [...document.querySelectorAll('#toolsDrawer input:not([type=file]), #toolsDrawer select')].filter((i) => !i.labels?.length).map((i) => i.id)), [])
await cerrarHerramientas()
for (const [ancho, alto] of [[390, 780], [820, 1180], [667, 375]]) {
  await page.setViewportSize({ width: ancho, height: alto }); await pausa(300)
  comprobar(`L6. a ${ancho}×${alto} nada se sale de la pantalla y los cuatro botones se ven enteros`, await page.evaluate(() => {
    const dentro = (el) => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 }
    return [document.documentElement.scrollWidth <= innerWidth, ['capture', 'play', 'undo', 'finish', 'toolsBtn', 'projectsBtn'].filter((id) => !dentro(document.getElementById(id)))]
  }), [true, []])
}
await page.setViewportSize({ width: 1180, height: 820 }); await pausa(300)

// ── M · Vaciar y borrar datos ───────────────────────────────────────────
await herramienta('reset'); await pausa(200)
comprobar('M1. «Vaciar este proyecto» pregunta', await texto('dialog.app-dialog[open] .app-dialog__title'), '¿Borrar todas las fotos de este proyecto?')
await aceptar(); await pausa(1500)
comprobar('M2. vacía el abierto, con su narración, y no toca el otro', await enBase(), { proyectos: [['El caracol', 0], ['Segundo', 2]], fotos: 2, narraciones: 0 })
await capturar(1)
await herramienta('purge'); await pausa(200); await aceptar(); await pausa(900)
comprobar('M3. «Borrar todos los datos» no deja nada y cierra el panel', [await enBase(), await fotos(), await texto('#projectName'), await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('motion_') && k !== 'motion_last_project')), await page.evaluate(() => document.getElementById('toolsDrawer').open)], [{ proyectos: [], fotos: 0, narraciones: 0 }, 0, 'Sin título', [], false])

// ── N · Idioma y privacidad ─────────────────────────────────────────────
await abrirHerramientas()
await page.selectOption('#langSelect', 'gl'); await page.waitForLoadState('networkidle'); await pausa(1200)
comprobar('N1. al elegir galego se recuerda y la página lo declara', await page.evaluate(() => [document.documentElement.lang, localStorage.getItem('motion_lang'), document.getElementById('langSelect').value]), ['gl', 'gl', 'gl'])
comprobar('N2. ninguna petición salió a otro dominio', [...fuera], [])

// ── O · Guía docente ───────────────────────────────────────────────────
// Sin saltarse la CSP: si el botón dependiera de un script en línea, aquí no
// haría nada y la consola registraría la infracción (N3).
await page.goto(new URL('guia-docente.html', url).href, { waitUntil: 'networkidle' })
await page.evaluate(() => { window.print = () => { window.__impreso = true } })
await page.click('#imprimir')
comprobar('O1. el botón «Imprimir esta guía» abre la impresión', await page.evaluate(() => Boolean(window.__impreso)), true)

comprobar('N3. sin errores de consola ni diálogos del navegador', errores, [])

console.log(resultados.every(Boolean) ? `\nTODO OK (${resultados.length} comprobaciones)` : `\nHAY FALLOS: ${resultados.filter((r) => !r).length} de ${resultados.length}`)
await browser.close()
process.exit(resultados.every(Boolean) ? 0 : 1)
