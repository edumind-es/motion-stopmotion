/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'

// Aquí no se importa nada de la app al principio: la base tiene que existir
// antes de que el módulo de almacenamiento la abra.
async function bytesDe(blob: Blob) {
  return Array.from(new Uint8Array(await blob.arrayBuffer()))
}

// Los proyectos que ya existen en los dispositivos están en la base
// «motion_v1_db» versión 4. Este test fabrica una base con esa forma exacta,
// sin pasar por el código de la app, y comprueba que la app la abre.
// Si se cambia el esquema, este test obliga a escribir la migración.
function crearBaseV4() {
  return new Promise<void>((resolve, reject) => {
    const peticion = indexedDB.open('motion_v1_db', 4)
    peticion.onupgradeneeded = () => {
      const db = peticion.result
      db.createObjectStore('frames', { keyPath: 'id' })
      db.createObjectStore('projects', { keyPath: 'id' })
      db.createObjectStore('audioTracks', { keyPath: 'projectId' })
    }
    peticion.onerror = () => reject(peticion.error)
    peticion.onsuccess = () => {
      const db = peticion.result
      const tx = db.transaction(['frames', 'projects', 'audioTracks'], 'readwrite')
      const fotograma = (id: string, byte: number) => ({
        id,
        source: 'camera',
        durationMs: 167,
        width: 1280,
        height: 720,
        createdAt: 1_700_000_000_000,
        buffer: new Uint8Array([byte]).buffer,
        type: 'image/jpeg'
      })
      tx.objectStore('frames').put(fotograma('viejo-1', 11))
      tx.objectStore('frames').put(fotograma('viejo-2', 22))
      tx.objectStore('frames').put({ ...fotograma('picto-1', 33), source: 'picto', label: 'saltar' })
      tx.objectStore('projects').put({
        id: 'default',
        name: 'Proyecto antiguo',
        frameOrder: ['viejo-2', 'viejo-1'],
        settings: { fps: 10, uiMode: 'beginner', onionEnabled: false },
        lastSaved: 1_700_000_000_500
      })
      tx.objectStore('projects').put({
        id: 'proj_1700000000000_abcde',
        name: 'Con pictograma',
        frameOrder: ['picto-1'],
        settings: {},
        lastSaved: 1_700_000_001_000
      })
      tx.objectStore('audioTracks').put({
        projectId: 'default',
        buffer: new Uint8Array([7, 7, 7]).buffer,
        mimeType: 'audio/webm',
        durationMs: 3000,
        createdAt: 1_700_000_000_800
      })
      tx.oncomplete = () => {
        db.close()
        resolve()
      }
      tx.onerror = () => reject(tx.error)
    }
  })
}

describe('compatibilidad con los proyectos ya guardados (base v4)', () => {
  it('abre proyectos, fotogramas y narración creados antes de la reforma', async () => {
    await crearBaseV4()
    const storage = await import('../storage')

    const lista = await storage.listProjects()
    expect(lista.map((p) => p.name)).toEqual(['Con pictograma', 'Proyecto antiguo'])

    const antiguo = await storage.loadProject('default')
    expect(antiguo!.frames.map((f) => f.id)).toEqual(['viejo-2', 'viejo-1'])
    expect(await bytesDe(antiguo!.frames[0].blob)).toEqual([22])
    expect(antiguo!.settings.fps).toBe(10)

    const conPicto = await storage.loadProject('proj_1700000000000_abcde')
    expect(conPicto!.frames[0]).toMatchObject({ source: 'picto', label: 'saltar' })

    const voz = await storage.loadAudioTrack('default')
    expect(voz!.meta.durationMs).toBe(3000)
    expect(await bytesDe(voz!.blob)).toEqual([7, 7, 7])
  })
})
