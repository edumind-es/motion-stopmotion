/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Taller de juguetes ópticos: elegir juguete, verlo girar y descargar la
// plantilla para imprimir. Todo ocurre en el dispositivo.

import './workshop.css'
import { downloadBlob } from '../exporters'
import { slugify } from '../filenames'
import type { FrameData } from '../types'
import { FLIPBOOK_FRAME_COUNTS, PHENAKISTOSCOPE_FRAME_COUNTS, ZOETROPE_FRAME_COUNTS } from './geometry'
import type { ZoetropeSize } from './geometry'
import { sampleLoop } from './loop'
import type { ToyImage } from './pdf'
import { ToySimulator } from './simulator'
import type { ToyKind } from './simulator'
import { t } from '../i18n'

export interface ToyWorkshopOptions {
  frames: FrameData[]
  projectName: string
  fps: number
  toy: ToyKind
}

const PDF_IMAGE_MAX_SIDE = 900
const TOYS: ToyKind[] = ['zoetrope', 'phenakistoscope', 'flipbook', 'thaumatrope']
const FRAME_COUNTS: Record<ToyKind, readonly number[]> = {
  zoetrope: ZOETROPE_FRAME_COUNTS,
  phenakistoscope: PHENAKISTOSCOPE_FRAME_COUNTS,
  flipbook: FLIPBOOK_FRAME_COUNTS,
  // El taumatropo no elige cuántos dibujos: siempre son sus dos caras
  thaumatrope: []
}
const DEFAULT_COUNT: Record<ToyKind, number> = { zoetrope: 12, phenakistoscope: 12, flipbook: 20, thaumatrope: 2 }
const FILE_NAME: Record<ToyKind, string> = { zoetrope: 'zootropo', phenakistoscope: 'fenaquistiscopio', flipbook: 'folioscopio', thaumatrope: 'taumatropo' }

// Elegir la foto de una cara del taumatropo, con botones grandes de anterior y siguiente
function faceStepper(face: 'a' | 'b', label: string) {
  return `
    <div class="toy-stepper" data-face="${face}">
      <span class="toy-stepper__label">${label}</span>
      <button type="button" class="toy-workshop__btn" data-step="-1" aria-label="${t('workshop.facePrevious', { face: label })}">−</button>
      <output class="toy-stepper__value" data-role="face-${face}" aria-live="polite"></output>
      <button type="button" class="toy-workshop__btn" data-step="1" aria-label="${t('workshop.faceNext', { face: label })}">+</button>
    </div>`
}

function template() {
  const toyCard = (kind: ToyKind) => `
    <label class="toy-card">
      <input type="radio" name="toy" value="${kind}" />
      <span class="toy-card__name">${t(`toy.${kind}.name`)}</span>
      <span class="toy-card__desc">${t(`toy.${kind}.tagline`)}</span>
    </label>`

  return `
    <header class="toy-workshop__header">
      <h2 class="toy-workshop__title" id="toyWorkshopTitle">${t('workshop.title')}</h2>
      <button type="button" class="toy-workshop__close" data-action="close" aria-label="${t('workshop.close')}">✕</button>
    </header>
    <div class="toy-workshop__body">
      <fieldset class="toy-workshop__group toy-workshop__toys">
        <legend>${t('workshop.chooseToy')}</legend>
        ${TOYS.map(toyCard).join('')}
      </fieldset>

      <div class="toy-workshop__options">
        <fieldset class="toy-workshop__group" data-role="countsGroup">
          <legend data-role="countsLegend">${t('workshop.drawings')}</legend>
          <div class="toy-workshop__chips" data-role="counts"></div>
        </fieldset>
        <fieldset class="toy-workshop__group" data-role="facesGroup" hidden>
          <legend>${t('workshop.faces')}</legend>
          ${faceStepper('a', t('workshop.faceA'))}
          ${faceStepper('b', t('workshop.faceB'))}
        </fieldset>
        <fieldset class="toy-workshop__group" data-role="sizeGroup">
          <legend>${t('workshop.size')}</legend>
          <div class="toy-workshop__chips">
            <label class="toy-chip"><input type="radio" name="size" value="small" checked /><span>${t('workshop.sizeSmall')}</span></label>
            <label class="toy-chip"><input type="radio" name="size" value="large" /><span>${t('workshop.sizeLarge')}</span></label>
          </div>
        </fieldset>
      </div>

      <p class="toy-workshop__info" data-role="info"></p>

      <section class="toy-workshop__sim" aria-label="${t('workshop.preview')}">
        <h3 class="toy-workshop__subtitle">${t('workshop.preview')}</h3>
        <canvas class="toy-workshop__canvas" data-role="canvas" role="img" aria-label="${t('workshop.preview')}"></canvas>
        <div class="toy-workshop__controls">
          <button type="button" class="toy-workshop__btn" data-action="toggle"></button>
          <label class="toy-workshop__speed">
            <span>${t('workshop.speed')}</span>
            <input type="range" min="4" max="20" step="1" data-role="speed" />
            <output data-role="speedValue"></output>
          </label>
          <label class="toy-workshop__switch" data-role="slitsSwitch">
            <input type="checkbox" data-role="slits" checked />
            <span>${t('workshop.withSlits')}</span>
          </label>
        </div>
        <p class="toy-workshop__why" data-role="why" aria-live="polite"></p>
      </section>

      <p class="toy-workshop__tip" data-role="tip">${t('workshop.loopTip')}</p>
    </div>
    <footer class="toy-workshop__footer">
      <p class="toy-workshop__status" data-role="status" role="status" aria-live="polite"></p>
      <button type="button" class="toy-workshop__btn toy-workshop__btn--primary" data-action="download">${t('workshop.download')}</button>
    </footer>`
}

// La plantilla solo admite JPEG: se pasa cada foto a JPEG sobre fondo blanco
// y a un tamaño suficiente para imprimir, sin cargar el PDF de megas.
async function toToyImage(bitmap: ImageBitmap): Promise<ToyImage> {
  const scale = Math.min(1, PDF_IMAGE_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((value) => (value ? resolve(value) : reject(new Error('No se pudo convertir la foto'))), 'image/jpeg', 0.9)
  })
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width: canvas.width, height: canvas.height }
}

export function openToyWorkshop(options: ToyWorkshopOptions) {
  const dialog = document.createElement('dialog')
  dialog.className = 'toy-workshop'
  dialog.setAttribute('aria-labelledby', 'toyWorkshopTitle')
  dialog.innerHTML = template()
  document.body.append(dialog)

  const find = <E extends HTMLElement>(selector: string) => dialog.querySelector<E>(selector)!
  const countsEl = find<HTMLDivElement>('[data-role="counts"]')
  const countsGroupEl = find<HTMLFieldSetElement>('[data-role="countsGroup"]')
  const countsLegendEl = find<HTMLLegendElement>('[data-role="countsLegend"]')
  const facesGroupEl = find<HTMLFieldSetElement>('[data-role="facesGroup"]')
  const slitsSwitchEl = find<HTMLLabelElement>('[data-role="slitsSwitch"]')
  const tipEl = find<HTMLParagraphElement>('[data-role="tip"]')
  const sizeGroupEl = find<HTMLFieldSetElement>('[data-role="sizeGroup"]')
  const infoEl = find<HTMLParagraphElement>('[data-role="info"]')
  const whyEl = find<HTMLParagraphElement>('[data-role="why"]')
  const statusEl = find<HTMLParagraphElement>('[data-role="status"]')
  const speedEl = find<HTMLInputElement>('[data-role="speed"]')
  const speedValueEl = find<HTMLOutputElement>('[data-role="speedValue"]')
  const slitsEl = find<HTMLInputElement>('[data-role="slits"]')
  const toggleBtn = find<HTMLButtonElement>('[data-action="toggle"]')
  const downloadBtn = find<HTMLButtonElement>('[data-action="download"]')

  const simulator = new ToySimulator(find<HTMLCanvasElement>('[data-role="canvas"]'))
  const bitmaps = new Map<string, Promise<ImageBitmap>>()
  const toyImages = new Map<string, Promise<ToyImage>>()
  let toy: ToyKind = options.toy
  // Cada juguete recuerda el número de dibujos que se le eligió
  const chosenCount: Record<ToyKind, number> = { ...DEFAULT_COUNT }
  // Caras del taumatropo: por defecto, la primera foto y la última
  const faces = { a: 0, b: Math.max(0, options.frames.length - 1) }
  let renderToken = 0
  const hasSlits = () => toy === 'zoetrope' || toy === 'phenakistoscope'

  const bitmapOf = (frame: FrameData) => {
    let bitmap = bitmaps.get(frame.id)
    if (!bitmap) {
      bitmap = createImageBitmap(frame.blob)
      bitmaps.set(frame.id, bitmap)
    }
    return bitmap
  }

  const toyImageOf = (frame: FrameData) => {
    let image = toyImages.get(frame.id)
    if (!image) {
      image = bitmapOf(frame).then(toToyImage)
      toyImages.set(frame.id, image)
    }
    return image
  }

  const selectedFrames = () => toy === 'thaumatrope'
    ? [options.frames[faces.a], options.frames[faces.b]]
    : sampleLoop(options.frames, chosenCount[toy])

  function describeSelection() {
    if (toy === 'thaumatrope') return t('workshop.thaumatropeTip')
    const total = options.frames.length
    const frameCount = chosenCount[toy]
    if (total > frameCount) return t('workshop.framesSampled', { total, used: frameCount })
    if (total === frameCount) return t('workshop.framesExact', { used: frameCount })
    if (total === 1) return t('workshop.framesSingle')
    return t('workshop.framesRepeated', { total, used: frameCount })
  }

  // Por qué se ve movimiento, explicado para cada juguete
  function explanation() {
    if (toy === 'flipbook') return t('workshop.whyFlipbook')
    if (toy === 'thaumatrope') return t('workshop.whyThaumatrope')
    return slitsEl.checked ? t('workshop.whyWithSlits') : t('workshop.whyWithoutSlits')
  }

  function speedText() {
    const speed = speedEl.value
    if (toy === 'flipbook') return t('workshop.speedValuePages', { speed })
    if (toy === 'thaumatrope') return t('workshop.speedValueFaces', { speed })
    return t('workshop.speedValue', { speed })
  }

  function renderCounts() {
    const counts = FRAME_COUNTS[toy]
    countsLegendEl.textContent = toy === 'flipbook' ? t('workshop.pages') : t('workshop.drawings')
    countsEl.innerHTML = counts
      .map((count) => `
        <label class="toy-chip">
          <input type="radio" name="count" value="${count}" ${count === chosenCount[toy] ? 'checked' : ''} />
          <span>${count}</span>
        </label>`)
      .join('')
  }

  async function refresh() {
    const token = ++renderToken
    sizeGroupEl.hidden = toy !== 'zoetrope'
    countsGroupEl.hidden = toy === 'thaumatrope'
    facesGroupEl.hidden = toy !== 'thaumatrope'
    slitsSwitchEl.hidden = !hasSlits()
    tipEl.hidden = !hasSlits()
    infoEl.textContent = describeSelection()
    whyEl.textContent = explanation()
    speedValueEl.textContent = speedText()
    find<HTMLOutputElement>('[data-role="face-a"]').textContent = t('workshop.facePhoto', { index: faces.a + 1 })
    find<HTMLOutputElement>('[data-role="face-b"]').textContent = t('workshop.facePhoto', { index: faces.b + 1 })

    try {
      const images = await Promise.all(selectedFrames().map(bitmapOf))
      // Si entretanto se ha cambiado de opción, este resultado ya no vale
      if (token !== renderToken) return
      simulator.setScene(toy, images)
    } catch (error) {
      console.error('No se pudieron preparar las fotos del juguete óptico', error)
      statusEl.textContent = t('workshop.loadFailed')
    }
  }

  function setPlaying(playing: boolean) {
    if (playing) simulator.play()
    else simulator.pause()
    toggleBtn.textContent = playing ? t('workshop.stop') : t('workshop.spin')
    toggleBtn.setAttribute('aria-pressed', String(playing))
  }

  async function download() {
    downloadBtn.disabled = true
    statusEl.textContent = t('workshop.preparing')
    try {
      const pdf = await import('./pdf')
      const images = await Promise.all(selectedFrames().map(toyImageOf))
      const pdfOptions = { title: options.projectName.trim() || undefined }
      const size = dialog.querySelector<HTMLInputElement>('input[name="size"]:checked')?.value as ZoetropeSize
      let bytes: Uint8Array
      if (toy === 'zoetrope') bytes = await pdf.buildZoetropePdf(images, size, pdfOptions)
      else if (toy === 'phenakistoscope') bytes = await pdf.buildPhenakistoscopePdf(images, pdfOptions)
      else if (toy === 'flipbook') bytes = await pdf.buildFlipbookPdf(images, pdfOptions)
      else bytes = await pdf.buildThaumatropePdf([images[0], images[1]], pdfOptions)

      const project = slugify(options.projectName)
      downloadBlob(new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }), `${FILE_NAME[toy]}${project ? `-${project}` : ''}.pdf`)
      statusEl.textContent = t('workshop.ready')
    } catch (error) {
      console.error('No se pudo crear la plantilla del juguete óptico', error)
      statusEl.textContent = t('workshop.failed')
    } finally {
      downloadBtn.disabled = false
    }
  }

  dialog.addEventListener('change', (event) => {
    const input = event.target as HTMLInputElement
    if (input.name === 'toy') {
      toy = input.value as ToyKind
      renderCounts()
      void refresh()
    } else if (input.name === 'count') {
      chosenCount[toy] = Number(input.value)
      void refresh()
    } else if (input === slitsEl) {
      simulator.setSlits(slitsEl.checked)
      whyEl.textContent = explanation()
    }
  })

  speedEl.addEventListener('input', () => {
    simulator.setSpeed(Number(speedEl.value))
    speedValueEl.textContent = speedText()
  })

  dialog.addEventListener('click', (event) => {
    const stepButton = (event.target as HTMLElement).closest<HTMLElement>('[data-step]')
    if (stepButton) {
      // Cambiar la foto de una cara del taumatropo
      const face = stepButton.closest<HTMLElement>('[data-face]')!.dataset.face as 'a' | 'b'
      const last = options.frames.length - 1
      faces[face] = Math.min(last, Math.max(0, faces[face] + Number(stepButton.dataset.step)))
      void refresh()
      return
    }

    const action = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action
    if (action === 'close') dialog.close()
    else if (action === 'toggle') setPlaying(!simulator.playing)
    else if (action === 'download') void download()
    // Un clic fuera del cuadro (en el fondo oscurecido) también cierra
    else if (event.target === dialog) dialog.close()
  })

  // Los atajos de la app (Espacio hace una foto, etc.) no deben actuar
  // mientras se usa el taller.
  dialog.addEventListener('keydown', (event) => event.stopPropagation())

  dialog.addEventListener('close', () => {
    simulator.destroy()
    bitmaps.forEach((bitmap) => void bitmap.then((value) => value.close()).catch(() => {}))
    dialog.remove()
  })

  find<HTMLInputElement>(`input[name="toy"][value="${toy}"]`).checked = true
  const speed = Math.min(20, Math.max(4, Math.round(options.fps)))
  speedEl.value = String(speed)
  simulator.setSpeed(speed)

  renderCounts()
  dialog.showModal()
  void refresh()
  setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  return dialog
}
