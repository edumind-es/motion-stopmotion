/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import {
  A4,
  FLIPBOOK_FRAME_COUNTS,
  PAGE_MARGIN,
  PHENAKISTOSCOPE_FRAME_COUNTS,
  ZOETROPE_FRAME_COUNTS,
  flipbookLayout,
  phenakistoscopeImageCorners,
  phenakistoscopeLayout,
  thaumatropeLayout,
  toyPosition,
  zoetropeLayout
} from '../optical/geometry'
import { sampleLoop, sampleLoopIndices } from '../optical/loop'

const PROPORCIONES = [4 / 3, 16 / 9, 1, 3 / 4, 9 / 16]

describe('elegir las fotos del bucle', () => {
  it('reparte los huecos por toda la animación, no solo por el principio', () => {
    expect(sampleLoopIndices(36, 12)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33])
    expect(sampleLoopIndices(40, 12).at(-1)).toBeGreaterThan(30)
  })

  it('usa todas las fotos, en orden, si hay justo las que caben', () => {
    expect(sampleLoopIndices(12, 12)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('repite fotos si hay menos que huecos, sin saltarse ninguna', () => {
    expect(sampleLoopIndices(4, 8)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
    expect(new Set(sampleLoopIndices(5, 12)).size).toBe(5)
  })

  it('nunca desordena ni se sale de la animación', () => {
    for (let total = 1; total <= 60; total += 1) {
      for (const huecos of [8, 10, 12, 16]) {
        const indices = sampleLoopIndices(total, huecos)
        expect(indices).toHaveLength(huecos)
        expect(indices[0]).toBe(0)
        expect(Math.max(...indices)).toBeLessThan(total)
        expect([...indices].sort((a, b) => a - b)).toEqual(indices)
      }
    }
  })

  it('sin fotos no hay bucle', () => {
    expect(sampleLoop([], 12)).toEqual([])
    expect(sampleLoop(['a', 'b', 'c'], 3)).toEqual(['a', 'b', 'c'])
  })
})

describe('zoótropo', () => {
  const casos = ZOETROPE_FRAME_COUNTS.flatMap((dibujos) =>
    (['small', 'large'] as const).flatMap((tamano) =>
      PROPORCIONES.map((proporcion) => ({ dibujos, tamano, proporcion }))
    )
  )

  it.each(casos)('$dibujos dibujos, $tamano, proporción $proporcion: la tira cierra justo sobre la base', (caso) => {
    const z = zoetropeLayout(caso.dibujos, caso.tamano, caso.proporcion)

    expect(z.wallLength).toBeCloseTo(Math.PI * z.diameter, 6)
    expect(z.pieces.reduce((suma, pieza) => suma + pieza.length, 0)).toBe(z.wallLength)
    expect(z.pieces.reduce((suma, pieza) => suma + pieza.cellCount, 0)).toBe(caso.dibujos)
  })

  it.each(casos)('$dibujos dibujos, $tamano, proporción $proporcion: cada pieza cabe en un A4 apaisado', (caso) => {
    const z = zoetropeLayout(caso.dibujos, caso.tamano, caso.proporcion)

    for (const pieza of z.pieces) {
      expect(pieza.length + z.glueTabWidth).toBeLessThanOrEqual(A4.long - PAGE_MARGIN * 2)
    }
    expect(z.wallHeight + z.baseTabHeight).toBeLessThanOrEqual(A4.short - PAGE_MARGIN * 2 - 20)
    expect(z.diameter).toBeLessThanOrEqual(A4.short - PAGE_MARGIN * 2)
  })

  it.each(casos)('$dibujos dibujos, $tamano, proporción $proporcion: el dibujo no se deforma ni se sale de su hueco', (caso) => {
    const z = zoetropeLayout(caso.dibujos, caso.tamano, caso.proporcion)

    expect(z.image.width / z.image.height).toBeCloseTo(caso.proporcion, 6)
    expect(z.image.width).toBeLessThanOrEqual(z.cellWidth)
    expect(z.image.height).toBeLessThanOrEqual(z.imageBandHeight)
  })

  it.each(casos)('$dibujos dibujos, $tamano, proporción $proporcion: hay una rendija real por dibujo, dentro de su franja', (caso) => {
    const z = zoetropeLayout(caso.dibujos, caso.tamano, caso.proporcion)

    expect(z.slit.width).toBeGreaterThanOrEqual(3)
    expect(z.slit.width).toBeLessThan(z.cellWidth / 3)
    expect(z.slit.top).toBeGreaterThan(0)
    expect(z.slit.top + z.slit.height).toBeLessThan(z.slitBandHeight)
  })

  it('el pequeño cabe en una hoja y el grande duplica el diámetro', () => {
    const pequeno = zoetropeLayout(12, 'small', 4 / 3)
    const grande = zoetropeLayout(12, 'large', 4 / 3)

    expect(pequeno.pieces).toHaveLength(1)
    expect(grande.pieces).toHaveLength(2)
    expect(pequeno.diameter).toBeCloseTo(84, 0)
    expect(grande.diameter).toBeCloseTo(168, 0)
  })

  it('las pestañas de la base encajan un número entero de veces en cada hueco', () => {
    for (const dibujos of ZOETROPE_FRAME_COUNTS) {
      const z = zoetropeLayout(dibujos, 'small', 4 / 3)
      expect(z.cellWidth / z.baseTabWidth).toBeCloseTo(Math.round(z.cellWidth / z.baseTabWidth), 9)
    }
  })

  it('rechaza un número de dibujos que no se puede repartir en dos tiras', () => {
    expect(() => zoetropeLayout(9, 'large', 4 / 3)).toThrow()
  })
})

describe('fenaquistiscopio', () => {
  const casos = PHENAKISTOSCOPE_FRAME_COUNTS.flatMap((dibujos) =>
    PROPORCIONES.map((proporcion) => ({ dibujos, proporcion }))
  )

  it.each(casos)('$dibujos dibujos, proporción $proporcion: ningún dibujo invade el sector vecino', (caso) => {
    const f = phenakistoscopeLayout(caso.dibujos, caso.proporcion)
    const medioSector = f.sectorAngle / 2

    for (const esquina of phenakistoscopeImageCorners(f)) {
      const angulo = Math.abs(Math.atan2(esquina.x, esquina.y))
      expect(angulo).toBeLessThan(medioSector)
    }
  })

  it.each(casos)('$dibujos dibujos, proporción $proporcion: el dibujo queda entre el centro y las rendijas', (caso) => {
    const f = phenakistoscopeLayout(caso.dibujos, caso.proporcion)

    for (const esquina of phenakistoscopeImageCorners(f)) {
      const radio = Math.hypot(esquina.x, esquina.y)
      expect(radio).toBeGreaterThanOrEqual(f.imageInnerRadius)
      expect(radio).toBeLessThanOrEqual(f.imageOuterRadius)
      expect(radio).toBeLessThan(f.radius - f.slit.depth)
    }
  })

  it.each(casos)('$dibujos dibujos, proporción $proporcion: el dibujo no se deforma', (caso) => {
    const f = phenakistoscopeLayout(caso.dibujos, caso.proporcion)
    expect(f.image.width / f.image.height).toBeCloseTo(caso.proporcion, 6)
    expect(f.image.width).toBeGreaterThan(8)
  })

  it('las rendijas están dentro del disco y el disco cabe en un A4', () => {
    for (const dibujos of PHENAKISTOSCOPE_FRAME_COUNTS) {
      const f = phenakistoscopeLayout(dibujos, 4 / 3)
      expect(f.slit.depth).toBeGreaterThan(8)
      expect(f.radius - f.slit.depth).toBeGreaterThan(0)
      expect(f.radius * 2).toBeLessThanOrEqual(A4.short - PAGE_MARGIN * 2)
      // Entre rendija y rendija tiene que quedar cartulina de sobra
      const separacion = (2 * Math.PI * (f.radius - f.slit.depth)) / dibujos
      expect(separacion).toBeGreaterThan(f.slit.width * 4)
    }
  })

  it('los sectores completan la vuelta', () => {
    for (const dibujos of PHENAKISTOSCOPE_FRAME_COUNTS) {
      expect(phenakistoscopeLayout(dibujos, 1).sectorAngle * dibujos).toBeCloseTo(Math.PI * 2, 9)
    }
  })
})

describe('folioscopio', () => {
  const casos = FLIPBOOK_FRAME_COUNTS.flatMap((dibujos) => PROPORCIONES.map((proporcion) => ({ dibujos, proporcion })))

  it.each(casos)('$dibujos hojas, proporción $proporcion: las tarjetas llenan hojas enteras y caben en un A4', (caso) => {
    const f = flipbookLayout(caso.dibujos, caso.proporcion)

    expect(caso.dibujos % f.cardsPerSheet).toBe(0)
    expect(f.sheetCount).toBe(caso.dibujos / f.cardsPerSheet)
    expect(f.origin.x + f.columns * f.card.width).toBeLessThanOrEqual(A4.short - PAGE_MARGIN + 1e-9)
    expect(f.origin.y + f.rows * f.card.height).toBeLessThanOrEqual(A4.long - PAGE_MARGIN)
  })

  it.each(casos)('$dibujos hojas, proporción $proporcion: el dibujo no se deforma ni pisa el margen de grapado', (caso) => {
    const f = flipbookLayout(caso.dibujos, caso.proporcion)

    expect(f.image.width / f.image.height).toBeCloseTo(caso.proporcion, 6)
    expect(f.image.width).toBeLessThanOrEqual(f.card.width - f.bindingWidth)
    expect(f.image.height).toBeLessThanOrEqual(f.card.height)
    expect(f.bindingWidth).toBeGreaterThanOrEqual(15)
  })

  it('las tarjetas tienen un tamaño cómodo para pasarlas con el pulgar', () => {
    const f = flipbookLayout(20, 4 / 3)
    expect(f.card.width).toBeGreaterThan(80)
    expect(f.card.height).toBeGreaterThan(40)
    expect(f.image.width).toBeGreaterThan(50)
  })
})

describe('taumatropo', () => {
  it.each(PROPORCIONES)('proporción %s: el dibujo cabe dentro del círculo y no se deforma', (proporcion) => {
    const t = thaumatropeLayout(proporcion)
    const mediaDiagonal = Math.hypot(t.image.width / 2, t.image.height / 2)

    expect(t.image.width / t.image.height).toBeCloseTo(proporcion, 6)
    expect(mediaDiagonal).toBeLessThan(t.radius)
  })

  it.each(PROPORCIONES)('proporción %s: el dibujo no llega a la zona por donde se dobla', (proporcion) => {
    const t = thaumatropeLayout(proporcion)
    expect(t.image.height / 2).toBeLessThan(t.foldDistance)
  })

  it('los dos círculos se doblan por un tramo recto y caben en un A4', () => {
    const t = thaumatropeLayout(4 / 3)

    // El tramo de doblez es una cuerda del círculo
    expect(Math.hypot(t.foldLength / 2, t.foldDistance)).toBeCloseTo(t.radius, 9)
    expect(t.foldLength).toBeGreaterThanOrEqual(20)
    expect(2 * t.radius + 2 * t.foldDistance).toBeLessThan(A4.long - 100)
    expect(t.radius * 2).toBeLessThan(A4.short - PAGE_MARGIN * 2)
  })

  it('los agujeros del cordel están dentro del disco, a los lados', () => {
    const t = thaumatropeLayout(4 / 3)
    expect(t.holeOffset + t.holeRadius).toBeLessThan(t.radius)
    expect(t.holeOffset).toBeGreaterThan(t.radius * 0.7)
  })
})

describe('efecto de las rendijas', () => {
  it('con rendijas el juguete solo se ve a saltos de un dibujo entero', () => {
    expect(toyPosition(0, 10, true)).toBe(0)
    expect(toyPosition(99, 10, true)).toBe(0)
    expect(toyPosition(100, 10, true)).toBe(1)
    expect(toyPosition(1234, 10, true)).toBe(12)
  })

  it('sin rendijas se ve moverse de forma continua', () => {
    expect(toyPosition(50, 10, false)).toBeCloseTo(0.5, 9)
    expect(toyPosition(1234, 10, false)).toBeCloseTo(12.34, 9)
  })
})
