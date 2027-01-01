/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_PROJECT_ID,
  clearAllData,
  clearProject,
  createProject,
  deleteAudioTrack,
  deleteProject,
  listProjects,
  loadAudioTrack,
  loadProject,
  persistProject,
  renameProject,
  saveAudioTrack
} from '../storage'
import { DEFAULT_SETTINGS } from '../state'
import { bytesDe, crearFotograma, idsDeFotogramasGuardados, vaciarBase } from './helpers'

const ajustes = { ...DEFAULT_SETTINGS }

beforeEach(async () => {
  await vaciarBase()
})

describe('guardar y recargar un proyecto', () => {
  it('conserva los fotogramas, su orden y sus bytes', async () => {
    const a = crearFotograma([1, 1])
    const b = crearFotograma([2, 2])

    await persistProject([a, b], { ...ajustes, fps: 8 }, 'p1', 'Plastilina')
    const cargado = await loadProject('p1')

    expect(cargado).not.toBeNull()
    expect(cargado!.name).toBe('Plastilina')
    expect(cargado!.settings.fps).toBe(8)
    expect(cargado!.frames.map((f) => f.id)).toEqual([a.id, b.id])
    expect(await bytesDe(cargado!.frames[1].blob)).toEqual([2, 2])
    expect(cargado!.frames[0].blob.type).toBe('image/jpeg')
  })

  it('respeta el orden nuevo al reordenar y volver a guardar', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a, b], ajustes, 'p1', 'Orden')
    await persistProject([b, a], ajustes, 'p1')

    const cargado = await loadProject('p1')
    expect(cargado!.frames.map((f) => f.id)).toEqual([b.id, a.id])
  })

  it('mantiene el nombre si se guarda sin indicarlo', async () => {
    await persistProject([crearFotograma()], ajustes, 'p1', 'Mi corto')
    await persistProject([crearFotograma()], ajustes, 'p1')

    expect((await loadProject('p1'))!.name).toBe('Mi corto')
  })

  it('usa el proyecto por defecto si no se indica ninguno', async () => {
    await persistProject([crearFotograma()], ajustes)

    expect(DEFAULT_PROJECT_ID).toBe('default')
    expect((await loadProject())!.frames).toHaveLength(1)
  })

  it('devuelve null si el proyecto no existe', async () => {
    expect(await loadProject('no-existe')).toBeNull()
  })

  it('al quitar una foto y guardar, la borra también de la base', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a, b], ajustes, 'p1', 'Depurar')
    await persistProject([a], ajustes, 'p1')

    expect(await idsDeFotogramasGuardados()).toEqual([a.id])
  })
})

describe('guardado eficiente y seguro', () => {
  it('no vuelve a escribir las fotos que ya estaban guardadas', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a], ajustes, 'p1', 'Incremental')

    const lecturaDeA = vi.spyOn(a.blob, 'arrayBuffer')
    const lecturaDeB = vi.spyOn(b.blob, 'arrayBuffer')
    await persistProject([a, b], ajustes, 'p1')

    expect(lecturaDeA).not.toHaveBeenCalled()
    expect(lecturaDeB).toHaveBeenCalledTimes(1)
    expect((await loadProject('p1'))!.frames.map((f) => f.id)).toEqual([a.id, b.id])
  })

  it('vuelve a escribir una foto que se había borrado de la base y reaparece', async () => {
    const a = crearFotograma([7])
    await persistProject([a], ajustes, 'p1', 'Vuelve')
    await persistProject([], ajustes, 'p1')
    await persistProject([a], ajustes, 'p1')

    expect(await bytesDe((await loadProject('p1'))!.frames[0].blob)).toEqual([7])
  })

  it('dos guardados seguidos sin esperar no pierden la foto más reciente', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    const c = crearFotograma()

    const primero = persistProject([a, b], ajustes, 'p1', 'Carrera')
    const segundo = persistProject([a, b, c], ajustes, 'p1')
    await Promise.all([primero, segundo])

    expect(await idsDeFotogramasGuardados()).toEqual([a.id, b.id, c.id].sort())
    expect((await loadProject('p1'))!.frames.map((f) => f.id)).toEqual([a.id, b.id, c.id])
  })

  it('guarda la lista de fotos tal como estaba al pedir el guardado', async () => {
    const lista = [crearFotograma(), crearFotograma()]
    const guardado = persistProject(lista, ajustes, 'p1', 'Instantánea')
    lista.pop()
    await guardado

    expect((await loadProject('p1'))!.frames).toHaveLength(2)
  })

  it('si un guardado falla, el siguiente funciona con normalidad', async () => {
    const rota = crearFotograma()
    rota.blob.arrayBuffer = () => Promise.reject(new Error('sin espacio'))
    await expect(persistProject([rota], ajustes, 'p1', 'Fallo')).rejects.toThrow('sin espacio')

    const buena = crearFotograma()
    await persistProject([buena], ajustes, 'p1')
    expect((await loadProject('p1'))!.frames.map((f) => f.id)).toEqual([buena.id])
  })
})

describe('varios proyectos', () => {
  it('cada proyecto guarda sus propias fotos', async () => {
    const a = crearFotograma([1])
    const b = crearFotograma([2])
    await persistProject([a], ajustes, 'p1', 'Uno')
    await persistProject([b], ajustes, 'p2', 'Dos')

    expect((await loadProject('p1'))!.frames.map((f) => f.id)).toEqual([a.id])
    expect((await loadProject('p2'))!.frames.map((f) => f.id)).toEqual([b.id])
  })

  it('guardar un proyecto no borra las fotos de otro', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a], ajustes, 'p1', 'Uno')
    await persistProject([b], ajustes, 'p2', 'Dos')
    await persistProject([], ajustes, 'p2')

    expect(await idsDeFotogramasGuardados()).toEqual([a.id])
  })

  it('lista los proyectos con su número de fotos', async () => {
    await persistProject([crearFotograma(), crearFotograma()], ajustes, 'p1', 'Uno')
    await persistProject([crearFotograma()], ajustes, 'p2', 'Dos')

    const lista = await listProjects()
    expect(lista).toHaveLength(2)
    expect(lista.find((p) => p.id === 'p1')).toMatchObject({ name: 'Uno', frameCount: 2 })
    expect(lista.find((p) => p.id === 'p2')).toMatchObject({ name: 'Dos', frameCount: 1 })
  })

  it('crea un proyecto vacío y lo renombra', async () => {
    const id = await createProject('  Marionetas  ')
    expect((await loadProject(id))!.name).toBe('Marionetas')

    await renameProject(id, 'Sombras')
    expect((await loadProject(id))!.name).toBe('Sombras')
  })

  it('pone «Sin título» si el nombre queda vacío', async () => {
    const id = await createProject('   ')
    expect((await loadProject(id))!.name).toBe('Sin título')

    await renameProject(id, '')
    expect((await loadProject(id))!.name).toBe('Sin título')
  })

  it('borrar un proyecto elimina sus fotos y deja intactas las de los demás', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a], ajustes, 'p1', 'Uno')
    await persistProject([b], ajustes, 'p2', 'Dos')

    await deleteProject('p1')

    expect(await loadProject('p1')).toBeNull()
    expect(await idsDeFotogramasGuardados()).toEqual([b.id])
  })
})

describe('narración', () => {
  it('guarda, recarga y borra la pista de un proyecto', async () => {
    const voz = new Blob([new Uint8Array([9, 8, 7, 6])], { type: 'audio/webm' })
    await saveAudioTrack('p1', voz, 4200)

    const cargada = await loadAudioTrack('p1')
    expect(cargada!.meta).toMatchObject({ projectId: 'p1', durationMs: 4200, mimeType: 'audio/webm', sizeBytes: 4 })
    expect(await bytesDe(cargada!.blob)).toEqual([9, 8, 7, 6])

    await deleteAudioTrack('p1')
    expect(await loadAudioTrack('p1')).toBeNull()
  })

  it('la pista de un proyecto no aparece en otro', async () => {
    await saveAudioTrack('p1', new Blob([new Uint8Array([1])], { type: 'audio/webm' }), 1000)
    expect(await loadAudioTrack('p2')).toBeNull()
  })
})

describe('clearProject', () => {
  it('borra el proyecto indicado junto con su narración', async () => {
    await persistProject([crearFotograma()], ajustes, 'p1', 'Uno')
    await saveAudioTrack('p1', new Blob([new Uint8Array([1])], { type: 'audio/webm' }), 1000)

    await clearProject('p1')

    expect(await loadProject('p1')).toBeNull()
    expect(await loadAudioTrack('p1')).toBeNull()
    expect(await idsDeFotogramasGuardados()).toEqual([])
  })

  // Contrato a tener presente: sin id solo se borra «default». Quien llame
  // desde la interfaz debe pasar siempre el proyecto abierto.
  it('sin id solo actúa sobre el proyecto por defecto', async () => {
    await persistProject([crearFotograma()], ajustes, 'p1', 'Abierto')
    await persistProject([crearFotograma()], ajustes, DEFAULT_PROJECT_ID, 'Por defecto')

    await clearProject()

    expect(await loadProject(DEFAULT_PROJECT_ID)).toBeNull()
    expect((await loadProject('p1'))!.frames).toHaveLength(1)
  })
})

describe('borrar todos los datos del dispositivo', () => {
  it('no deja proyectos, fotos ni narraciones', async () => {
    await persistProject([crearFotograma()], ajustes, 'p1', 'Uno')
    await persistProject([crearFotograma(), crearFotograma()], ajustes, 'p2', 'Dos')
    await saveAudioTrack('p2', new Blob([new Uint8Array([1])], { type: 'audio/webm' }), 1000)

    await clearAllData()

    expect(await listProjects()).toEqual([])
    expect(await idsDeFotogramasGuardados()).toEqual([])
    expect(await loadAudioTrack('p2')).toBeNull()
  })

  it('después se puede seguir trabajando con normalidad', async () => {
    await persistProject([crearFotograma()], ajustes, 'p1', 'Antes')
    await clearAllData()
    const nueva = crearFotograma()
    await persistProject([nueva], ajustes, 'p1', 'Después')

    expect((await loadProject('p1'))!.frames.map((f) => f.id)).toEqual([nueva.id])
  })
})
