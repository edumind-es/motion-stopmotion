/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { downloadName } from './filenames'
import { t } from './i18n'
import type { ExportResolution, FrameData, FrameSource, ProjectSettings } from './types'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
// Safari no graba WebM: su grabador solo ofrece MP4
const mimeCandidates = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4']

const MAX_IMPORT_FILE_SIZE_BYTES = 120 * 1024 * 1024
const MAX_IMPORT_FRAME_COUNT = 1500
const MAX_IMPORT_DIMENSION = 8192

function pickMime() {
  const supported = mimeCandidates.find((candidate) => {
    if (typeof MediaRecorder === 'undefined') return false
    return MediaRecorder.isTypeSupported(candidate)
  })
  return supported || 'video/webm'
}

function sanitizeFrameRecord(frame: Record<string, unknown>) {
  const source: FrameSource = frame.source === 'picto' ? 'picto' : 'camera'
  if (typeof frame.id !== 'string' || typeof frame.dataUrl !== 'string') {
    throw new Error(t('error.import.frame'))
  }

  const width = Number(frame.width)
  const height = Number(frame.height)
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error(t('error.import.dimensions'))
  }

  if (width > MAX_IMPORT_DIMENSION || height > MAX_IMPORT_DIMENSION) {
    throw new Error(t('error.import.tooLarge'))
  }

  return {
    id: frame.id,
    source,
    label: typeof frame.label === 'string' ? frame.label : undefined,
    durationMs: Number(frame.durationMs) > 0 ? Number(frame.durationMs) : 1000 / 6,
    width,
    height,
    createdAt: Number(frame.createdAt) > 0 ? Number(frame.createdAt) : Date.now(),
    dataUrl: frame.dataUrl
  }
}

function ensureImportFrameCount(frameCount: number) {
  if (frameCount > MAX_IMPORT_FRAME_COUNT) {
    throw new Error(t('error.import.tooMany', { max: MAX_IMPORT_FRAME_COUNT }))
  }
}

function getResolutionBounds(resolution: ExportResolution) {
  switch (resolution) {
    case '720p':
      return { width: 1280, height: 720 }
    case '1080p':
      return { width: 1920, height: 1080 }
    default:
      return null
  }
}

export function resolveOutputSize(frame: Pick<FrameData, 'width' | 'height'>, resolution: ExportResolution) {
  const bounds = getResolutionBounds(resolution)
  if (!bounds) {
    return { width: frame.width, height: frame.height }
  }

  const ratio = Math.min(bounds.width / frame.width, bounds.height / frame.height)
  return {
    width: Math.max(1, Math.round(frame.width * ratio)),
    height: Math.max(1, Math.round(frame.height * ratio))
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

// Se decodifica a mano en vez de con fetch(dataUrl): no depende de la red ni
// de la política de seguridad de contenidos de quien sirva la app.
function dataUrlToBlob(dataUrl: string) {
  // El tipo puede llevar parámetros, como «audio/webm;codecs=opus»
  const match = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(dataUrl)
  if (!match) throw new Error(t('error.import.unreadable'))
  const [, type, isBase64, data] = match
  const binary = isBase64 ? atob(data) : decodeURIComponent(data)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  return new Blob([bytes], { type: type || 'application/octet-stream' })
}

async function frameToBitmap(frame: FrameData) {
  return await createImageBitmap(frame.blob)
}

async function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality = 0.92) {
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) return reject(new Error('No se pudo renderizar el lienzo'))
      resolve(blob)
    }, type, quality)
  })
}

async function renderFrameToCanvas(frame: FrameData, canvas: HTMLCanvasElement, resolution: ExportResolution) {
  const ctx = canvas.getContext('2d')!
  const { width, height } = resolveOutputSize(frame, resolution)
  canvas.width = width
  canvas.height = height

  const bitmap = await frameToBitmap(frame)
  ctx.clearRect(0, 0, width, height)
  ctx.drawImage(bitmap, 0, 0, width, height)
  bitmap.close()
}

export function getImportValidationConfig() {
  return {
    maxFileSizeBytes: MAX_IMPORT_FILE_SIZE_BYTES,
    maxFrameCount: MAX_IMPORT_FRAME_COUNT,
    maxDimension: MAX_IMPORT_DIMENSION
  }
}

export function validateImportFile(file: File) {
  if (!file.name.toLowerCase().endsWith('.json') && !file.name.toLowerCase().endsWith('.ndjson')) {
    throw new Error(t('error.import.type'))
  }

  if (file.size > MAX_IMPORT_FILE_SIZE_BYTES) {
    throw new Error(t('error.import.size'))
  }
}

export async function exportWebM(options: {
  frames: FrameData[]
  fps: number
  resolution: ExportResolution
  audioBlob?: Blob          // pista de narración opcional — se mezcla en el WebM
  onProgress?: (current: number, total: number) => void
  signal?: AbortSignal
}): Promise<Blob> {
  const { frames, fps, resolution, audioBlob, onProgress, signal } = options
  if (!frames.length) throw new Error('No hay fotogramas para exportar')

  const first = frames[0]
  const { width, height } = resolveOutputSize(first, resolution)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height

  const ctx = canvas.getContext('2d')!
  const mimeType = pickMime()
  const videoStream = canvas.captureStream(fps)

  // Mezcla de audio: si hay narración la incluimos en el mismo MediaRecorder
  let audioCtx: AudioContext | null = null
  let audioSource: AudioBufferSourceNode | null = null
  let combinedStream: MediaStream = videoStream

  if (audioBlob && audioBlob.size > 0) {
    try {
      audioCtx = new AudioContext()
      const audioBuffer = await audioCtx.decodeAudioData(await audioBlob.arrayBuffer())
      audioSource = audioCtx.createBufferSource()
      audioSource.buffer = audioBuffer
      const destination = audioCtx.createMediaStreamDestination()
      audioSource.connect(destination)
      // Mezclar pistas de vídeo + audio en un único MediaStream
      combinedStream = new MediaStream([
        ...videoStream.getVideoTracks(),
        ...destination.stream.getAudioTracks()
      ])
    } catch (e) {
      console.warn('No se pudo preparar el audio para el WebM, exportando solo vídeo:', e)
      audioCtx?.close()
      audioCtx = null
      audioSource = null
      combinedStream = videoStream
    }
  }

  const recorder = new MediaRecorder(combinedStream, { mimeType })
  const chunks: Blob[] = []

  recorder.ondataavailable = (event) => {
    if (event.data && event.data.size > 0) chunks.push(event.data)
  }

  const stopped = new Promise<void>((resolve, reject) => {
    recorder.onstop = () => resolve()
    recorder.onerror = (event) => reject(event.error)
  })

  recorder.start()
  // Iniciar audio en sincronía con el comienzo del vídeo
  audioSource?.start(0)

  for (let index = 0; index < frames.length; index += 1) {
    if (signal?.aborted) {
      recorder.stop()
      audioSource?.stop()
      audioCtx?.close().catch(() => {})
      throw new DOMException('Exportación cancelada', 'AbortError')
    }
    const frame = frames[index]
    if (!frame.blob || frame.blob.size === 0) {
      console.warn(`Skipping empty frame ${index} (${frame.id})`)
      continue
    }

    try {
      const bitmap = await frameToBitmap(frame)
      ctx.clearRect(0, 0, width, height)
      ctx.drawImage(bitmap, 0, 0, width, height)
      bitmap.close()
    } catch (error) {
      console.error(`Error drawing frame ${index}`, error)
    }

    onProgress?.(index + 1, frames.length)
    await wait(Math.max(40, Math.round(1000 / fps)))
  }

  recorder.requestData()
  recorder.stop()
  audioSource?.stop()
  await stopped

  // Liberar AudioContext
  audioCtx?.close().catch(() => {})

  return new Blob(chunks, { type: mimeType })
}

export async function exportFramesZip(options: {
  frames: FrameData[]
  resolution: ExportResolution
  imageFormat?: 'png' | 'jpeg'
  onProgress?: (current: number, total: number) => void
}) {
  const { frames, resolution, imageFormat = 'png', onProgress } = options
  if (!frames.length) throw new Error('No hay fotogramas para exportar')

  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const canvas = document.createElement('canvas')
  const mimeType = imageFormat === 'jpeg' ? 'image/jpeg' : 'image/png'
  const extension = imageFormat === 'jpeg' ? 'jpg' : 'png'

  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index]
    await renderFrameToCanvas(frame, canvas, resolution)
    const blob = await canvasToBlob(canvas, mimeType, 0.92)
    zip.file(`frame-${String(index + 1).padStart(4, '0')}.${extension}`, blob)
    onProgress?.(index + 1, frames.length)
  }

  return await zip.generateAsync({ type: 'blob' })
}

export interface ProjectAudio {
  blob: Blob
  durationMs: number
}

export interface ProjectFileContent {
  frames: FrameData[]
  settings: ProjectSettings
  // Nombre del proyecto y narración: solo los traen los archivos de la versión 3
  name?: string
  audio?: ProjectAudio
}

// Archivo de proyecto: todo lo necesario para abrirlo en otro dispositivo
// (fotos, ajustes, nombre y narración), en un único JSON.
export async function buildProjectFile(project: ProjectFileContent) {
  const payload = {
    app: 'motion-edumind',
    version: 3,
    exportedAt: new Date().toISOString(),
    name: project.name,
    frames: await Promise.all(
      project.frames.map(async (frame) => ({
        id: frame.id,
        source: frame.source,
        label: frame.label,
        durationMs: frame.durationMs,
        width: frame.width,
        height: frame.height,
        createdAt: frame.createdAt,
        dataUrl: await blobToDataUrl(frame.blob)
      }))
    ),
    settings: project.settings,
    audio: project.audio
      ? { durationMs: project.audio.durationMs, dataUrl: await blobToDataUrl(project.audio.blob) }
      : undefined
  }

  return new Blob([JSON.stringify(payload)], { type: 'application/json' })
}

export async function exportProjectJson(project: ProjectFileContent) {
  downloadBlob(await buildProjectFile(project), downloadName(project.name, 'json'))
}

function readAudio(raw: unknown): ProjectAudio | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { dataUrl, durationMs } = raw as Record<string, unknown>
  if (typeof dataUrl !== 'string') return undefined
  return { blob: dataUrlToBlob(dataUrl), durationMs: Number(durationMs) > 0 ? Number(durationMs) : 0 }
}

export async function importProjectJson(file: File): Promise<ProjectFileContent> {
  validateImportFile(file)
  const text = await file.text()
  const payload = JSON.parse(text)

  if (!payload.frames || !Array.isArray(payload.frames)) {
    throw new Error(t('error.import.invalid'))
  }

  ensureImportFrameCount(payload.frames.length)

  const frames: FrameData[] = []
  for (const rawFrame of payload.frames) {
    const frame = sanitizeFrameRecord(rawFrame as Record<string, unknown>)
    const blob = dataUrlToBlob(frame.dataUrl)
    frames.push({
      id: frame.id,
      source: frame.source,
      label: frame.label,
      durationMs: frame.durationMs,
      width: frame.width,
      height: frame.height,
      createdAt: frame.createdAt,
      blob,
      objectUrl: URL.createObjectURL(blob)
    })
  }

  return {
    frames,
    settings: payload.settings as ProjectSettings,
    name: typeof payload.name === 'string' && payload.name.trim() ? payload.name.trim().slice(0, 60) : undefined,
    audio: readAudio(payload.audio)
  }
}

// Formato antiguo: ya no se exporta, pero se siguen pudiendo abrir sus archivos.
export async function importProjectNdjson(file: File): Promise<ProjectFileContent> {
  validateImportFile(file)
  const text = await file.text()
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const frameLines = lines.slice(0, -1)
  const metaLine = lines.at(-1)
  ensureImportFrameCount(frameLines.length)

  const settingsJson = metaLine ? JSON.parse(metaLine) : { settings: undefined }
  const frames: FrameData[] = []

  for (const line of frameLines) {
    const frame = sanitizeFrameRecord(JSON.parse(line) as Record<string, unknown>)
    const blob = dataUrlToBlob(frame.dataUrl)
    frames.push({
      id: frame.id,
      source: frame.source,
      label: frame.label,
      durationMs: frame.durationMs,
      width: frame.width,
      height: frame.height,
      createdAt: frame.createdAt,
      blob,
      objectUrl: URL.createObjectURL(blob)
    })
  }

  return {
    frames,
    settings: settingsJson.settings as ProjectSettings
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}
