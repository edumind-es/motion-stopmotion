/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import {
  buildTimeMarkers,
  clampPlaybackPosition,
  formatDurationMs,
  getFrameDurationMs,
  getFrameIndexAtTime,
  getFrameStartMs,
  getFramesNeededForOneSecond,
  getProgressLevel,
  getTotalDurationMs,
  syncFrameDurations
} from '../timing'

describe('duración de las fotos según el ritmo', () => {
  it('a 10 fotos por segundo cada foto dura 100 ms', () => {
    expect(getFrameDurationMs({ fps: 10 })).toBe(100)
    expect(getFrameStartMs(3, { fps: 10 })).toBe(300)
    expect(getTotalDurationMs(25, { fps: 10 })).toBe(2500)
  })

  it('un ritmo inválido se trata como 1 foto por segundo', () => {
    expect(getFrameDurationMs({ fps: 0 })).toBe(1000)
    expect(getFrameDurationMs({ fps: -4 })).toBe(1000)
  })

  it('iguala la duración de todas las fotos', () => {
    const fotos = [{ durationMs: 1 }, { durationMs: 999 }] as never[]
    expect(syncFrameDurations(fotos, { fps: 6 }).map((f: { durationMs: number }) => f.durationMs)).toEqual([167, 167])
  })
})

describe('cabezal de reproducción', () => {
  it('no sale de los límites de la animación', () => {
    expect(clampPlaybackPosition(-50, 4, { fps: 10 })).toBe(0)
    expect(clampPlaybackPosition(5000, 4, { fps: 10 })).toBe(399)
    expect(clampPlaybackPosition(120, 0, { fps: 10 })).toBe(0)
  })

  it('dice qué foto toca en cada instante', () => {
    expect(getFrameIndexAtTime(4, { fps: 10 }, 0)).toBe(0)
    expect(getFrameIndexAtTime(4, { fps: 10 }, 99)).toBe(0)
    expect(getFrameIndexAtTime(4, { fps: 10 }, 100)).toBe(1)
    expect(getFrameIndexAtTime(4, { fps: 10 }, 9999)).toBe(3)
    expect(getFrameIndexAtTime(0, { fps: 10 }, 50)).toBe(-1)
  })
})

describe('textos y semáforo', () => {
  it('escribe las duraciones como las lee un niño', () => {
    expect(formatDurationMs(0)).toBe('0 s')
    expect(formatDurationMs(400)).toBe('400 ms')
    expect(formatDurationMs(1000)).toBe('1 s')
    expect(formatDurationMs(2500)).toBe('2,5 s')
  })

  it('pone marcas cada medio segundo y una final', () => {
    const marcas = buildTimeMarkers(1200)
    expect(marcas.map((m) => m.timeMs)).toEqual([0, 500, 1000, 1200])
    expect(marcas.map((m) => m.isMajor)).toEqual([true, false, true, false])
  })

  it('el semáforo pasa a amarillo con 1 segundo y a verde con 3', () => {
    expect(getFramesNeededForOneSecond({ fps: 6 })).toBe(6)
    expect(getProgressLevel(5, { fps: 6 })).toBe('red')
    expect(getProgressLevel(6, { fps: 6 })).toBe('yellow')
    expect(getProgressLevel(17, { fps: 6 })).toBe('yellow')
    expect(getProgressLevel(18, { fps: 6 })).toBe('green')
  })
})
