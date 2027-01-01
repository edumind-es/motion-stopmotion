/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Sacar la animación como vídeo o como GIF.
//
// El vídeo se hace en MP4 (H.264), que es lo que abre cualquier tableta,
// teléfono u ordenador, codificando foto a foto: cada foto dura exactamente
// lo que debe y no hay que esperar a que «se reproduzca» para grabarla.
// Si el navegador no puede, se graba la pantalla en WebM como antes.

import { GIFEncoder, applyPalette, quantize } from 'gifenc'
import { ArrayBufferTarget, Muxer } from 'mp4-muxer'
import { exportWebM, resolveOutputSize } from './exporters'
import type { ExportResolution, FrameData } from './types'

export interface VideoExportOptions {
  frames: FrameData[]
  fps: number
  resolution: ExportResolution
  // Narración del proyecto, si la hay
  audio?: Blob
  onProgress?: (current: number, total: number) => void
  signal?: AbortSignal
}

export interface VideoExportResult {
  blob: Blob
  extension: 'mp4' | 'webm'
  withAudio: boolean
}

export interface GifExportOptions {
  frames: FrameData[]
  fps: number
  maxWidth?: number
  onProgress?: (current: number, total: number) => void
  signal?: AbortSignal
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

export function isAbortError(error: unknown) {
  return error instanceof DOMException && error.name === 'AbortError'
}

function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw new DOMException('Exportación cancelada', 'AbortError')
}

// Dibuja la foto entera, centrada y sin deformar; lo que sobre queda en negro
async function drawFrame(ctx: CanvasRenderingContext2D, frame: FrameData, width: number, height: number) {
  const bitmap = await createImageBitmap(frame.blob)
  const scale = Math.min(width / bitmap.width, height / bitmap.height)
  const drawWidth = bitmap.width * scale
  const drawHeight = bitmap.height * scale
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(bitmap, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight)
  bitmap.close()
}

async function pickAvcCodec(width: number, height: number, fps: number): Promise<string | null> {
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42001f']) {
    try {
      const support = await VideoEncoder.isConfigSupported({ codec, width, height, framerate: fps })
      if (support.supported) return codec
    } catch {
      // Se prueba el siguiente
    }
  }
  return null
}

interface PreparedAudio {
  codec: 'aac' | 'opus'
  encoderCodec: string
  sampleRate: number
  channels: number
  // Un Float32Array por canal, recortado a la duración del vídeo
  planes: Float32Array[]
}

// Decodifica la narración y elige cómo meterla en el MP4. Devuelve null si
// este navegador no puede codificar audio: entonces se usa el otro camino.
async function prepareAudio(audio: Blob, videoDurationS: number): Promise<PreparedAudio | null> {
  if (typeof AudioEncoder === 'undefined') return null

  const context = new AudioContext()
  let buffer: AudioBuffer
  try {
    buffer = await context.decodeAudioData(await audio.arrayBuffer())
  } finally {
    void context.close()
  }

  const channels = Math.min(2, buffer.numberOfChannels)
  const sampleRate = buffer.sampleRate
  const candidates = [
    { codec: 'aac' as const, encoderCodec: 'mp4a.40.2' },
    { codec: 'opus' as const, encoderCodec: 'opus' }
  ]

  for (const candidate of candidates) {
    try {
      const support = await AudioEncoder.isConfigSupported({ codec: candidate.encoderCodec, sampleRate, numberOfChannels: channels, bitrate: 96_000 })
      if (!support.supported) continue
      // La narración no alarga el vídeo: se corta donde acaba la animación
      const samples = Math.min(buffer.length, Math.floor(videoDurationS * sampleRate))
      const planes = Array.from({ length: channels }, (_, channel) => buffer.getChannelData(channel).slice(0, samples))
      return { ...candidate, sampleRate, channels, planes }
    } catch {
      // Se prueba el siguiente
    }
  }
  return null
}

async function encodeAudio(muxer: Muxer<ArrayBufferTarget>, audio: PreparedAudio, signal?: AbortSignal) {
  let encoderError: unknown = null
  const encoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (error) => { encoderError = error }
  })
  encoder.configure({ codec: audio.encoderCodec, sampleRate: audio.sampleRate, numberOfChannels: audio.channels, bitrate: 96_000 })

  try {
    const total = audio.planes[0].length
    const chunkSize = 4096
    for (let offset = 0; offset < total; offset += chunkSize) {
      throwIfAborted(signal)
      if (encoderError) throw encoderError
      const frames = Math.min(chunkSize, total - offset)
      // Formato «planar»: primero todas las muestras de un canal y luego las del otro
      const data = new Float32Array(frames * audio.channels)
      audio.planes.forEach((plane, channel) => data.set(plane.subarray(offset, offset + frames), channel * frames))
      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: audio.sampleRate,
        numberOfFrames: frames,
        numberOfChannels: audio.channels,
        timestamp: Math.round((offset / audio.sampleRate) * 1_000_000),
        data
      })
      encoder.encode(audioData)
      audioData.close()
      if (encoder.encodeQueueSize > 8) await wait(2)
    }
    await encoder.flush()
    if (encoderError) throw encoderError
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

async function exportMp4(options: VideoExportOptions): Promise<VideoExportResult | null> {
  const { frames, fps, onProgress, signal } = options
  const size = resolveOutputSize(frames[0], options.resolution)
  // H.264 solo admite medidas pares
  const width = Math.max(2, size.width & ~1)
  const height = Math.max(2, size.height & ~1)

  const codec = await pickAvcCodec(width, height, fps)
  if (!codec) return null

  const frameDurationUs = 1_000_000 / fps
  const audio = options.audio ? await prepareAudio(options.audio, frames.length / fps) : null
  // Hay narración pero este navegador no sabe meterla en el MP4
  if (options.audio && !audio) return null

  const muxer = new Muxer({
    target: new ArrayBufferTarget(),
    video: { codec: 'avc', width, height },
    audio: audio ? { codec: audio.codec, sampleRate: audio.sampleRate, numberOfChannels: audio.channels } : undefined,
    fastStart: 'in-memory'
  })

  let encoderError: unknown = null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => { encoderError = error }
  })
  encoder.configure({ codec, width, height, bitrate: 8_000_000, framerate: fps })

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  // Un fotograma clave por segundo, para poder saltar por el vídeo
  const keyFrameEvery = Math.max(1, Math.round(fps))

  try {
    for (let index = 0; index < frames.length; index += 1) {
      throwIfAborted(signal)
      if (encoderError) throw encoderError

      await drawFrame(ctx, frames[index], width, height)
      const videoFrame = new VideoFrame(canvas, {
        timestamp: Math.round(index * frameDurationUs),
        duration: Math.round(frameDurationUs)
      })
      encoder.encode(videoFrame, { keyFrame: index % keyFrameEvery === 0 })
      videoFrame.close()

      // No se acumulan fotos sin codificar: se espera a que el codificador avance
      while (encoder.encodeQueueSize > 4) {
        throwIfAborted(signal)
        await wait(5)
      }
      onProgress?.(index + 1, frames.length)
    }

    await encoder.flush()
    if (encoderError) throw encoderError
    if (audio) await encodeAudio(muxer, audio, signal)

    muxer.finalize()
    return { blob: new Blob([muxer.target.buffer], { type: 'video/mp4' }), extension: 'mp4', withAudio: audio !== null }
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}

/** Vídeo de la animación: MP4 si el navegador puede; si no, WebM grabado en tiempo real. */
export async function exportVideo(options: VideoExportOptions): Promise<VideoExportResult> {
  if (!options.frames.length) throw new Error('No hay fotogramas para exportar')

  if (typeof VideoEncoder !== 'undefined') {
    try {
      const result = await exportMp4(options)
      if (result) return result
    } catch (error) {
      if (isAbortError(error)) throw error
      console.warn('No se pudo hacer el MP4; se graba en tiempo real:', error)
    }
  }

  const blob = await exportWebM({
    frames: options.frames,
    fps: options.fps,
    resolution: options.resolution,
    audioBlob: options.audio,
    onProgress: options.onProgress,
    signal: options.signal
  })
  return { blob, extension: blob.type.includes('mp4') ? 'mp4' : 'webm', withAudio: Boolean(options.audio) }
}

/** Animación en GIF: sin sonido y más pequeña, para pegar en documentos o páginas. */
export async function exportGif(options: GifExportOptions): Promise<Blob> {
  const { frames, fps, maxWidth = 640, onProgress, signal } = options
  if (!frames.length) throw new Error('No hay fotogramas para exportar')

  const first = frames[0]
  const scale = Math.min(1, maxWidth / first.width)
  const width = Math.max(2, Math.round(first.width * scale))
  const height = Math.max(2, Math.round(first.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const gif = GIFEncoder()
  // El GIF mide el tiempo en centésimas de segundo
  const delay = Math.max(20, Math.round(1000 / fps / 10) * 10)

  for (let index = 0; index < frames.length; index += 1) {
    throwIfAborted(signal)
    await drawFrame(ctx, frames[index], width, height)
    const { data } = ctx.getImageData(0, 0, width, height)
    const palette = quantize(data, 256)
    gif.writeFrame(applyPalette(data, palette), width, height, { palette, delay })
    onProgress?.(index + 1, frames.length)
    // Se cede el turno para que la pantalla siga respondiendo
    await wait(0)
  }

  gif.finish()
  return new Blob([gif.bytes()], { type: 'image/gif' })
}
