/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Un juguete óptico tiene un número fijo de huecos. Estas funciones eligen
// qué fotos de la animación ocupan cada hueco: repartidas de principio a fin
// si sobran, repetidas si faltan.

export function sampleLoopIndices(total: number, count: number): number[] {
  if (total <= 0 || count <= 0) return []
  return Array.from({ length: count }, (_, hueco) => Math.floor((hueco * total) / count))
}

export function sampleLoop<T>(frames: T[], count: number): T[] {
  return sampleLoopIndices(frames.length, count).map((indice) => frames[indice])
}
