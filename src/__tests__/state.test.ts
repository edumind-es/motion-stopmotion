/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS, Store } from '../state'
import { loadProject, persistProject } from '../storage'
import { crearFotograma, vaciarBase } from './helpers'

// El autoguardado del store se dispara con setTimeout a 1 s. Aquí se congela
// y se llama a mano con autoguardar(), para que cada test decida cuándo ocurre.
beforeEach(async () => {
  await vaciarBase()
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})

afterEach(() => {
  vi.useRealTimers()
})

async function autoguardar(store: Store) {
  const { frames, settings } = store.getState()
  await persistProject(frames, settings, store.projectId, store.projectName)
}

function ids(store: Store) {
  return store.getState().frames.map((frame) => frame.id)
}

describe('fotos', () => {
  it('añade fotos al final, selecciona la última y les da la duración del ritmo', () => {
    const store = new Store()
    const a = crearFotograma()
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)

    expect(ids(store)).toEqual([a.id, b.id])
    expect(store.getState().selectedFrameId).toBe(b.id)
    expect(store.getState().frames[0].durationMs).toBe(Math.round(1000 / DEFAULT_SETTINGS.fps))
    expect(store.getState().dirty).toBe(true)
  })

  it('al quitar la foto seleccionada pasa la selección a la vecina', () => {
    const store = new Store()
    const [a, b, c] = [crearFotograma(), crearFotograma(), crearFotograma()]
    ;[a, b, c].forEach((frame) => store.addFrame(frame))
    store.selectFrame(b.id)

    store.removeFrame(b.id)

    expect(ids(store)).toEqual([a.id, c.id])
    expect(store.getState().selectedFrameId).toBe(c.id)
  })

  it('al quitar la única foto no queda nada seleccionado', () => {
    const store = new Store()
    const a = crearFotograma()
    store.addFrame(a)
    store.removeFrame(a.id)

    expect(store.getState().selectedFrameId).toBeNull()
    expect(store.getState().playbackPositionMs).toBe(0)
  })

  it('mueve una foto a la posición de otra', () => {
    const store = new Store()
    const [a, b, c] = [crearFotograma(), crearFotograma(), crearFotograma()]
    ;[a, b, c].forEach((frame) => store.addFrame(frame))

    store.moveFrame(c.id, a.id)

    expect(ids(store)).toEqual([c.id, a.id, b.id])
  })

  it('duplica una foto justo detrás, con otro id y los mismos bytes', async () => {
    const store = new Store()
    const a = crearFotograma([5, 6])
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)

    await store.duplicateFrame(a.id)

    const frames = store.getState().frames
    expect(frames).toHaveLength(3)
    expect(frames[1].id).not.toBe(a.id)
    expect(Array.from(new Uint8Array(await frames[1].blob.arrayBuffer()))).toEqual([5, 6])
    expect(frames[2].id).toBe(b.id)
    expect(store.getState().selectedFrameId).toBe(frames[1].id)
  })
})

describe('ritmo y reproducción', () => {
  it('cambiar la velocidad ajusta la duración de todas las fotos', () => {
    const store = new Store()
    store.addFrame(crearFotograma())
    store.addFrame(crearFotograma())

    store.updateSettings({ fps: 10 })

    expect(store.getState().frames.map((frame) => frame.durationMs)).toEqual([100, 100])
  })

  it('mover el cabezal selecciona la foto que toca en ese instante', () => {
    const store = new Store()
    const [a, b, c] = [crearFotograma(), crearFotograma(), crearFotograma()]
    ;[a, b, c].forEach((frame) => store.addFrame(frame))
    store.updateSettings({ fps: 10 })

    store.setPlaybackPosition(150)
    expect(store.getState().selectedFrameId).toBe(b.id)

    store.setPlaybackPosition(99_999)
    expect(store.getState().selectedFrameId).toBe(c.id)
  })

  it('seleccionar una foto que no existe no cambia nada', () => {
    const store = new Store()
    const a = crearFotograma()
    store.addFrame(a)
    store.selectFrame('no-existe')

    expect(store.getState().selectedFrameId).toBe(a.id)
  })
})

describe('deshacer y rehacer', () => {
  it('deshacer quita la última foto', async () => {
    const store = new Store()
    const a = crearFotograma()
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)

    await store.undo()

    expect(ids(store)).toEqual([a.id])
  })

  it('deshacer devuelve el orden anterior tras mover una foto', async () => {
    const store = new Store()
    const [a, b, c] = [crearFotograma(), crearFotograma(), crearFotograma()]
    ;[a, b, c].forEach((frame) => store.addFrame(frame))
    store.moveFrame(c.id, a.id)

    await store.undo()

    expect(ids(store)).toEqual([a.id, b.id, c.id])
  })

  it('hacer algo nuevo después de deshacer vacía el rehacer', async () => {
    const store = new Store()
    const a = crearFotograma()
    const b = crearFotograma()
    const c = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)
    await store.undo()
    store.addFrame(c)

    await store.redo()

    expect(ids(store)).toEqual([a.id, c.id])
  })

  it('deshacer sin historial no hace nada', async () => {
    const store = new Store()
    await store.undo()
    await store.redo()
    expect(ids(store)).toEqual([])
  })

  it('abrir un proyecto reinicia el historial', async () => {
    const store = new Store()
    store.addFrame(crearFotograma())
    const b = crearFotograma()
    store.setProject([b], { ...DEFAULT_SETTINGS }, true)

    await store.undo()

    expect(ids(store)).toEqual([b.id])
  })

  it('recupera una foto borrada si el borrado aún no se ha autoguardado', async () => {
    const store = new Store()
    const a = crearFotograma([4, 2])
    store.addFrame(a)
    await autoguardar(store)
    store.removeFrame(a.id)

    await store.undo()

    expect(ids(store)).toEqual([a.id])
  })

  it('rehacer devuelve la foto que se acaba de deshacer', async () => {
    const store = new Store()
    const a = crearFotograma()
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)
    await store.undo()

    await store.redo()

    expect(ids(store)).toEqual([a.id, b.id])
  })

  it('recupera una foto borrada aunque el borrado ya se haya autoguardado', async () => {
    const store = new Store()
    const a = crearFotograma([4, 2])
    store.addFrame(a)
    await autoguardar(store)
    store.removeFrame(a.id)
    await autoguardar(store)

    await store.undo()

    expect(ids(store)).toEqual([a.id])
  })

  it('recupera una foto borrada aunque nunca se hubiera llegado a guardar', async () => {
    const store = new Store()
    const a = crearFotograma()
    store.addFrame(a)
    store.removeFrame(a.id)

    await store.undo()

    expect(ids(store)).toEqual([a.id])
  })

  it('cambiar un ajuste no gasta un paso de deshacer: deshacer quita la última foto', async () => {
    const store = new Store()
    const a = crearFotograma()
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)
    store.updateSettings({ gridEnabled: true })

    await store.undo()

    expect(ids(store)).toEqual([a.id])
  })
})

describe('deshacer no toca lo que no debe', () => {
  it('no cambia los ajustes: el ritmo elegido se mantiene', async () => {
    const store = new Store()
    store.addFrame(crearFotograma())
    store.updateSettings({ fps: 12 })
    store.addFrame(crearFotograma())

    await store.undo()

    expect(store.getState().settings.fps).toBe(12)
    expect(store.getState().frames).toHaveLength(1)
  })

  it('intentar quitar una foto que no existe no gasta un paso', async () => {
    const store = new Store()
    const a = crearFotograma()
    store.addFrame(a)
    store.removeFrame('no-existe')

    await store.undo()

    expect(ids(store)).toEqual([])
  })

  it('dice si hay algo que deshacer o rehacer', async () => {
    const store = new Store()
    expect(store.canUndo).toBe(false)
    store.addFrame(crearFotograma())
    expect(store.canUndo).toBe(true)
    expect(store.canRedo).toBe(false)

    await store.undo()
    expect(store.canUndo).toBe(false)
    expect(store.canRedo).toBe(true)
  })

  it('una foto borrada conserva su vista previa mientras se pueda recuperar', async () => {
    const liberar = vi.spyOn(URL, 'revokeObjectURL')
    const store = new Store()
    const a = crearFotograma()
    store.addFrame(a)
    store.removeFrame(a.id)
    expect(liberar).not.toHaveBeenCalledWith(a.objectUrl)

    // Al abrir otro proyecto el historial se vacía y ya no hace falta
    store.setProject([], { ...DEFAULT_SETTINGS }, true)
    expect(liberar).toHaveBeenCalledWith(a.objectUrl)
    liberar.mockRestore()
  })
})

describe('autoguardado', () => {
  it('guarda un segundo después del último cambio', async () => {
    const store = new Store()
    store.setProjectMeta('p1', 'Auto')
    const a = crearFotograma()
    store.addFrame(a)
    expect(await loadProject('p1')).toBeNull()

    await vi.advanceTimersByTimeAsync(1000)
    await vi.waitFor(() => expect(store.getState().dirty).toBe(false))

    expect((await loadProject('p1'))!.frames.map((frame) => frame.id)).toEqual([a.id])
  })

  it('flush guarda al momento, sin esperar', async () => {
    const store = new Store()
    store.setProjectMeta('p1', 'Ya')
    const a = crearFotograma()
    store.addFrame(a)

    await store.flush()

    expect(store.getState().dirty).toBe(false)
    expect((await loadProject('p1'))!.frames.map((frame) => frame.id)).toEqual([a.id])
  })

  it('si se hace otra foto mientras se guarda, sigue quedando trabajo pendiente', async () => {
    const store = new Store()
    store.setProjectMeta('p1', 'Pendiente')
    store.addFrame(crearFotograma())

    const guardando = store.flush()
    store.addFrame(crearFotograma())
    await guardando

    expect(store.getState().dirty).toBe(true)
    await store.flush()
    expect(store.getState().dirty).toBe(false)
    expect((await loadProject('p1'))!.frames).toHaveLength(2)
  })

  it('si el guardado falla, avisa y lo deja pendiente para reintentarlo', async () => {
    const store = new Store()
    store.setProjectMeta('p1', 'Fallo')
    const aviso = vi.fn()
    store.onSaveError = aviso
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const rota = crearFotograma()
    const leer = rota.blob.arrayBuffer
    rota.blob.arrayBuffer = () => Promise.reject(new Error('sin espacio'))
    store.addFrame(rota)

    await store.flush()
    expect(aviso).toHaveBeenCalledTimes(1)
    expect(store.getState().dirty).toBe(true)

    rota.blob.arrayBuffer = leer
    await store.flush()
    expect(store.getState().dirty).toBe(false)
    expect((await loadProject('p1'))!.frames).toHaveLength(1)
    error.mockRestore()
  })
})

describe('abrir un proyecto guardado', () => {
  it('carga las fotos, los ajustes y el nombre', async () => {
    const a = crearFotograma()
    const b = crearFotograma()
    await persistProject([a, b], { ...DEFAULT_SETTINGS, fps: 12 }, 'p1', 'Guardado')

    const store = new Store()
    await store.init('p1')

    expect(ids(store)).toEqual([a.id, b.id])
    expect(store.getState().settings.fps).toBe(12)
    expect(store.projectName).toBe('Guardado')
    expect(store.projectId).toBe('p1')
  })

  it('completa con valores por defecto los ajustes que falten en proyectos antiguos', async () => {
    await persistProject([crearFotograma()], { fps: 9 } as never, 'p1', 'Antiguo')

    const store = new Store()
    await store.init('p1')

    expect(store.getState().settings.fps).toBe(9)
    expect(store.getState().settings.onionOpacity).toBe(DEFAULT_SETTINGS.onionOpacity)
    expect(store.getState().settings.motionGuide).toEqual(DEFAULT_SETTINGS.motionGuide)
  })

  it('recuerda cuál fue el último proyecto abierto', () => {
    const store = new Store()
    store.setProjectMeta('p7', 'El último')
    expect(localStorage.getItem('motion_last_project')).toBe('p7')
  })

  it('si el proyecto recordado ya no existe, abre el de por defecto', async () => {
    const a = crearFotograma()
    await persistProject([a], { ...DEFAULT_SETTINGS }, 'default', 'Por defecto')

    const store = new Store()
    await store.init('proyecto-borrado')

    expect(store.projectId).toBe('default')
    expect(ids(store)).toEqual([a.id])
  })

  it('lo que guarda el autoguardado es lo que se vuelve a abrir', async () => {
    const store = new Store()
    store.setProjectMeta('p1', 'Ida y vuelta')
    const a = crearFotograma()
    const b = crearFotograma()
    store.addFrame(a)
    store.addFrame(b)
    store.moveFrame(b.id, a.id)
    await autoguardar(store)

    const cargado = await loadProject('p1')
    expect(cargado!.frames.map((frame) => frame.id)).toEqual([b.id, a.id])
    expect(cargado!.name).toBe('Ida y vuelta')
  })
})
