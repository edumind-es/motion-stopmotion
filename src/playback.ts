/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Reproducción de la animación sobre el lienzo del escenario, y vista de
// una foto concreta en grande.

import { buildTimelineMetrics, getFrameIndexAtTime, getTotalDurationMs } from './timing'
import type { Store } from './state'
import type { FrameData, ProjectSettings } from './types'

export interface PlayerDeps {
  store: Store
  video: HTMLVideoElement
  // Escenario: su atributo data-mode dice si se ve la cámara o la animación
  stage: HTMLElement
  canvas: HTMLCanvasElement
  // Informa de la foto que se está viendo mientras se reproduce
  onFrameShown: (frame: FrameData, index: number, total: number) => void
  onStopped: () => void
  // La animación vuelve a empezar (reproducción en bucle)
  onLoop: () => void
  // Dibuja lo que se ve en reposo sobre la cámara (papel cebolla, rejilla)
  drawIdle: () => Promise<void>
  drawGuide: () => void
  guideVisibleWhenIdle: () => boolean
}

export interface StopOptions {
  restoreOverlay?: boolean
  syncSelection?: boolean
  finalPositionMs?: number
}

export class Player {
  playing = false

  private deps: PlayerDeps
  private raf = 0
  private startTime = 0
  private startOffsetMs = 0
  private currentPositionMs = 0
  private renderedFrameId: string | null = null
  private drawToken = 0
  private frames: FrameData[] = []
  private metrics = buildTimelineMetrics([], { fps: 1 })
  private settings: Pick<ProjectSettings, 'fps' | 'loopPlayback'> | null = null
  private totalDurationMs = 0

  constructor(deps: PlayerDeps) {
    this.deps = deps
  }

  private async drawFrame(frame: FrameData) {
    const { canvas } = this.deps
    const token = ++this.drawToken
    if (canvas.width === 0 || canvas.height === 0) {
      canvas.width = frame.width
      canvas.height = frame.height
    }

    const ctx = canvas.getContext('2d')!
    const bitmap = await createImageBitmap(frame.blob)

    // Si entretanto se ha pedido dibujar otra cosa, esta foto ya no toca
    if (token !== this.drawToken) {
      bitmap.close()
      return
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    this.deps.drawGuide()
  }

  async restoreIdle() {
    this.drawToken += 1
    const token = this.drawToken
    this.renderedFrameId = null
    await this.deps.drawIdle()
    if (token === this.drawToken && this.deps.guideVisibleWhenIdle()) {
      this.deps.drawGuide()
    }
  }

  // Muestra la foto que corresponde a un instante, sin reproducir
  preview(positionMs: number) {
    const state = this.deps.store.getState()
    if (!state.frames.length) return

    const metrics = buildTimelineMetrics(state.frames, state.settings)
    const index = getFrameIndexAtTime(state.frames.length, state.settings, positionMs)
    const metric = metrics[index]
    const frame = state.frames[index]
    if (!frame || !metric) return

    if (this.renderedFrameId !== frame.id) {
      this.renderedFrameId = frame.id
      void this.drawFrame(frame)
    }
  }

  start() {
    const { store, video, stage } = this.deps
    const state = store.getState()
    if (!state.frames.length) return

    this.frames = [...state.frames]
    this.metrics = buildTimelineMetrics(this.frames, state.settings)
    this.settings = { fps: state.settings.fps, loopPlayback: state.settings.loopPlayback }
    this.totalDurationMs = getTotalDurationMs(this.frames.length, state.settings)
    stage.dataset.mode = 'playback'
    video.style.opacity = '0'
    video.style.visibility = 'hidden'
    video.style.pointerEvents = 'none'

    // Se empieza desde la foto seleccionada
    const selected = this.metrics.find((metric) => metric.id === state.selectedFrameId)
    this.startOffsetMs = selected ? selected.startMs : state.playbackPositionMs
    this.currentPositionMs = this.startOffsetMs
    this.startTime = performance.now()
    this.renderedFrameId = null
    this.playing = true
    store.setPlaying(true)

    this.raf = requestAnimationFrame(this.run)
  }

  stop(options: StopOptions = {}) {
    const { store, video, stage } = this.deps
    if (this.raf) {
      cancelAnimationFrame(this.raf)
      this.raf = 0
    }

    const finalPositionMs = options.finalPositionMs ?? this.currentPositionMs
    const restoreOverlay = options.restoreOverlay ?? true
    const syncSelection = options.syncSelection ?? true

    this.playing = false
    this.renderedFrameId = null
    store.setPlaying(false)

    if (syncSelection && this.frames.length > 0 && this.settings) {
      store.setPlaybackPosition(finalPositionMs, true)
    }

    this.frames = []
    this.metrics = buildTimelineMetrics([], { fps: 1 })
    this.settings = null
    this.totalDurationMs = 0

    if (restoreOverlay) {
      void this.restoreIdle()
    }
    stage.dataset.mode = 'live'
    video.style.opacity = '1'
    video.style.visibility = 'visible'
    video.style.pointerEvents = ''

    this.deps.onStopped()
  }

  private run = (now: number) => {
    if (!this.playing || !this.settings || this.frames.length === 0) return

    let nextPositionMs = this.startOffsetMs + (now - this.startTime)
    if (nextPositionMs >= this.totalDurationMs) {
      if (this.settings.loopPlayback) {
        this.startTime = now
        this.startOffsetMs = 0
        nextPositionMs = 0
        this.deps.onLoop()
      } else {
        this.stop({ finalPositionMs: Math.max(0, this.totalDurationMs - 1) })
        return
      }
    }

    this.currentPositionMs = nextPositionMs
    const frameIndex = getFrameIndexAtTime(this.frames.length, this.settings, nextPositionMs)
    const metric = this.metrics[frameIndex]
    const frame = this.frames[frameIndex]

    if (frame && metric && this.renderedFrameId !== frame.id) {
      this.renderedFrameId = frame.id
      void this.drawFrame(frame)
      this.deps.onFrameShown(frame, metric.index, this.frames.length)
    }

    this.raf = requestAnimationFrame(this.run)
  }
}
