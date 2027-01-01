/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Hacer una foto con la cámara (con lo que haya preparado para pegar
// encima) y hacer fotos solas cada cierto tiempo.

import type { CameraManager } from './camera'
import { playShutterSound, showCaptureCounter, showCaptureFlash, showCountdown, vibrateOnCapture } from './feedback'
import type { OverlayManager } from './overlays'
import type { Store } from './state'
import type { AutoCaptureIntervalSeconds, FrameData } from './types'

export interface CaptureDeps {
  store: Store
  camera: CameraManager
  overlays: OverlayManager
  captureButton: HTMLButtonElement
  canCapture: () => boolean
  beforeCapture: () => void
  // Cuenta atrás 3, 2, 1 antes de la foto (se elige en «Más herramientas»)
  useCountdown: () => boolean
  onCaptured: (frame: FrameData) => void
}

export function createCapture(deps: CaptureDeps) {
  let countdownActive = false

  return async function captureFrame(opts: { withCountdown?: boolean } = {}) {
    const { store, camera, overlays, captureButton } = deps
    if (!deps.canCapture()) return
    if (countdownActive) return
    deps.beforeCapture()

    if (deps.useCountdown() && opts.withCountdown) {
      countdownActive = true
      captureButton.disabled = true
      await showCountdown()
      captureButton.disabled = false
      countdownActive = false
    }

    const canvas = document.createElement('canvas')
    const settings = store.getState().settings
    const blob = await camera.capture(canvas, {
      invert: settings.invertCapture,
      mirror: settings.mirrorPreview,
      zoom: settings.zoom
    })

    if (!blob) return

    const pending = overlays.popOverlaysForCapture()
    let finalBlob = blob

    if (pending.length > 0) {
      const tempCanvas = document.createElement('canvas')
      tempCanvas.width = canvas.width
      tempCanvas.height = canvas.height
      const ctx = tempCanvas.getContext('2d')!

      const image = await createImageBitmap(blob)
      ctx.drawImage(image, 0, 0)
      image.close()

      await overlays.paintOverlays(ctx, pending, tempCanvas.width, tempCanvas.height)
      finalBlob = await new Promise<Blob>((resolve, reject) => {
        tempCanvas.toBlob((value) => {
          if (!value) return reject(new Error('Failed to create blob'))
          resolve(value)
        }, 'image/png', 0.92)
      })
    }

    const frame: FrameData = {
      id: Math.random().toString(36).slice(2, 9),
      source: 'camera',
      durationMs: Math.round(1000 / settings.fps),
      width: canvas.width,
      height: canvas.height,
      createdAt: Date.now(),
      blob: finalBlob,
      objectUrl: URL.createObjectURL(finalBlob)
    }

    store.addFrame(frame)
    showCaptureFlash()
    vibrateOnCapture()
    playShutterSound()
    showCaptureCounter(store.getState().frames.length)

    deps.onCaptured(frame)
  }
}

// Foto automática: una foto cada N segundos hasta que se pare
export class AutoCapture {
  active: AutoCaptureIntervalSeconds | null = null

  private capture: () => void
  private onChange: (interval: AutoCaptureIntervalSeconds | null, remaining: number) => void
  private timer: ReturnType<typeof setInterval> | null = null
  private countdown: ReturnType<typeof setInterval> | null = null

  constructor(capture: () => void, onChange: (interval: AutoCaptureIntervalSeconds | null, remaining: number) => void) {
    this.capture = capture
    this.onChange = onChange
  }

  start(interval: AutoCaptureIntervalSeconds) {
    this.stop()
    this.active = interval
    let remaining: number = interval
    this.onChange(interval, remaining)

    this.countdown = setInterval(() => {
      remaining -= 1
      if (remaining <= 0) remaining = interval
      this.onChange(interval, remaining)
    }, 1000)

    this.timer = setInterval(() => {
      this.capture()
      remaining = interval
      this.onChange(interval, remaining)
    }, interval * 1000)
  }

  stop() {
    if (this.timer) clearInterval(this.timer)
    if (this.countdown) clearInterval(this.countdown)
    this.timer = null
    this.countdown = null
    this.active = null
    this.onChange(null, 0)
  }
}
