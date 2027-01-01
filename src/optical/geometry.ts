/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Geometría de los juguetes ópticos. Todas las medidas están en milímetros
// reales de papel: lo que aquí mide 84 mm, impreso al 100 % mide 84 mm.

export const A4 = { short: 210, long: 297 }
export const PAGE_MARGIN = 10

export const ZOETROPE_FRAME_COUNTS = [8, 10, 12] as const
export const PHENAKISTOSCOPE_FRAME_COUNTS = [8, 10, 12, 16] as const

export type ZoetropeSize = 'small' | 'large'

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value))
}

// ── Zoótropo ────────────────────────────────────────────────────────────
//
// La pared del tambor es una tira: arriba la franja de rendijas, debajo la
// franja de dibujos (que queda por dentro) y, colgando, las pestañas que se
// pegan a la base. La tira se cierra con una pestaña lateral.

export interface ZoetropePiece {
  firstCell: number
  cellCount: number
  length: number
}

export interface ZoetropeLayout {
  frameCount: number
  size: ZoetropeSize
  cellWidth: number
  wallLength: number
  diameter: number
  pieces: ZoetropePiece[]
  glueTabWidth: number
  baseTabHeight: number
  baseTabWidth: number
  imageBandHeight: number
  slitBandHeight: number
  wallHeight: number
  slit: { width: number; height: number; top: number }
  image: { width: number; height: number }
}

const GLUE_TAB_WIDTH = 10
const BASE_TAB_HEIGHT = 10
const IMAGE_PADDING = 2
const SLIT_MARGIN = 4

export function zoetropeLayout(frameCount: number, size: ZoetropeSize, aspect: number): ZoetropeLayout {
  const pieceCount = size === 'large' ? 2 : 1
  if (frameCount < 2 || frameCount % pieceCount !== 0) {
    throw new Error(`El zoótropo ${size === 'large' ? 'grande' : 'pequeño'} no admite ${frameCount} dibujos`)
  }

  const cellsPerPiece = frameCount / pieceCount
  const usableLength = A4.long - PAGE_MARGIN * 2 - GLUE_TAB_WIDTH
  const cellWidth = Math.floor(usableLength / cellsPerPiece)
  const wallLength = cellWidth * frameCount

  // El dibujo ocupa su hueco a lo ancho; si es muy alto se limita por altura.
  const maxImageHeight = size === 'large' ? 66 : 41
  const safeAspect = aspect > 0 ? aspect : 4 / 3
  let imageWidth = cellWidth - IMAGE_PADDING
  let imageHeight = imageWidth / safeAspect
  if (imageHeight > maxImageHeight) {
    imageHeight = maxImageHeight
    imageWidth = imageHeight * safeAspect
  }

  const slitHeight = clamp(Math.round(imageHeight), 18, 40)
  const imageBandHeight = imageHeight + IMAGE_PADDING * 2
  const slitBandHeight = slitHeight + SLIT_MARGIN * 2

  return {
    frameCount,
    size,
    cellWidth,
    wallLength,
    diameter: wallLength / Math.PI,
    pieces: Array.from({ length: pieceCount }, (_, index) => ({
      firstCell: index * cellsPerPiece,
      cellCount: cellsPerPiece,
      length: cellsPerPiece * cellWidth
    })),
    glueTabWidth: GLUE_TAB_WIDTH,
    baseTabHeight: BASE_TAB_HEIGHT,
    baseTabWidth: cellWidth / Math.max(1, Math.round(cellWidth / 11)),
    imageBandHeight,
    slitBandHeight,
    wallHeight: slitBandHeight + imageBandHeight,
    slit: { width: size === 'large' ? 4 : 3, height: slitHeight, top: SLIT_MARGIN },
    image: { width: imageWidth, height: imageHeight }
  }
}

// ── Fenaquistiscopio ────────────────────────────────────────────────────
//
// Un disco dividido en sectores iguales. En cada sector va un dibujo con la
// base hacia el centro; en el borde, entre dibujo y dibujo, una rendija.

export interface PhenakistoscopeLayout {
  frameCount: number
  radius: number
  hubRadius: number
  sectorAngle: number
  slit: { width: number; depth: number }
  imageInnerRadius: number
  imageOuterRadius: number
  // Rectángulo del dibujo: su base está a baseRadius del centro, centrada en el eje del sector
  image: { width: number; height: number; baseRadius: number }
}

const DISC_RADIUS = 95
const SLIT_DEPTH = 14
const IMAGE_INNER_RADIUS = 20
const IMAGE_SHRINK = 0.94

export function phenakistoscopeLayout(frameCount: number, aspect: number): PhenakistoscopeLayout {
  if (frameCount < 3) {
    throw new Error(`El fenaquistiscopio no admite ${frameCount} dibujos`)
  }

  const sectorAngle = (Math.PI * 2) / frameCount
  const safeAspect = aspect > 0 ? aspect : 4 / 3
  const tangent = Math.tan(sectorAngle / 2)
  const outer = DISC_RADIUS - SLIT_DEPTH - 3
  const inner = IMAGE_INNER_RADIUS

  // Mayor rectángulo que cabe en el sector: las esquinas de abajo tocan los
  // lados del sector y las de arriba el círculo exterior.
  let width = outer / Math.sqrt(0.25 + (1 / (2 * tangent) + 1 / safeAspect) ** 2)
  let baseRadius = width / (2 * tangent)

  if (baseRadius < inner) {
    // El sector es tan ancho que manda el hueco central: se apoya en él.
    baseRadius = inner
    const a = 0.25 + 1 / safeAspect ** 2
    const b = (2 * inner) / safeAspect
    const c = inner ** 2 - outer ** 2
    width = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a)
  }

  // Se encoge un poco alrededor de su centro para dejar aire entre dibujos.
  const fullHeight = width / safeAspect
  const centerRadius = baseRadius + fullHeight / 2
  const shrunkWidth = width * IMAGE_SHRINK
  const shrunkHeight = fullHeight * IMAGE_SHRINK

  return {
    frameCount,
    radius: DISC_RADIUS,
    hubRadius: 4,
    sectorAngle,
    slit: { width: 3, depth: SLIT_DEPTH },
    imageInnerRadius: inner,
    imageOuterRadius: outer,
    image: { width: shrunkWidth, height: shrunkHeight, baseRadius: centerRadius - shrunkHeight / 2 }
  }
}

// Esquinas del dibujo de un sector en coordenadas del sector: x a lo ancho,
// y = distancia al centro del disco medida sobre el eje del sector.
export function phenakistoscopeImageCorners(layout: PhenakistoscopeLayout) {
  const { width, height, baseRadius } = layout.image
  return [
    { x: -width / 2, y: baseRadius },
    { x: width / 2, y: baseRadius },
    { x: width / 2, y: baseRadius + height },
    { x: -width / 2, y: baseRadius + height }
  ]
}

// ── Folioscopio ─────────────────────────────────────────────────────────
//
// Un librito: una tarjeta por dibujo, todas del mismo tamaño. A la izquierda,
// un margen por donde se grapan; el dibujo va a la derecha, que es la parte
// que se ve al pasar las hojas.

export const FLIPBOOK_FRAME_COUNTS = [20, 30, 40] as const

export interface FlipbookLayout {
  frameCount: number
  columns: number
  rows: number
  cardsPerSheet: number
  sheetCount: number
  // Esquina superior izquierda de la rejilla de tarjetas en la hoja
  origin: { x: number; y: number }
  card: { width: number; height: number }
  bindingWidth: number
  image: { width: number; height: number }
}

const FLIPBOOK_TOP = 52
const FLIPBOOK_BOTTOM = 12

export function flipbookLayout(frameCount: number, aspect: number): FlipbookLayout {
  if (frameCount < 2) throw new Error(`El folioscopio no admite ${frameCount} dibujos`)

  const columns = 2
  const rows = 5
  const card = {
    width: (A4.short - PAGE_MARGIN * 2) / columns,
    height: (A4.long - FLIPBOOK_TOP - FLIPBOOK_BOTTOM) / rows
  }
  const bindingWidth = 22
  const safeAspect = aspect > 0 ? aspect : 4 / 3
  const maxWidth = card.width - bindingWidth - IMAGE_PADDING * 2
  const maxHeight = card.height - IMAGE_PADDING * 2
  const width = Math.min(maxWidth, maxHeight * safeAspect)

  return {
    frameCount,
    columns,
    rows,
    cardsPerSheet: columns * rows,
    sheetCount: Math.ceil(frameCount / (columns * rows)),
    origin: { x: PAGE_MARGIN, y: FLIPBOOK_TOP },
    card,
    bindingWidth,
    image: { width, height: width / safeAspect }
  }
}

// ── Taumatropo ──────────────────────────────────────────────────────────
//
// Un disco con un dibujo por cada cara. Se imprime como dos círculos unidos
// por un tramo recto: se dobla por ahí y quedan espalda con espalda. Con un
// cordel a cada lado, al girar deprisa el ojo junta los dos dibujos.

export interface ThaumatropeLayout {
  radius: number
  // Tramo recto que comparten los dos círculos y por el que se dobla
  foldLength: number
  // Distancia del centro de cada círculo a la línea de doblez
  foldDistance: number
  // Agujeros para el cordel: a esta distancia del centro, a izquierda y derecha
  holeOffset: number
  holeRadius: number
  image: { width: number; height: number }
}

export function thaumatropeLayout(aspect: number): ThaumatropeLayout {
  const radius = 45
  const foldLength = 30
  const safeAspect = aspect > 0 ? aspect : 4 / 3
  // Mayor rectángulo que cabe en el círculo, dejando sitio a los agujeros
  const usableRadius = radius - 5
  const height = (2 * usableRadius) / Math.sqrt(1 + safeAspect ** 2)

  return {
    radius,
    foldLength,
    foldDistance: Math.sqrt(radius ** 2 - (foldLength / 2) ** 2),
    holeOffset: radius - 5,
    holeRadius: 1.5,
    image: { width: height * safeAspect, height }
  }
}

// ── Efecto estroboscópico (simulador) ───────────────────────────────────
//
// Posición del juguete medida en «dibujos avanzados». Con rendijas el ojo
// solo ve el juguete cuando una rendija pasa por delante, es decir, a saltos
// de un dibujo entero; sin rendijas lo ve moverse de forma continua.

export function toyPosition(elapsedMs: number, drawingsPerSecond: number, withSlits: boolean) {
  const position = (Math.max(0, elapsedMs) / 1000) * drawingsPerSecond
  return withSlits ? Math.floor(position) : position
}
