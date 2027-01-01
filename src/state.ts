/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { persistProject, loadProject, DEFAULT_PROJECT_ID } from './storage'
import { clampPlaybackPosition, getFrameIndexAtTime, getFrameStartMs, syncFrameDurations } from './timing'
import type { FrameData, ProjectSettings, ProjectState } from './types'

type Listener = (state: ProjectState) => void

export const DEFAULT_SETTINGS: ProjectSettings = {
  fps: 6,
  invertCapture: false,
  mirrorPreview: false,
  onionEnabled: true,
  onionOpacity: 0.32,
  gridEnabled: false,
  zoom: 1,
  exportResolution: 'original',
  loopPlayback: true,
  uiMode: 'advanced',
  motionGuide: {
    enabled: false,
    startFrame: 0,
    durationFrames: 12,
    easing: 'ease-in-out',
    p0: { x: 0.2, y: 0.8 },
    p1: { x: 0.2, y: 0.2 },
    p2: { x: 0.8, y: 0.2 },
    p3: { x: 0.8, y: 0.8 }
  }
}

const defaultSettings: ProjectSettings = { ...DEFAULT_SETTINGS }

export class Store {
  private state: ProjectState
  private listeners: Set<Listener> = new Set()
  // El historial guarda la lista de fotos de cada paso, con las fotos en
  // memoria: deshacer nunca depende de lo que haya en la base de datos.
  // Los ajustes (ritmo, rejilla…) no forman parte del historial.
  private undoStack: FrameData[][] = []
  private redoStack: FrameData[][] = []
  private maxHistory = 20
  private saveTimeout: number | null = null
  private changeCount = 0
  // Fotos cuya URL de vista previa sigue viva: las de la pantalla y las del historial
  private liveFrames = new Map<string, FrameData>()

  // Aviso para la interfaz cuando el guardado falla (por ejemplo, sin espacio)
  onSaveError: ((error: unknown) => void) | null = null
  private _projectId: string = DEFAULT_PROJECT_ID
  private _projectName: string = 'Sin título'

  constructor() {
    this.state = {
      frames: [],
      settings: { ...defaultSettings },
      dirty: false,
      selectedFrameId: null,
      playbackPositionMs: 0,
      timelineZoom: 1,
      isPlaying: false
    }
  }

  get projectId() { return this._projectId }
  get projectName() { return this._projectName }

  setProjectMeta(id: string, name: string) {
    this._projectId = id
    this._projectName = name
    // Para volver a abrir este proyecto la próxima vez que se entre en la app
    localStorage.setItem('motion_last_project', id)
  }

  async init(projectId = DEFAULT_PROJECT_ID) {
    let stored = await loadProject(projectId)
    if (!stored && projectId !== DEFAULT_PROJECT_ID) {
      // El proyecto recordado ya no existe: se abre el de por defecto
      projectId = DEFAULT_PROJECT_ID
      stored = await loadProject(projectId)
    }
    this._projectId = projectId
    if (stored) {
      this.state.frames = syncFrameDurations(stored.frames, { ...defaultSettings, ...stored.settings })
      this.state.settings = { ...defaultSettings, ...stored.settings }
      this._projectName = stored.name ?? 'Sin título'
      this.syncSelection()
      this.notify()
    }

    const storedDefaults = localStorage.getItem('motion_defaults')
    if (storedDefaults) {
      try {
        const defaults = JSON.parse(storedDefaults)
        if (!stored) {
          this.state.settings = { ...this.state.settings, ...defaults }
          syncFrameDurations(this.state.frames, this.state.settings)
          this.syncSelection()
          this.notify()
        }
      } catch (error) {
        console.warn('Failed to load defaults', error)
      }
    }
  }

  getState() {
    return this.state
  }

  subscribe(listener: Listener) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  addFrame(frame: FrameData) {
    this.pushHistory()
    frame.durationMs = Math.round(1000 / Math.max(1, this.state.settings.fps))
    this.state.frames.push(frame)
    this.state.selectedFrameId = frame.id
    this.state.playbackPositionMs = getFrameStartMs(this.state.frames.length - 1, this.state.settings)
    this.state.dirty = true
    this.notify()
  }

  removeFrame(id: string) {
    const index = this.state.frames.findIndex((frame) => frame.id === id)
    if (index === -1) return

    this.pushHistory()
    this.state.frames.splice(index, 1)
    this.state.dirty = true
    this.syncSelection(index)
    this.notify()
  }

  moveFrame(fromId: string, toId: string) {
    if (fromId === toId) return

    const fromIndex = this.state.frames.findIndex((frame) => frame.id === fromId)
    const toIndex = this.state.frames.findIndex((frame) => frame.id === toId)

    if (fromIndex === -1 || toIndex === -1) return

    this.pushHistory()
    const [moved] = this.state.frames.splice(fromIndex, 1)
    this.state.frames.splice(toIndex, 0, moved)
    this.state.dirty = true
    this.syncSelection()
    this.notify()
  }

  updateSettings(patch: Partial<ProjectSettings>) {
    this.state.settings = { ...this.state.settings, ...patch }
    syncFrameDurations(this.state.frames, this.state.settings)
    this.state.dirty = true
    this.syncSelection()
    this.notify()
  }

  setFrames(frames: FrameData[]) {
    this.pushHistory()
    this.state.frames = syncFrameDurations(frames, this.state.settings)
    this.state.dirty = true
    this.syncSelection()
    this.notify()
  }

  setProject(frames: FrameData[], settings: ProjectSettings, resetHistory = false) {
    if (resetHistory) {
      this.undoStack = []
      this.redoStack = []
    } else {
      this.pushHistory()
    }

    this.state.settings = { ...DEFAULT_SETTINGS, ...settings }
    this.state.frames = syncFrameDurations(frames, this.state.settings)
    this.state.dirty = true
    this.syncSelection()
    this.notify()
  }

  resetProject() {
    this.state.selectedFrameId = null
    this.state.playbackPositionMs = 0
    this.state.timelineZoom = 1
    this.state.isPlaying = false
    this.setProject([], { ...DEFAULT_SETTINGS }, true)
  }

  async duplicateFrame(id: string) {
    const index = this.state.frames.findIndex((frame) => frame.id === id)
    if (index === -1) return

    this.pushHistory()
    const original = this.state.frames[index]
    const cloneBlob = new Blob([await original.blob.arrayBuffer()], { type: original.blob.type })
    const objectUrl = URL.createObjectURL(cloneBlob)
    const newFrame: FrameData = {
      ...original,
      id: Math.random().toString(36).slice(2, 9),
      createdAt: Date.now(),
      durationMs: Math.round(1000 / Math.max(1, this.state.settings.fps)),
      blob: cloneBlob,
      objectUrl
    }

    this.state.frames.splice(index + 1, 0, newFrame)
    this.state.selectedFrameId = newFrame.id
    this.state.playbackPositionMs = getFrameStartMs(index + 1, this.state.settings)
    this.state.dirty = true
    this.notify()
  }

  get canUndo() {
    return this.undoStack.length > 0
  }

  get canRedo() {
    return this.redoStack.length > 0
  }

  async undo() {
    const previous = this.undoStack.pop()
    if (!previous) return
    this.redoStack.push([...this.state.frames])
    this.restoreFrames(previous)
  }

  async redo() {
    const next = this.redoStack.pop()
    if (!next) return
    this.undoStack.push([...this.state.frames])
    this.restoreFrames(next)
  }

  // Guarda ya, sin esperar al autoguardado. Para cambiar de proyecto o
  // cuando la app pasa a segundo plano.
  async flush() {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout)
      this.saveTimeout = null
    }
    if (this.state.dirty) await this.save()
  }

  selectFrame(id: string | null, syncPlayback = true) {
    if (id && !this.state.frames.some((frame) => frame.id === id)) return
    this.state.selectedFrameId = id

    if (syncPlayback) {
      const index = id ? this.state.frames.findIndex((frame) => frame.id === id) : -1
      this.state.playbackPositionMs = index >= 0 ? getFrameStartMs(index, this.state.settings) : 0
    }

    this.notifyWithoutSave()
  }

  moveSelection(step: number) {
    if (!this.state.frames.length) return
    const currentIndex = this.state.selectedFrameId
      ? this.state.frames.findIndex((frame) => frame.id === this.state.selectedFrameId)
      : 0
    const safeIndex = Math.min(this.state.frames.length - 1, Math.max(0, currentIndex + step))
    const next = this.state.frames[safeIndex]
    this.selectFrame(next?.id || null)
  }

  setPlaybackPosition(positionMs: number, syncSelection = true) {
    this.state.playbackPositionMs = clampPlaybackPosition(positionMs, this.state.frames.length, this.state.settings)

    if (syncSelection && this.state.frames.length > 0) {
      const index = getFrameIndexAtTime(this.state.frames.length, this.state.settings, this.state.playbackPositionMs)
      this.state.selectedFrameId = this.state.frames[index]?.id || null
    }

    this.notifyWithoutSave()
  }

  setTimelineZoom(zoom: number) {
    this.state.timelineZoom = Math.min(2.4, Math.max(0.75, zoom))
    this.notifyWithoutSave()
  }

  setPlaying(isPlaying: boolean) {
    this.state.isPlaying = isPlaying
    this.notifyWithoutSave()
  }

  private notify() {
    this.changeCount += 1
    this.collectUnusedFrames()
    this.listeners.forEach((listener) => listener(this.state))
    this.scheduleSave()
  }

  private notifyWithoutSave() {
    this.listeners.forEach((listener) => listener(this.state))
  }

  private pushHistory() {
    this.undoStack.push([...this.state.frames])
    if (this.undoStack.length > this.maxHistory) {
      this.undoStack.shift()
    }
    this.redoStack = []
  }

  private restoreFrames(frames: FrameData[]) {
    this.state.frames = syncFrameDurations([...frames], this.state.settings)
    this.state.dirty = true
    this.syncSelection()
    this.notify()
  }

  private scheduleSave() {
    if (this.saveTimeout) clearTimeout(this.saveTimeout)

    this.saveTimeout = window.setTimeout(() => {
      this.saveTimeout = null
      void this.save()
    }, 1000)
  }

  private async save() {
    const savedChange = this.changeCount
    try {
      await persistProject(this.state.frames, this.state.settings, this._projectId, this._projectName)
    } catch (error) {
      // Sigue marcado como pendiente: se reintenta con el siguiente cambio
      console.error('No se pudo guardar el proyecto', error)
      this.onSaveError?.(error)
      return
    }

    // Si ha habido cambios mientras se guardaba, aún queda trabajo por guardar
    if (savedChange === this.changeCount) {
      this.state.dirty = false
      this.notifyWithoutSave()
    }
  }

  private syncSelection(preferredIndex?: number) {
    if (this.state.frames.length === 0) {
      this.state.selectedFrameId = null
      this.state.playbackPositionMs = 0
      return
    }

    const currentIndex = this.state.selectedFrameId
      ? this.state.frames.findIndex((frame) => frame.id === this.state.selectedFrameId)
      : -1

    const fallbackIndex = typeof preferredIndex === 'number'
      ? Math.min(this.state.frames.length - 1, Math.max(0, preferredIndex))
      : this.state.frames.length - 1

    const nextIndex = currentIndex >= 0 ? currentIndex : fallbackIndex
    const nextFrame = this.state.frames[nextIndex] || this.state.frames[this.state.frames.length - 1]

    this.state.selectedFrameId = nextFrame?.id || null
    this.state.playbackPositionMs = nextFrame
      ? getFrameStartMs(this.state.frames.findIndex((frame) => frame.id === nextFrame.id), this.state.settings)
      : 0
  }

  // Libera la vista previa de las fotos que ya no están ni en pantalla ni
  // en el historial. Mientras se puedan recuperar con deshacer, siguen vivas.
  private collectUnusedFrames() {
    const inUse = new Set<string>()
    for (const frames of [this.state.frames, ...this.undoStack, ...this.redoStack]) {
      for (const frame of frames) {
        inUse.add(frame.id)
        this.liveFrames.set(frame.id, frame)
      }
    }

    for (const [id, frame] of this.liveFrames) {
      if (inUse.has(id)) continue
      this.liveFrames.delete(id)
      try {
        URL.revokeObjectURL(frame.objectUrl)
      } catch (error) {
        console.warn('No se pudo liberar el recurso del fotograma', id, error)
      }
    }
  }
}

export const store = new Store()
