/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import { PDFDocument } from 'pdf-lib'
import { buildFlipbookPdf, buildPhenakistoscopePdf, buildThaumatropePdf, buildZoetropePdf } from '../optical/pdf'
import type { ToyImage } from '../optical/pdf'
import { sampleLoop } from '../optical/loop'

// JPEG real de 8×6 px (proporción 4:3)
const JPEG_BASE64 =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAGAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCaiiivGPaP/9k='

function jpegDePrueba(width = 8, height = 6): ToyImage {
  const bytes = Uint8Array.from(atob(JPEG_BASE64), (char) => char.charCodeAt(0))
  return { bytes, width, height }
}

const MM = 72 / 25.4
const A4_CORTO = 210 * MM
const A4_LARGO = 297 * MM

async function hojas(pdf: Uint8Array) {
  const doc = await PDFDocument.load(pdf)
  return doc.getPages().map((page) => page.getSize())
}

describe('plantilla del zoótropo', () => {
  it('el pequeño de 12 dibujos cabe en una sola hoja A4 apaisada', async () => {
    const imagen = jpegDePrueba()
    const pdf = await buildZoetropePdf(Array(12).fill(imagen), 'small', { title: 'Pelota' })

    const paginas = await hojas(pdf)
    expect(paginas).toHaveLength(1)
    expect(paginas[0].width).toBeCloseTo(A4_LARGO, 3)
    expect(paginas[0].height).toBeCloseTo(A4_CORTO, 3)
  })

  it('el grande ocupa dos tiras y una hoja para la base', async () => {
    const imagen = jpegDePrueba()
    const pdf = await buildZoetropePdf(Array(12).fill(imagen), 'large')

    expect(await hojas(pdf)).toHaveLength(3)
  })

  it('con fotos verticales la base pasa a una hoja propia en vez de salirse del papel', async () => {
    const imagen = jpegDePrueba(6, 8)
    const pdf = await buildZoetropePdf(Array(8).fill(imagen), 'small')

    expect(await hojas(pdf)).toHaveLength(2)
  })

  it('admite 8, 10 y 12 dibujos en los dos tamaños', async () => {
    const imagen = jpegDePrueba()
    for (const dibujos of [8, 10, 12]) {
      for (const tamano of ['small', 'large'] as const) {
        const pdf = await buildZoetropePdf(Array(dibujos).fill(imagen), tamano)
        expect(pdf.byteLength).toBeGreaterThan(1000)
      }
    }
  })
})

describe('plantilla del fenaquistiscopio', () => {
  it('es una sola hoja A4 vertical para 8, 10, 12 y 16 dibujos', async () => {
    const imagen = jpegDePrueba()
    for (const dibujos of [8, 10, 12, 16]) {
      const paginas = await hojas(await buildPhenakistoscopePdf(Array(dibujos).fill(imagen)))
      expect(paginas).toHaveLength(1)
      expect(paginas[0].width).toBeCloseTo(A4_CORTO, 3)
      expect(paginas[0].height).toBeCloseTo(A4_LARGO, 3)
    }
  })
})

describe('plantilla del folioscopio', () => {
  it('diez tarjetas por hoja A4 vertical: 20, 30 y 40 hojas ocupan 2, 3 y 4', async () => {
    const imagen = jpegDePrueba()
    for (const [dibujos, esperadas] of [[20, 2], [30, 3], [40, 4]]) {
      const paginas = await hojas(await buildFlipbookPdf(Array(dibujos).fill(imagen), { title: 'Librito' }))
      expect(paginas).toHaveLength(esperadas)
      expect(paginas[0].width).toBeCloseTo(A4_CORTO, 3)
    }
  })

  it('admite fotos verticales', async () => {
    const pdf = await buildFlipbookPdf(Array(20).fill(jpegDePrueba(6, 8)))
    expect(await hojas(pdf)).toHaveLength(2)
  })
})

describe('plantilla del taumatropo', () => {
  it('las dos caras caben en una sola hoja A4 vertical', async () => {
    const paginas = await hojas(await buildThaumatropePdf([jpegDePrueba(), jpegDePrueba()], { title: 'Pájaro y jaula' }))
    expect(paginas).toHaveLength(1)
    expect(paginas[0].height).toBeCloseTo(A4_LARGO, 3)
  })

  it('vale usar la misma foto en las dos caras', async () => {
    const foto = jpegDePrueba()
    const pdf = await buildThaumatropePdf([foto, foto])
    expect(pdf.byteLength).toBeGreaterThan(1000)
  })
})

describe('casos que no deben romper el PDF', () => {
  it('un nombre de proyecto con emojis u otros alfabetos no hace fallar la plantilla', async () => {
    const imagen = jpegDePrueba()
    const pdf = await buildPhenakistoscopePdf(Array(8).fill(imagen), { title: 'Mi corto 🎬 ñandú 日本' })
    expect(pdf.byteLength).toBeGreaterThan(1000)
  })

  it('cuando una foto se repite solo se guarda una vez en el archivo', async () => {
    const repetida = jpegDePrueba()
    const distintas = Array.from({ length: 12 }, () => jpegDePrueba())

    const conRepetidas = await buildZoetropePdf(sampleLoop([repetida], 12), 'small')
    const sinRepetir = await buildZoetropePdf(distintas, 'small')

    expect(conRepetidas.byteLength).toBeLessThan(sinRepetir.byteLength)
  })
})
