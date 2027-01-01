/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { openDB } from 'idb'
import type { DBSchema } from 'idb'
import type { AudioTrackMeta, FrameData, FrameMeta, ProjectMeta, ProjectSettings } from './types'

interface MotionDB extends DBSchema {
  frames: {
    key: string
    value: FrameMeta & { buffer: ArrayBuffer; type: string }
  }
  projects: {
    key: string
    value: {
      id: string
      name: string
      frameOrder: string[]
      settings: ProjectSettings
      lastSaved: number
    }
  }
  audioTracks: {
    key: string  // projectId
    value: {
      projectId: string
      buffer: ArrayBuffer
      mimeType: string
      durationMs: number
      createdAt: number
    }
  }
}

const DB_NAME = 'motion_v1_db'
export const DEFAULT_PROJECT_ID = 'default'

const dbPromise = openDB<MotionDB>(DB_NAME, 4, {
  upgrade(db, oldVersion, _newVersion, transaction) {
    if (oldVersion < 1) {
      db.createObjectStore('frames', { keyPath: 'id' })
      db.createObjectStore('projects', { keyPath: 'id' })
    }
    if (oldVersion < 2) {
      try {
        transaction.objectStore('frames').clear()
      } catch (e) {
        console.warn('No se pudo limpiar fotogramas en migración v2', e)
      }
    }
    // v3: campo 'name' añadido (manejado en loadProject con ?? 'Sin título')
    // v4: nueva store audioTracks para pistas de audio por proyecto
    if (oldVersion < 4) {
      db.createObjectStore('audioTracks', { keyPath: 'projectId' })
    }
  }
})

// Las operaciones que escriben fotos se hacen de una en una. Dos guardados
// a la vez podrían pisarse: el primero, al depurar, borraría las fotos
// nuevas que acaba de escribir el segundo.
let writeQueue: Promise<unknown> = Promise.resolve()

function inSequence<T>(task: () => Promise<T>): Promise<T> {
  const result = writeQueue.then(task, task)
  writeQueue = result.catch(() => {})
  return result
}

export function persistProject(
  frames: FrameData[],
  settings: ProjectSettings,
  projectId = DEFAULT_PROJECT_ID,
  projectName?: string
) {
  // Copia de la lista: quien llama puede seguir añadiendo fotos mientras se guarda
  const snapshot = [...frames]
  return inSequence(() => writeProject(snapshot, settings, projectId, projectName))
}

async function writeProject(
  frames: FrameData[],
  settings: ProjectSettings,
  projectId: string,
  projectName?: string
) {
  const db = await dbPromise

  // Solo se escriben las fotos que aún no están guardadas: una foto no
  // cambia nunca una vez hecha, así que reescribirlas todas en cada
  // guardado solo gasta tiempo y batería.
  const storedIds = new Set(await db.getAllKeys('frames'))
  const pending = frames.filter((frame) => !storedIds.has(frame.id))

  // Todo lo que haya que esperar se lee ANTES de abrir la transacción:
  // IndexedDB la da por terminada en cuanto se espera algo que no sea una
  // petición suya, y los put posteriores fallan con TransactionInactiveError.
  const records = await Promise.all(
    pending.map(async (frame) => ({
      id: frame.id,
      source: frame.source,
      label: frame.label,
      durationMs: frame.durationMs,
      width: frame.width,
      height: frame.height,
      createdAt: frame.createdAt,
      buffer: await frame.blob.arrayBuffer(),
      type: frame.blob.type
    }))
  )

  // Preservar el nombre actual si no se pasa uno nuevo
  const existing = await db.get('projects', projectId)
  const name = projectName ?? existing?.name ?? 'Sin título'

  const tx = db.transaction(['frames', 'projects'], 'readwrite')
  const framesStore = tx.objectStore('frames')
  await Promise.all([
    ...records.map((record) => framesStore.put(record)),
    tx.objectStore('projects').put({
      id: projectId,
      name,
      frameOrder: frames.map((f) => f.id),
      settings,
      lastSaved: Date.now()
    }),
    tx.done
  ])

  try {
    await pruneProjectFrames(projectId, frames.map((f) => f.id))
  } catch (e) {
    console.warn('No se pudo depurar fotogramas del proyecto', e)
  }
}

export async function loadProject(
  projectId = DEFAULT_PROJECT_ID
): Promise<{ frames: FrameData[]; settings: ProjectSettings; name: string } | null> {
  const db = await dbPromise
  const project = await db.get('projects', projectId)
  if (!project) return null

  const frames: FrameData[] = []
  for (const id of project.frameOrder) {
    const record = await db.get('frames', id)
    if (!record) continue

    const blob = new Blob([record.buffer], { type: record.type })
    const objectUrl = URL.createObjectURL(blob)

    frames.push({
      id: record.id,
      source: record.source,
      label: record.label,
      durationMs: record.durationMs,
      width: record.width,
      height: record.height,
      createdAt: record.createdAt,
      blob,
      objectUrl
    })
  }

  return { frames, settings: project.settings, name: project.name }
}

export async function listProjects(): Promise<ProjectMeta[]> {
  const db = await dbPromise
  const all = await db.getAll('projects')
  return all
    .map((p) => ({
      id: p.id,
      name: p.name ?? 'Sin título',
      frameCount: p.frameOrder.length,
      lastSaved: p.lastSaved
    }))
    .sort((a, b) => b.lastSaved - a.lastSaved)
}

export async function createProject(name: string): Promise<string> {
  const db = await dbPromise
  const id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  await db.put('projects', {
    id,
    name: name.trim() || 'Sin título',
    frameOrder: [],
    settings: {} as ProjectSettings,
    lastSaved: Date.now()
  })
  return id
}

export async function renameProject(projectId: string, name: string): Promise<void> {
  const db = await dbPromise
  const project = await db.get('projects', projectId)
  if (!project) return
  await db.put('projects', { ...project, name: name.trim() || 'Sin título' })
}

export function deleteProject(projectId: string): Promise<void> {
  return inSequence(() => removeProject(projectId))
}

async function removeProject(projectId: string): Promise<void> {
  const db = await dbPromise
  const project = await db.get('projects', projectId)
  if (!project) return

  // Recoger IDs de frames de otros proyectos para no borrar frames compartidos (edge case)
  const allProjects = await db.getAll('projects')
  const frameIdsInOtherProjects = new Set(
    allProjects
      .filter((p) => p.id !== projectId)
      .flatMap((p) => p.frameOrder)
  )

  const tx = db.transaction(['frames', 'projects'], 'readwrite')
  for (const frameId of project.frameOrder) {
    if (!frameIdsInOtherProjects.has(frameId)) {
      await tx.objectStore('frames').delete(frameId)
    }
  }
  await tx.objectStore('projects').delete(projectId)
  await tx.done
}

// Elimina fotogramas del proyecto que ya no están en su frameOrder
export async function pruneProjectFrames(projectId: string, idsToKeep: string[]) {
  const db = await dbPromise

  // Recoger todos los frame IDs usados por cualquier proyecto
  const allProjects = await db.getAll('projects')
  const allUsedFrameIds = new Set(
    allProjects.flatMap((p) => p.id === projectId ? idsToKeep : p.frameOrder)
  )

  // Se recorren solo las claves: leer cada foto entera para decidir si se
  // borra obligaría a cargar todo el proyecto en memoria.
  const tx = db.transaction('frames', 'readwrite')
  const unused = (await tx.store.getAllKeys()).filter((id) => !allUsedFrameIds.has(id))
  await Promise.all([...unused.map((id) => tx.store.delete(id)), tx.done])
}

// Borra un proyecto con su narración. Sin id actúa sobre el proyecto por
// defecto: desde la interfaz hay que pasar siempre el proyecto abierto.
export async function clearProject(projectId = DEFAULT_PROJECT_ID) {
  await deleteProject(projectId)
  await deleteAudioTrack(projectId)
}

// Borra todo lo que la app guarda en la base de este dispositivo: todos los
// proyectos, sus fotos y sus narraciones.
export function clearAllData(): Promise<void> {
  return inSequence(async () => {
    const db = await dbPromise
    const tx = db.transaction(['frames', 'projects', 'audioTracks'], 'readwrite')
    await Promise.all([
      tx.objectStore('frames').clear(),
      tx.objectStore('projects').clear(),
      tx.objectStore('audioTracks').clear(),
      tx.done
    ])
  })
}

// ============================================================
// Audio tracks — LOPD: solo en IDB del dispositivo del usuario
// ============================================================

export async function saveAudioTrack(
  projectId: string,
  blob: Blob,
  durationMs: number
): Promise<void> {
  const db = await dbPromise
  const buffer = await blob.arrayBuffer()
  await db.put('audioTracks', {
    projectId,
    buffer,
    mimeType: blob.type || 'audio/webm',
    durationMs,
    createdAt: Date.now()
  })
}

export async function loadAudioTrack(
  projectId: string
): Promise<{ blob: Blob; meta: AudioTrackMeta } | null> {
  const db = await dbPromise
  const record = await db.get('audioTracks', projectId)
  if (!record) return null
  const blob = new Blob([record.buffer], { type: record.mimeType })
  return {
    blob,
    meta: {
      projectId: record.projectId,
      durationMs: record.durationMs,
      mimeType: record.mimeType,
      createdAt: record.createdAt,
      sizeBytes: record.buffer.byteLength
    }
  }
}

export async function deleteAudioTrack(projectId: string): Promise<void> {
  const db = await dbPromise
  await db.delete('audioTracks', projectId)
}

// Acceso directo a la base, solo para las pruebas
export { dbPromise }
