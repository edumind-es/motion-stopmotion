/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Punto de entrada: monta la pantalla y conecta cada pieza con las demás.
// La lógica de cada función vive en su módulo; aquí solo está el cableado.

import './style.css'
import { renderShell } from './app-shell'
import { CameraManager } from './camera'
import { AutoCapture, createCapture } from './capture'
import { alertDialog, confirmDialog, promptDialog } from './dialogs'
import { DrawingManager } from './drawing'
import { downloadName } from './filenames'
import { Filmstrip } from './filmstrip'
import { createFrameTarget } from './frame-target'
import { formatLocale, setLang, t, tn } from './i18n'
import type { Lang, MessageKey } from './i18n'
import { initLevelIndicator } from './level-indicator'
import { MotionGuideManager } from './motion-guide'
import { createNarration } from './narration'
import { OverlayManager } from './overlays'
import { createPictoModal } from './picto-modal'
import { Player } from './playback'
import { ProjectManager } from './project-manager'
import { initPWA } from './pwa'
import { initShortcuts } from './shortcuts'
import { store } from './state'
import { DEFAULT_PROJECT_ID, clearAllData, clearProject, createProject, loadProject, saveAudioTrack } from './storage'
import { getFrameStartMs, getTotalDurationMs } from './timing'
import { UIManager } from './ui'
import { initVideoPanel } from './video-panel'
import type { AutoCaptureIntervalSeconds, EasingType, FrameData, ProjectSettings, ProjectState } from './types'

type ExportersModule = typeof import('./exporters')

const MAX_FRAME_COUNT = 1500
const STATUS_CLEAR_MS = 4000
const UNTITLED = 'Sin título'

renderShell()

const $ = <E extends HTMLElement>(id: string) => document.getElementById(id) as E

const videoEl = $<HTMLVideoElement>('camera')
const overlayCanvas = $<HTMLCanvasElement>('overlay')
const stageEl = $('stage')
const stageLabelEl = $('stageLabel')
const captureButtonEl = $<HTMLButtonElement>('capture')
const undoButtonEl = $<HTMLButtonElement>('undo')
const redoButtonEl = $<HTMLButtonElement>('redo')
const cameraSelect = $<HTMLSelectElement>('cameraSelect')
const toolsDrawer = $<HTMLDialogElement>('toolsDrawer')
const finishDialog = $<HTMLDialogElement>('finishDialog')
const importFileInput = $<HTMLInputElement>('importFile')

const camera = new CameraManager(videoEl)
const ui = new UIManager(overlayCanvas)
const overlayManager = new OverlayManager()
overlayManager.setPreviewCanvas(overlayCanvas)
const motionGuide = new MotionGuideManager(overlayCanvas)
const drawingManager = new DrawingManager(overlayCanvas, overlayManager)

// Foto que se está mirando en grande (null = se ve la cámara)
let reviewingId: string | null = null
let countdownEnabled = localStorage.getItem('motion_countdown') === 'on'
let statusTimer: number | undefined
let exportersPromise: Promise<ExportersModule> | null = null

// ── Avisos ──────────────────────────────────────────────────────────────

function setStatus(message: string, keepVisible = false) {
  const statusEl = $('status')
  statusEl.textContent = message
  if (statusTimer) window.clearTimeout(statusTimer)
  if (!keepVisible && message) {
    statusTimer = window.setTimeout(() => { statusEl.textContent = '' }, STATUS_CLEAR_MS)
  }
}

function persistSettingsDefaults() {
  localStorage.setItem('motion_defaults', JSON.stringify(store.getState().settings))
}

function updateSettings(patch: Partial<ProjectSettings>) {
  store.updateSettings(patch)
  persistSettingsDefaults()
}

function ensureFrameCapacity() {
  if (store.getState().frames.length < MAX_FRAME_COUNT) return true
  setStatus(t('status.limit', { max: MAX_FRAME_COUNT }), true)
  return false
}

async function loadExporters() {
  exportersPromise ||= import('./exporters')
  return await exportersPromise
}

function projectTitle() {
  return store.projectName === UNTITLED ? '' : store.projectName
}

// ── Escenario: cámara, reproducción y foto en grande ────────────────────

const player = new Player({
  store,
  video: videoEl,
  stage: stageEl,
  canvas: overlayCanvas,
  onFrameShown: (frame) => filmstrip.markPlaying(frame.id),
  onStopped: () => {
    narration.stopPlayback()
    filmstrip.markPlaying(null)
    renderStage()
  },
  onLoop: () => narration.playFrom(0),
  drawIdle: () => {
    const state = store.getState()
    return ui.updateOverlay(state.settings, state.frames.at(-1) || null, false)
  },
  drawGuide: () => motionGuide.render(),
  guideVisibleWhenIdle: () => true
})

function renderStage() {
  const state = store.getState()
  const index = reviewingId ? state.frames.findIndex((frame) => frame.id === reviewingId) : -1
  if (reviewingId && index === -1) reviewingId = null

  if (player.playing) {
    stageLabelEl.textContent = t('stage.playing')
  } else if (index >= 0) {
    stageEl.dataset.mode = 'review'
    stageLabelEl.textContent = t('stage.photo', { index: index + 1, total: state.frames.length })
    player.preview(getFrameStartMs(index, state.settings))
  } else {
    stageEl.dataset.mode = 'live'
    stageLabelEl.textContent = t('stage.camera')
    void player.restoreIdle()
  }

  $('backToCamera').hidden = index === -1 || player.playing
  $('playLabel').textContent = player.playing ? t('action.stop') : t('action.play')
  renderStageNotices()
}

function renderStageNotices() {
  const pending = overlayManager.count()
  const drawing = drawingManager.enabled
  $('drawingNotice').hidden = !drawing
  $('pendingNotice').hidden = pending === 0 || drawing
  $('pendingNotice').textContent = pending ? tn('stage.pending', pending) : ''
  $('overlayStatus').textContent = pending ? tn('stage.pending', pending) : t('tools.pendingNone')
  $('clearOverlays').hidden = pending === 0
  $('drawingToggle').setAttribute('aria-pressed', String(drawing))
}

// Mira una foto en grande; con null se vuelve a la cámara
function review(id: string | null) {
  if (player.playing) player.stop()
  reviewingId = id
  if (id) store.selectFrame(id)
  renderState(store.getState())
}

function startPlayback() {
  const state = store.getState()
  if (!state.frames.length) {
    setStatus(t('status.noPhotos'))
    return
  }
  if (autoCapture.active) autoCapture.stop()
  // Desde la foto que se está mirando; si no, desde el principio
  const startIndex = reviewingId ? state.frames.findIndex((frame) => frame.id === reviewingId) : 0
  store.selectFrame(state.frames[Math.max(0, startIndex)].id)
  reviewingId = null
  filmstrip.render(state.frames, null)
  player.start()
  narration.playFrom(getFrameStartMs(Math.max(0, startIndex), state.settings))
  renderStage()
}

function togglePlayback() {
  if (player.playing) player.stop()
  else startPlayback()
}

// ── Fotos ───────────────────────────────────────────────────────────────

const captureFrame = createCapture({
  store,
  camera,
  overlays: overlayManager,
  captureButton: captureButtonEl,
  canCapture: ensureFrameCapacity,
  beforeCapture: () => {
    if (player.playing) player.stop()
    reviewingId = null
  },
  useCountdown: () => countdownEnabled,
  onCaptured: () => {
    setStatus(t('status.photoTaken'))
    renderStageNotices()
  }
})

const autoCapture = new AutoCapture(
  () => void captureFrame(),
  (interval, remaining) => {
    $('autoIndicator').hidden = interval === null
    if (interval !== null) $('autoIndicatorText').textContent = t('stage.autoIn', { seconds: remaining })
    document.querySelectorAll<HTMLElement>('[data-auto-interval]').forEach((button) => {
      button.setAttribute('aria-pressed', String(interval !== null && Number(button.dataset.autoInterval) === interval))
    })
  }
)

function startAutoCapture(seconds: AutoCaptureIntervalSeconds) {
  autoCapture.start(seconds)
  setStatus(t('status.autoOn', { seconds }))
}

function stopAutoCapture() {
  if (!autoCapture.active) return
  autoCapture.stop()
  setStatus(t('status.autoOff'))
}

function deleteFrame(id: string) {
  if (reviewingId === id) reviewingId = null
  store.removeFrame(id)
  setStatus(t('status.deleted'))
}

const filmstrip = new Filmstrip($('strip'), {
  // Tocar la foto que ya se está mirando vuelve a la cámara
  onSelect: (id) => review(id === reviewingId ? null : id),
  onDuplicate: (id) => {
    void store.duplicateFrame(id).then(() => {
      reviewingId = store.getState().selectedFrameId
      renderState(store.getState())
      setStatus(t('status.duplicated'))
    })
  },
  onDelete: deleteFrame,
  onMove: (id, step) => {
    const frames = store.getState().frames
    const neighbour = frames[frames.findIndex((frame) => frame.id === id) + step]
    if (neighbour) store.moveFrame(id, neighbour.id)
  },
  onReorder: (fromId, toId) => store.moveFrame(fromId, toId)
})

const frameTarget = createFrameTarget(() => renderState(store.getState()))

// ── Pintar el estado ────────────────────────────────────────────────────

function durationText(frameCount: number, settings: ProjectSettings) {
  const seconds = getTotalDurationMs(frameCount, settings) / 1000
  if (seconds < 1) return t('count.duration.short')
  const rounded = Math.round(seconds * 10) / 10
  return tn('count.duration', rounded, { seconds: rounded.toLocaleString(formatLocale(), { maximumFractionDigits: 1 }) })
}

function summaryText(state: ProjectState) {
  return { photos: tn('count.photos', state.frames.length), seconds: durationText(state.frames.length, state.settings) }
}

function renderCounter(state: ProjectState) {
  const counter = $('counter')
  if (!state.frames.length && frameTarget.value === null) {
    counter.textContent = t('count.empty')
    return
  }
  const photos = frameTarget.value !== null
    ? t('count.target', { count: state.frames.length, target: frameTarget.value })
    : tn('count.photos', state.frames.length)
  const duration = document.createElement('span')
  duration.textContent = ` · ${durationText(state.frames.length, state.settings)}`
  counter.replaceChildren(photos, duration)
}

function setPressed(id: string, pressed: boolean) {
  $(id).setAttribute('aria-pressed', String(pressed))
}

// Un control que se está tocando no se pisa con el valor guardado
function setValue(id: string, value: string | number) {
  const input = $<HTMLInputElement | HTMLSelectElement>(id)
  if (document.activeElement !== input) input.value = String(value)
}

function renderTools(state: ProjectState) {
  const { settings } = state
  setPressed('rotate', settings.invertCapture)
  setPressed('mirror', settings.mirrorPreview)
  setPressed('onionToggle', settings.onionEnabled)
  setPressed('gridToggle', settings.gridEnabled)
  setPressed('loopToggle', settings.loopPlayback)
  setPressed('countdownToggle', countdownEnabled)
  setPressed('guideToggle', settings.motionGuide.enabled)

  setValue('fps', settings.fps)
  setValue('onionOpacity', settings.onionOpacity)
  setValue('zoomSlider', settings.zoom)
  setValue('guideStartFrame', settings.motionGuide.startFrame)
  setValue('guideDuration', settings.motionGuide.durationFrames)
  setValue('guideEasing', settings.motionGuide.easing)
  setValue('exportResolution', settings.exportResolution)

  $('fpsValue').textContent = t('tools.speedValue', { fps: settings.fps })
  $('zoomValue').textContent = t('tools.zoomValue', { zoom: settings.zoom.toLocaleString(formatLocale(), { maximumFractionDigits: 1 }) })
  $('onionOpacity').closest<HTMLElement>('.field')!.hidden = !settings.onionEnabled
  $('guideControls').hidden = !settings.motionGuide.enabled
  $('targetLabel').textContent = frameTarget.value === null ? t('tools.targetNone') : t('tools.targetValue', { target: frameTarget.value })
}

function renderTransforms(settings: ProjectSettings) {
  const transforms: string[] = []
  if (settings.zoom && settings.zoom !== 1) transforms.push(`scale(${settings.zoom})`)
  if (settings.mirrorPreview) transforms.push('scaleX(-1)')
  if (settings.invertCapture) transforms.push('rotate(180deg)')
  videoEl.style.transform = transforms.join(' ') || 'none'
}

function renderState(state: ProjectState) {
  if (reviewingId && !state.frames.some((frame) => frame.id === reviewingId)) reviewingId = null

  filmstrip.render(state.frames, reviewingId)
  renderCounter(state)
  renderTools(state)
  renderTransforms(state.settings)

  $('projectName').textContent = store.projectName === UNTITLED ? t('top.untitled') : store.projectName
  undoButtonEl.disabled = !store.canUndo
  redoButtonEl.hidden = !store.canRedo

  if (!player.playing) renderStage()
}

// ── Cámara ──────────────────────────────────────────────────────────────

function isLocalHost(hostname: string) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname.endsWith('.localhost')
}

async function initCamera() {
  const alertEl = $('permissionAlert')
  const lastCamera = localStorage.getItem('motion_camera')
  let started = await camera.start(lastCamera || undefined)
  if (!started && lastCamera) started = await camera.start()

  if (!started) {
    $('permissionText').textContent = location.protocol === 'https:' || isLocalHost(location.hostname)
      ? t('stage.cameraBlocked')
      : t('stage.cameraNeedsHttps')
    alertEl.hidden = false
    return
  }

  await new Promise<void>((resolve) => {
    if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) return resolve()
    videoEl.addEventListener('loadedmetadata', () => resolve(), { once: true })
    setTimeout(resolve, 2000)
  })
  alertEl.hidden = true

  const devices = await camera.getDevices()
  cameraSelect.replaceChildren(...devices.map((device, index) => {
    const option = document.createElement('option')
    option.value = device.deviceId
    option.textContent = device.label || t('tools.cameraN', { n: index + 1 })
    return option
  }))
  if (!devices.length) {
    const option = document.createElement('option')
    option.textContent = t('tools.cameraDefault')
    cameraSelect.append(option)
  }
  if (lastCamera && devices.some((device) => device.deviceId === lastCamera)) cameraSelect.value = lastCamera

  if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
    overlayCanvas.width = videoEl.videoWidth
    overlayCanvas.height = videoEl.videoHeight
  }
  renderStage()
}

// ── Botones grandes ─────────────────────────────────────────────────────

captureButtonEl.addEventListener('click', () => void captureFrame({ withCountdown: true }))
$('play').addEventListener('click', togglePlayback)
undoButtonEl.addEventListener('click', () => void store.undo())
redoButtonEl.addEventListener('click', () => void store.redo())
$('backToCamera').addEventListener('click', () => review(null))
$('retryCamera').addEventListener('click', () => void initCamera())
$('autoStopStage').addEventListener('click', stopAutoCapture)

// ── Ventanas: abrir, cerrar y aislar del teclado de la app ──────────────

document.querySelectorAll<HTMLDialogElement>('#app dialog').forEach((dialog) => {
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  dialog.addEventListener('click', (event) => {
    const target = event.target as HTMLElement
    // Vale el botón de cerrar o un toque fuera de la ventana
    if (target === dialog || target.closest('[data-close]')) dialog.close()
  })
})

$('toolsBtn').addEventListener('click', () => toolsDrawer.showModal())
$('helpBtn').addEventListener('click', () => $<HTMLDialogElement>('helpDialog').showModal())

// ── Terminar: vídeo, juguetes ópticos o archivo ─────────────────────────

const finishOutputs = ['finishVideo', 'finishToys', 'finishSave'].map((id) => $<HTMLButtonElement>(id))

function setFinishBusy(busy: boolean) {
  finishOutputs.forEach((button) => { button.disabled = busy || store.getState().frames.length === 0 })
}

$('finish').addEventListener('click', () => {
  const state = store.getState()
  if (player.playing) player.stop()
  $('finishSummary').textContent = state.frames.length ? t('finish.summary', summaryText(state)) : t('finish.empty')
  $('finishStatus').textContent = ''
  setFinishBusy(false)
  finishDialog.showModal()
})

function currentProjectFile() {
  const state = store.getState()
  return {
    frames: state.frames,
    settings: state.settings,
    name: store.projectName,
    audio: narration.getTrack() ?? undefined
  }
}

let videoExport: AbortController | null = null

$('finishVideo').addEventListener('click', async () => {
  const state = store.getState()
  const statusEl = $('finishStatus')
  const cancelBtn = $('finishCancel')
  videoExport = new AbortController()
  setFinishBusy(true)
  cancelBtn.hidden = false
  statusEl.textContent = t('finish.videoProgress', { percent: 0 })
  try {
    const [video, exporters] = await Promise.all([import('./video-export'), loadExporters()])
    try {
      const result = await video.exportVideo({
        frames: state.frames,
        fps: state.settings.fps,
        resolution: state.settings.exportResolution,
        audio: narration.getTrack()?.blob,
        signal: videoExport.signal,
        onProgress: (current, total) => { statusEl.textContent = t('finish.videoProgress', { percent: Math.round((current / total) * 100) }) }
      })
      exporters.downloadBlob(result.blob, downloadName(projectTitle(), result.extension))
      statusEl.textContent = result.withAudio ? t('finish.videoReadyWithVoice') : t('finish.videoReady')
    } catch (error) {
      if (video.isAbortError(error)) {
        statusEl.textContent = t('finish.cancelled')
        return
      }
      throw error
    }
  } catch (error) {
    console.error('No se pudo crear el vídeo', error)
    statusEl.textContent = t('finish.videoFailed')
  } finally {
    videoExport = null
    cancelBtn.hidden = true
    setFinishBusy(false)
  }
})

$('finishCancel').addEventListener('click', () => videoExport?.abort())
// Cerrar la ventana a medias también cancela el vídeo
finishDialog.addEventListener('close', () => videoExport?.abort())

$('finishToys').addEventListener('click', async () => {
  const state = store.getState()
  finishDialog.close()
  try {
    const { openToyWorkshop } = await import('./optical/workshop')
    openToyWorkshop({ frames: state.frames, projectName: projectTitle(), fps: state.settings.fps, toy: 'zoetrope' })
  } catch (error) {
    console.error('No se pudo abrir el taller de juguetes ópticos', error)
    setStatus(t('status.toysFailed'), true)
  }
})

$('finishSave').addEventListener('click', async () => {
  const statusEl = $('finishStatus')
  setFinishBusy(true)
  try {
    const exporters = await loadExporters()
    await exporters.exportProjectJson(currentProjectFile())
    statusEl.textContent = t('finish.saveReady')
  } catch (error) {
    console.error('No se pudo descargar el proyecto', error)
    statusEl.textContent = t('finish.saveFailed')
  } finally {
    setFinishBusy(false)
  }
})

// ── Más herramientas: cámara y ritmo ────────────────────────────────────

cameraSelect.addEventListener('change', () => {
  localStorage.setItem('motion_camera', cameraSelect.value)
  void initCamera()
})

$('rotate').addEventListener('click', () => {
  const next = !store.getState().settings.invertCapture
  updateSettings({ invertCapture: next })
  setStatus(next ? t('status.rotateOn') : t('status.rotateOff'))
})

$('mirror').addEventListener('click', () => {
  const next = !store.getState().settings.mirrorPreview
  updateSettings({ mirrorPreview: next })
  setStatus(next ? t('status.mirrorOn') : t('status.mirrorOff'))
})

$('onionToggle').addEventListener('click', () => updateSettings({ onionEnabled: !store.getState().settings.onionEnabled }))
$('gridToggle').addEventListener('click', () => updateSettings({ gridEnabled: !store.getState().settings.gridEnabled }))
$('loopToggle').addEventListener('click', () => updateSettings({ loopPlayback: !store.getState().settings.loopPlayback }))

const numberOf = (event: Event) => Number((event.target as HTMLInputElement).value)
$('fps').addEventListener('input', (event) => updateSettings({ fps: numberOf(event) }))
$('onionOpacity').addEventListener('input', (event) => updateSettings({ onionOpacity: numberOf(event) }))
$('zoomSlider').addEventListener('input', (event) => updateSettings({ zoom: numberOf(event) }))

$('countdownToggle').addEventListener('click', () => {
  countdownEnabled = !countdownEnabled
  localStorage.setItem('motion_countdown', countdownEnabled ? 'on' : 'off')
  renderTools(store.getState())
})

document.querySelectorAll<HTMLElement>('[data-auto-interval]').forEach((button) => {
  button.addEventListener('click', () => startAutoCapture(Number(button.dataset.autoInterval) as AutoCaptureIntervalSeconds))
})
$('autoCaptureStop').addEventListener('click', stopAutoCapture)
$('targetBtn').addEventListener('click', () => void frameTarget.choose())

// ── Más herramientas: crear sobre la foto ───────────────────────────────

function setDrawing(enabled: boolean) {
  drawingManager.setEnabled(enabled)
  renderStageNotices()
  setStatus(enabled ? t('status.drawOn') : t('status.drawOff'))
}

$('drawingToggle').addEventListener('click', () => {
  const enable = !drawingManager.enabled
  setDrawing(enable)
  // Para dibujar hay que ver la imagen: se cierra el panel
  if (enable) {
    review(null)
    toolsDrawer.close()
  }
})
$('drawingDone').addEventListener('click', () => setDrawing(false))

$('addText').addEventListener('click', async () => {
  const text = await promptDialog({ title: t('prompt.text'), okLabel: t('prompt.text.ok'), maxLength: 80 })
  if (!text) return
  overlayManager.addText(text)
  renderStageNotices()
  setStatus(t('status.textReady'))
})

$('clearOverlays').addEventListener('click', () => {
  overlayManager.clear()
  renderStageNotices()
  void player.restoreIdle()
  setStatus(t('status.pendingCleared'))
})

const pictoModal = createPictoModal({
  getFps: () => store.getState().settings.fps,
  canAddFrames: ensureFrameCapacity,
  addFrame: (frame) => store.addFrame(frame),
  addOverlay: (picto) => {
    overlayManager.addPicto(picto)
    renderStageNotices()
  },
  setStatus
})
$('openPictoModal').addEventListener('click', () => pictoModal.open())

// ── Más herramientas: sonido y vídeo ────────────────────────────────────

const narration = createNarration({ getProjectId: () => store.projectId, setStatus })

initVideoPanel({
  getFps: () => store.getState().settings.fps,
  getRemainingFrames: () => MAX_FRAME_COUNT - store.getState().frames.length,
  canAddFrames: ensureFrameCapacity,
  addFrames: (frames: FrameData[]) => frames.forEach((frame) => store.addFrame(frame)),
  getCameraStream: () => videoEl.srcObject as MediaStream | null,
  setStatus
})

// ── Más herramientas: guía de movimiento ────────────────────────────────

function updateGuide(patch: Partial<ProjectSettings['motionGuide']>) {
  updateSettings({ motionGuide: { ...store.getState().settings.motionGuide, ...patch } })
}

$('guideToggle').addEventListener('click', () => updateGuide({ enabled: !store.getState().settings.motionGuide.enabled }))
$('guideStartFrame').addEventListener('input', (event) => updateGuide({ startFrame: Math.max(0, numberOf(event)) }))
$('guideDuration').addEventListener('input', (event) => updateGuide({ durationFrames: Math.max(1, numberOf(event)) }))
$('guideEasing').addEventListener('change', (event) => updateGuide({ easing: (event.target as HTMLSelectElement).value as EasingType }))

// ── Más herramientas: plantillas de aula ────────────────────────────────

interface Template {
  patch: Partial<ProjectSettings>
  openPictos?: boolean
  autoCaptureSeconds?: AutoCaptureIntervalSeconds
}

const TEMPLATES: Record<string, Template> = {
  story: { patch: { fps: 4, onionEnabled: true, gridEnabled: false } },
  movement: { patch: { fps: 8, onionEnabled: true, gridEnabled: true } },
  experiment: { patch: { fps: 3, onionEnabled: false, gridEnabled: true }, autoCaptureSeconds: 10 },
  pictograms: { patch: { fps: 4, onionEnabled: false, gridEnabled: false }, openPictos: true },
  geometry: { patch: { fps: 5, onionEnabled: false, gridEnabled: true } },
  growth: { patch: { fps: 2, onionEnabled: false, gridEnabled: true }, autoCaptureSeconds: 5 },
  art: { patch: { fps: 4, onionEnabled: true, gridEnabled: false } }
}

document.querySelectorAll<HTMLElement>('.template-btn').forEach((button) => {
  button.addEventListener('click', () => {
    const name = button.dataset.template ?? ''
    const template = TEMPLATES[name]
    if (!template) return

    updateSettings(template.patch)
    if (template.autoCaptureSeconds) autoCapture.start(template.autoCaptureSeconds)
    else if (autoCapture.active) autoCapture.stop()
    $('templateStatus').textContent = t(`template.${name}.msg` as MessageKey)
    if (template.openPictos) pictoModal.open()
  })
})

// ── Más herramientas: archivos y datos ──────────────────────────────────

$('exportResolution').addEventListener('change', (event) => {
  updateSettings({ exportResolution: (event.target as HTMLSelectElement).value as ProjectSettings['exportResolution'] })
})

$('exportZip').addEventListener('click', async () => {
  const state = store.getState()
  if (!state.frames.length) {
    setStatus(t('status.noPhotos'))
    return
  }
  const button = $<HTMLButtonElement>('exportZip')
  button.disabled = true
  try {
    const exporters = await loadExporters()
    const blob = await exporters.exportFramesZip({
      frames: state.frames,
      resolution: state.settings.exportResolution,
      onProgress: (current, total) => setStatus(t('status.zipProgress', { percent: Math.round((current / total) * 100) }), true)
    })
    exporters.downloadBlob(blob, downloadName(projectTitle(), 'zip'))
    setStatus(t('status.zipReady'))
  } catch (error) {
    console.error('No se pudieron descargar las fotos', error)
    setStatus(t('status.zipFailed'), true)
  } finally {
    button.disabled = false
  }
})

$('exportGif').addEventListener('click', async () => {
  const state = store.getState()
  if (!state.frames.length) {
    setStatus(t('status.noPhotos'))
    return
  }
  const button = $<HTMLButtonElement>('exportGif')
  button.disabled = true
  try {
    const [video, exporters] = await Promise.all([import('./video-export'), loadExporters()])
    const blob = await video.exportGif({
      frames: state.frames,
      fps: state.settings.fps,
      onProgress: (current, total) => setStatus(t('status.gifProgress', { percent: Math.round((current / total) * 100) }), true)
    })
    exporters.downloadBlob(blob, downloadName(projectTitle(), 'gif'))
    setStatus(t('status.gifReady'))
  } catch (error) {
    console.error('No se pudo crear el GIF', error)
    setStatus(t('status.gifFailed'), true)
  } finally {
    button.disabled = false
  }
})

$('importProject').addEventListener('click', () => importFileInput.click())

importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files?.[0]
  if (!file) return

  try {
    const exporters = await loadExporters()
    exporters.validateImportFile(file)
    setStatus(t('status.importing'), true)
    const data = file.name.toLowerCase().endsWith('.ndjson')
      ? await exporters.importProjectNdjson(file)
      : await exporters.importProjectJson(file)

    // Si el proyecto abierto ya tiene fotos, lo importado va a un proyecto
    // nuevo: abrir un archivo nunca borra trabajo hecho.
    if (store.getState().frames.length > 0) {
      await store.flush()
      const name = data.name || file.name.replace(/\.(json|ndjson)$/i, '').trim() || t('projects.newDefault')
      const projectId = await createProject(name)
      store.setProjectMeta(projectId, name)
      projectManager.setCurrentProject(projectId)
    } else if (data.name) {
      // El proyecto abierto está vacío: lo importado lo ocupa y le da su nombre
      store.setProjectMeta(store.projectId, data.name)
    }
    if (data.audio) await saveAudioTrack(store.projectId, data.audio.blob, data.audio.durationMs)
    await narration.reload(store.projectId)
    reviewingId = null
    store.setProject(data.frames, data.settings, true)
    toolsDrawer.close()
    setStatus(t('status.imported'))
  } catch (error) {
    console.error(error)
    setStatus('')
    void alertDialog(t('status.importFailed'), error instanceof Error ? error.message : undefined)
  } finally {
    importFileInput.value = ''
  }
})

function stopEverything() {
  if (player.playing) player.stop()
  if (autoCapture.active) autoCapture.stop()
  reviewingId = null
}

$('reset').addEventListener('click', async () => {
  const confirmed = await confirmDialog({
    message: t('confirm.empty'),
    detail: t('confirm.empty.detail'),
    okLabel: t('confirm.empty.ok'),
    danger: true
  })
  if (!confirmed) return
  stopEverything()
  await clearProject(store.projectId)
  store.setProject([], store.getState().settings, true)
  await narration.reload(store.projectId)
  toolsDrawer.close()
  setStatus(t('status.emptied'))
})

// Borra lo que Motion guarda fuera de la base de datos: ajustes y, si este
// navegador usó una versión anterior con inicio de sesión, sus restos.
function forgetLocalSettings() {
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) {
      if (key.startsWith('motion_') || key.startsWith('oidc.') || key === 'edumind_tier') storage.removeItem(key)
    }
  }
}

$('purge').addEventListener('click', async () => {
  const confirmed = await confirmDialog({
    message: t('confirm.wipe'),
    detail: t('confirm.wipe.detail'),
    okLabel: t('confirm.empty.ok'),
    danger: true
  })
  if (!confirmed) return
  stopEverything()
  await clearAllData()
  forgetLocalSettings()
  countdownEnabled = false
  store.setProjectMeta(DEFAULT_PROJECT_ID, UNTITLED)
  projectManager.setCurrentProject(DEFAULT_PROJECT_ID)
  store.resetProject()
  await narration.reload(DEFAULT_PROJECT_ID)
  toolsDrawer.close()
  setStatus(t('status.wiped'))
})

$('langSelect').addEventListener('change', (event) => {
  setLang((event.target as HTMLSelectElement).value as Lang)
  // Los textos se montan al arrancar: se vuelve a cargar con el idioma nuevo
  void store.flush().then(() => location.reload())
})

// ── Proyectos ───────────────────────────────────────────────────────────

const projectManager = new ProjectManager({
  onSwitch: async (projectId, projectName) => {
    stopEverything()
    await store.flush()
    const loaded = await loadProject(projectId)
    store.setProjectMeta(projectId, projectName)
    if (loaded) store.setProject(loaded.frames, loaded.settings, true)
    else store.resetProject()
    await narration.reload(projectId)
    setStatus(t('status.projectOpened', { name: projectName }))
  },
  onNew: (projectId, projectName) => {
    stopEverything()
    void store.flush().then(() => {
      store.setProjectMeta(projectId, projectName)
      store.resetProject()
      void narration.reload(projectId)
      setStatus(t('status.projectCreated', { name: projectName }))
    })
  },
  onRename: (projectId, projectName) => {
    store.setProjectMeta(projectId, projectName)
    renderState(store.getState())
  }
}, DEFAULT_PROJECT_ID)

$('projectsBtn').addEventListener('click', () => void projectManager.open())

// ── Teclado ─────────────────────────────────────────────────────────────

function stepReview(step: -1 | 1) {
  const state = store.getState()
  if (!state.frames.length) return
  const current = reviewingId ? state.frames.findIndex((frame) => frame.id === reviewingId) : state.frames.length
  const next = Math.min(state.frames.length - 1, Math.max(0, current + step))
  review(state.frames[next].id)
}

initShortcuts({
  capture: () => void captureFrame({ withCountdown: true }),
  togglePlayback: () => {
    togglePlayback()
    return player.playing ? t('shortcut.playing') : t('shortcut.stopped')
  },
  toggleLoop: () => {
    updateSettings({ loopPlayback: !store.getState().settings.loopPlayback })
    return store.getState().settings.loopPlayback ? t('shortcut.loopOn') : t('shortcut.loopOff')
  },
  moveSelection: stepReview,
  undo: () => void store.undo(),
  redo: () => void store.redo(),
  toggleGrid: () => {
    updateSettings({ gridEnabled: !store.getState().settings.gridEnabled })
    return store.getState().settings.gridEnabled ? t('shortcut.gridOn') : t('shortcut.gridOff')
  },
  toggleOnion: () => {
    updateSettings({ onionEnabled: !store.getState().settings.onionEnabled })
    return store.getState().settings.onionEnabled ? t('shortcut.onionOn') : t('shortcut.onionOff')
  },
  toggleMirror: () => {
    updateSettings({ mirrorPreview: !store.getState().settings.mirrorPreview })
    return store.getState().settings.mirrorPreview ? t('shortcut.mirrorOn') : t('shortcut.mirrorOff')
  },
  changeFps: (delta) => {
    const fps = Math.min(15, Math.max(1, store.getState().settings.fps + delta))
    updateSettings({ fps })
    return t('shortcut.speed', { fps })
  },
  // Solo se borra la foto que se está mirando en grande
  deleteSelected: async () => {
    if (!reviewingId) return false
    deleteFrame(reviewingId)
    return true
  }
})

// ── Guardado y arranque ─────────────────────────────────────────────────

store.subscribe(renderState)

// El autoguardado espera un segundo tras el último cambio. Si la pestaña se
// oculta o se cierra antes, se guarda en ese momento.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') void store.flush()
})
window.addEventListener('pagehide', () => void store.flush())

store.onSaveError = () => setStatus(t('status.saveFailed'), true)

initPWA({
  onUpdateAvailable: (apply) => {
    $('updateNotice').hidden = false
    $('updateNow').addEventListener('click', () => {
      // Antes de recargar se guarda lo que estuviera pendiente
      void store.flush().then(apply).then(() => {
        // Normalmente la página se recarga sola al activarse la versión
        // nueva; si en unos segundos no lo ha hecho, se recarga aquí.
        window.setTimeout(() => location.reload(), 3000)
      })
    }, { once: true })
    $('updateLater').addEventListener('click', () => { $('updateNotice').hidden = true }, { once: true })
  },
  onOfflineReady: () => setStatus(t('update.offlineReady'))
})

// Este navegador pudo usar una versión anterior con inicio de sesión: sus
// restos ya no sirven para nada y se retiran.
localStorage.removeItem('edumind_tier')
for (const key of Object.keys(sessionStorage)) {
  if (key.startsWith('oidc.')) sessionStorage.removeItem(key)
}

void store.init(localStorage.getItem('motion_last_project') ?? undefined).then(() => {
  projectManager.setCurrentProject(store.projectId)
  renderState(store.getState())
  void pictoModal.load()
  void narration.reload(store.projectId)
  initLevelIndicator(stageEl)

  if (localStorage.getItem('motion_welcome_dismissed') === 'true') {
    void initCamera()
    return
  }

  // Primera vez: una bienvenida corta, y la cámara se pide al pulsar «Empezar»
  const welcome = $<HTMLDialogElement>('welcomeDialog')
  welcome.addEventListener('close', () => {
    localStorage.setItem('motion_welcome_dismissed', 'true')
    void initCamera()
  }, { once: true })
  $('welcomeStart').addEventListener('click', () => welcome.close())
  welcome.showModal()
})
