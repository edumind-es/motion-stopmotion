/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { dbPromise } from '../storage'
import type { FrameData } from '../types'

let contador = 0

// Se usa setImmediate y no setTimeout para que siga funcionando en los tests
// que congelan los temporizadores (el autoguardado del store usa setTimeout).
function vueltaDelBucle() {
  return new Promise<void>((resolve) => setImmediate(resolve))
}

// Fotograma de prueba. Su blob tarda una vuelta del bucle de eventos en
// leerse, igual que en un navegador real: así los tests detectan cualquier
// espera hecha con una transacción de IndexedDB abierta.
export function crearFotograma(bytes: number[] = [1, 2, 3]): FrameData {
  contador += 1
  const blob = new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' })
  const leer = blob.arrayBuffer.bind(blob)
  blob.arrayBuffer = async () => {
    await vueltaDelBucle()
    await vueltaDelBucle()
    return leer()
  }

  return {
    id: `f-${contador}`,
    source: 'camera',
    durationMs: 167,
    width: 1280,
    height: 720,
    createdAt: Date.now(),
    blob,
    objectUrl: URL.createObjectURL(blob)
  }
}

export async function bytesDe(blob: Blob) {
  return Array.from(new Uint8Array(await blob.arrayBuffer()))
}

export async function vaciarBase() {
  const db = await dbPromise
  await Promise.all([db.clear('frames'), db.clear('projects'), db.clear('audioTracks')])
}

export async function idsDeFotogramasGuardados() {
  const db = await dbPromise
  return (await db.getAllKeys('frames')).sort()
}
