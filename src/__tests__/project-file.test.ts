/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import { buildProjectFile, importProjectJson, importProjectNdjson, resolveOutputSize } from '../exporters'
import { DEFAULT_SETTINGS } from '../state'
import { bytesDe, crearFotograma } from './helpers'

async function comoArchivo(blob: Blob, nombre = 'proyecto.json') {
  return new File([await blob.arrayBuffer()], nombre, { type: 'application/json' })
}

describe('archivo de proyecto', () => {
  it('lleva las fotos, los ajustes, el nombre y la narración, y vuelve igual', async () => {
    const a = crearFotograma([1, 2, 3])
    const b = crearFotograma([250, 0, 128])
    const voz = new Blob([new Uint8Array([9, 9, 8])], { type: 'audio/webm' })

    const archivo = await buildProjectFile({
      frames: [a, b],
      settings: { ...DEFAULT_SETTINGS, fps: 9 },
      name: 'El caracol',
      audio: { blob: voz, durationMs: 4200 }
    })
    const abierto = await importProjectJson(await comoArchivo(archivo))

    expect(abierto.name).toBe('El caracol')
    expect(abierto.settings.fps).toBe(9)
    expect(abierto.frames.map((f) => f.id)).toEqual([a.id, b.id])
    expect(await bytesDe(abierto.frames[1].blob)).toEqual([250, 0, 128])
    expect(abierto.frames[0].blob.type).toBe('image/jpeg')
    expect(abierto.audio!.durationMs).toBe(4200)
    expect(abierto.audio!.blob.type).toBe('audio/webm')
    expect(await bytesDe(abierto.audio!.blob)).toEqual([9, 9, 8])
  })

  it('conserva la narración tal como la graba el navegador, con el códec en el tipo', async () => {
    const voz = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/webm;codecs=opus' })
    const archivo = await buildProjectFile({
      frames: [crearFotograma()],
      settings: { ...DEFAULT_SETTINGS },
      audio: { blob: voz, durationMs: 1500 }
    })
    const abierto = await importProjectJson(await comoArchivo(archivo))

    expect(abierto.audio!.blob.type).toBe('audio/webm;codecs=opus')
    expect(await bytesDe(abierto.audio!.blob)).toEqual([1, 2, 3, 4])
  })

  it('sin narración, el archivo no inventa ninguna', async () => {
    const archivo = await buildProjectFile({ frames: [crearFotograma()], settings: { ...DEFAULT_SETTINGS }, name: 'Mudo' })
    const abierto = await importProjectJson(await comoArchivo(archivo))

    expect(abierto.audio).toBeUndefined()
  })

  it('abre los archivos JSON de versiones anteriores (sin nombre ni narración)', async () => {
    const antiguo = JSON.stringify({
      version: 2,
      exportedAt: '2026-03-01T10:00:00.000Z',
      frames: [
        { id: 'v2-1', source: 'camera', durationMs: 167, width: 640, height: 480, createdAt: 1, dataUrl: 'data:image/png;base64,AQID' }
      ],
      settings: { fps: 6 }
    })
    const abierto = await importProjectJson(new File([antiguo], 'viejo.json', { type: 'application/json' }))

    expect(abierto.frames).toHaveLength(1)
    expect(await bytesDe(abierto.frames[0].blob)).toEqual([1, 2, 3])
    expect(abierto.frames[0].blob.type).toBe('image/png')
    expect(abierto.name).toBeUndefined()
    expect(abierto.audio).toBeUndefined()
  })

  it('abre los archivos NDJSON antiguos, que ya no se exportan', async () => {
    const lineas = [
      JSON.stringify({ id: 'n-1', source: 'picto', label: 'saltar', durationMs: 167, width: 512, height: 512, createdAt: 1, dataUrl: 'data:image/png;base64,BAUG' }),
      JSON.stringify({ settings: { fps: 4 }, version: 2 })
    ].join('\n')
    const abierto = await importProjectNdjson(new File([lineas], 'viejo.ndjson', { type: 'application/x-ndjson' }))

    expect(abierto.frames[0]).toMatchObject({ id: 'n-1', source: 'picto', label: 'saltar' })
    expect(await bytesDe(abierto.frames[0].blob)).toEqual([4, 5, 6])
    expect(abierto.settings.fps).toBe(4)
  })

  it('rechaza un archivo que no es un proyecto', async () => {
    await expect(importProjectJson(new File(['{"nada": 1}'], 'roto.json'))).rejects.toThrow('Archivo de proyecto inválido')
    await expect(importProjectJson(new File(['x'], 'foto.png'))).rejects.toThrow('Solo se admiten archivos JSON o NDJSON')
  })

  it('rechaza una foto con datos ilegibles en vez de crear un proyecto roto', async () => {
    const malo = JSON.stringify({ frames: [{ id: 'x', source: 'camera', width: 10, height: 10, dataUrl: 'esto-no-es-una-imagen' }] })
    await expect(importProjectJson(new File([malo], 'malo.json'))).rejects.toThrow('no se puede leer')
  })
})

describe('tamaño del vídeo y de las fotos exportadas', () => {
  it('«como la cámara» no cambia el tamaño', () => {
    expect(resolveOutputSize({ width: 640, height: 480 }, 'original')).toEqual({ width: 640, height: 480 })
  })

  it('ajusta a 720p o 1080p sin deformar la imagen', () => {
    expect(resolveOutputSize({ width: 1920, height: 1080 }, '720p')).toEqual({ width: 1280, height: 720 })
    expect(resolveOutputSize({ width: 640, height: 480 }, '720p')).toEqual({ width: 960, height: 720 })
    expect(resolveOutputSize({ width: 480, height: 640 }, '1080p')).toEqual({ width: 810, height: 1080 })
  })
})
