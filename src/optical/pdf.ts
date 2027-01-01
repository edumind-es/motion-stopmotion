/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Plantillas imprimibles de los juguetes ópticos, dibujadas con líneas (no
// como una foto escalada) y a tamaño real. No toca el navegador: recibe
// imágenes JPEG en bytes y devuelve los bytes del PDF.

import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib'
import type { PDFFont, PDFImage, PDFPage } from 'pdf-lib'
import { A4, PAGE_MARGIN, flipbookLayout, phenakistoscopeLayout, thaumatropeLayout, zoetropeLayout } from './geometry'
import type { ZoetropeLayout, ZoetropePiece, ZoetropeSize } from './geometry'
import { t } from '../i18n'

export interface ToyImage {
  bytes: Uint8Array
  width: number
  height: number
}

export interface ToyPdfOptions {
  // Nombre del proyecto, para el encabezado
  title?: string
}

const MM = 72 / 25.4
const INK = rgb(0, 0, 0)
const SOFT = rgb(0.42, 0.42, 0.42)
const FAINT = rgb(0.75, 0.75, 0.75)
const CUTOUT = rgb(0.82, 0.82, 0.82)

type Stroke = 'cut' | 'fold' | 'guide'

const STROKES: Record<Stroke, { color: ReturnType<typeof rgb>; width: number; dash?: number[] }> = {
  cut: { color: INK, width: 0.7 },
  fold: { color: SOFT, width: 0.6, dash: [3, 2] },
  guide: { color: FAINT, width: 0.35 }
}

interface Point {
  x: number
  y: number
}

// Hoja con coordenadas en milímetros y origen arriba a la izquierda, que es
// como se piensa una plantilla; pdf-lib trabaja en puntos y desde abajo.
interface Sheet {
  page: PDFPage
  width: number
  height: number
  regular: PDFFont
  bold: PDFFont
  encodable: Set<number>
}

interface Fonts {
  regular: PDFFont
  bold: PDFFont
  encodable: Set<number>
}

function addSheet(doc: PDFDocument, fonts: Fonts, landscape: boolean): Sheet {
  const width = landscape ? A4.long : A4.short
  const height = landscape ? A4.short : A4.long
  const page = doc.addPage([width * MM, height * MM])
  return { page, width, height, ...fonts }
}

const px = (mm: number) => mm * MM
const py = (sheet: Sheet, mm: number) => (sheet.height - mm) * MM

// La tipografía estándar del PDF no tiene emojis ni otros alfabetos: lo que
// no pueda escribir se sustituye, en vez de hacer fallar todo el documento.
function printable(sheet: Sheet, value: string) {
  return Array.from(value, (char) => (sheet.encodable.has(char.codePointAt(0)!) ? char : '?')).join('')
}

function line(sheet: Sheet, a: Point, b: Point, stroke: Stroke) {
  const style = STROKES[stroke]
  sheet.page.drawLine({
    start: { x: px(a.x), y: py(sheet, a.y) },
    end: { x: px(b.x), y: py(sheet, b.y) },
    thickness: style.width,
    color: style.color,
    dashArray: style.dash
  })
}

function polygon(sheet: Sheet, points: Point[], stroke: Stroke, fill?: ReturnType<typeof rgb>) {
  const style = STROKES[stroke]
  const path = points.map((p, index) => `${index === 0 ? 'M' : 'L'} ${px(p.x).toFixed(3)} ${px(p.y).toFixed(3)}`).join(' ') + ' Z'
  sheet.page.drawSvgPath(path, {
    x: 0,
    y: sheet.height * MM,
    borderColor: style.color,
    borderWidth: style.width,
    borderDashArray: style.dash,
    color: fill
  })
}

function circle(sheet: Sheet, center: Point, radius: number, stroke: Stroke) {
  const style = STROKES[stroke]
  sheet.page.drawCircle({
    x: px(center.x),
    y: py(sheet, center.y),
    size: px(radius),
    borderColor: style.color,
    borderWidth: style.width,
    borderDashArray: style.dash
  })
}

function arrow(sheet: Sheet, from: Point, to: Point) {
  line(sheet, from, to, 'cut')
  const angle = Math.atan2(to.y - from.y, to.x - from.x)
  for (const side of [-1, 1]) {
    const wing = angle + Math.PI + side * 0.5
    line(sheet, to, { x: to.x + Math.cos(wing) * 2.4, y: to.y + Math.sin(wing) * 2.4 }, 'cut')
  }
}

interface TextStyle {
  size: number
  bold?: boolean
  color?: ReturnType<typeof rgb>
  align?: 'left' | 'center' | 'right'
  rotate?: number
}

function textWidth(sheet: Sheet, value: string, style: TextStyle) {
  const font = style.bold ? sheet.bold : sheet.regular
  return font.widthOfTextAtSize(printable(sheet, value), style.size) / MM
}

// (x, y) es el punto de la línea base; con align se ancla al centro o a la derecha
function text(sheet: Sheet, value: string, at: Point, style: TextStyle) {
  const safe = printable(sheet, value)
  const width = textWidth(sheet, safe, style)
  const shift = style.align === 'center' ? width / 2 : style.align === 'right' ? width : 0
  sheet.page.drawText(safe, {
    x: px(at.x - (style.rotate ? 0 : shift)),
    y: py(sheet, at.y + (style.rotate ? shift : 0)),
    size: style.size,
    font: style.bold ? sheet.bold : sheet.regular,
    color: style.color ?? INK,
    rotate: style.rotate ? degrees(style.rotate) : undefined
  })
}

function wrap(sheet: Sheet, value: string, maxWidth: number, style: TextStyle) {
  const lines: string[] = []
  let current = ''
  for (const word of value.split(/\s+/)) {
    const candidate = current ? `${current} ${word}` : word
    if (current && textWidth(sheet, candidate, style) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current) lines.push(current)
  return lines
}

// Escribe los pasos numerados y devuelve la y donde termina
function steps(sheet: Sheet, items: string[], at: Point, maxWidth: number) {
  const style: TextStyle = { size: 9 }
  const lineHeight = 4.3
  let y = at.y
  text(sheet, t('pdf.howTo'), { x: at.x, y }, { size: 10.5, bold: true })
  y += 6
  items.forEach((item, index) => {
    text(sheet, `${index + 1}.`, { x: at.x, y }, { size: 9, bold: true })
    for (const row of wrap(sheet, item, maxWidth - 6, style)) {
      text(sheet, row, { x: at.x + 6, y }, style)
      y += lineHeight
    }
    y += 1.2
  })
  return y
}

function header(sheet: Sheet, toyName: string, options: ToyPdfOptions, detail: string) {
  const title = options.title ? `${toyName} · ${options.title}` : toyName
  text(sheet, title, { x: PAGE_MARGIN, y: 15 }, { size: 14, bold: true })
  text(sheet, detail, { x: PAGE_MARGIN, y: 20 }, { size: 8.5, color: SOFT })

  // Regla de control: si no mide 5 cm, la impresora ha cambiado la escala
  const right = sheet.width - PAGE_MARGIN
  const y = 13
  line(sheet, { x: right - 50, y }, { x: right, y }, 'cut')
  for (let tick = 0; tick <= 50; tick += 10) {
    line(sheet, { x: right - 50 + tick, y: y - 2 }, { x: right - 50 + tick, y: y + 2 }, 'cut')
  }
  text(sheet, t('pdf.ruler'), { x: right - 25, y: y + 6 }, { size: 8, align: 'center' })
}

function footer(sheet: Sheet, current: number, total: number, legend = t('pdf.legend')) {
  const y = sheet.height - 6
  text(sheet, legend, { x: PAGE_MARGIN, y }, { size: 7.5, color: SOFT })
  text(sheet, t('pdf.sheet', { current, total }), { x: sheet.width - PAGE_MARGIN, y }, { size: 7.5, color: SOFT, align: 'right' })
}

async function embedImages(doc: PDFDocument, images: ToyImage[]) {
  // Si hay menos fotos que huecos, la misma foto se repite: se incrusta una sola vez
  const cache = new Map<ToyImage, PDFImage>()
  const embedded: PDFImage[] = []
  for (const image of images) {
    let pdfImage = cache.get(image)
    if (!pdfImage) {
      pdfImage = await doc.embedJpg(image.bytes)
      cache.set(image, pdfImage)
    }
    embedded.push(pdfImage)
  }
  return embedded
}

async function createDocument(toyName: string, options: ToyPdfOptions) {
  const doc = await PDFDocument.create()
  doc.setTitle(options.title ? `${toyName} · ${options.title}` : toyName)
  doc.setCreator('Motion EDUmind')
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const fonts: Fonts = { regular, bold, encodable: new Set(regular.getCharacterSet()) }
  return { doc, fonts }
}

function aspectOf(images: ToyImage[]) {
  const first = images[0]
  return first && first.height > 0 ? first.width / first.height : 4 / 3
}

// ── Zoótropo ────────────────────────────────────────────────────────────

const CONTENT_TOP = 27
const TAB_SLANT = 1.5

function drawWallPiece(sheet: Sheet, layout: ZoetropeLayout, piece: ZoetropePiece, images: PDFImage[]) {
  const left = PAGE_MARGIN
  const right = left + piece.length
  const top = CONTENT_TOP
  const imageTop = top + layout.slitBandHeight
  const foldY = top + layout.wallHeight
  const tabBottom = foldY + layout.baseTabHeight
  const tabsPerPiece = Math.round(piece.length / layout.baseTabWidth)

  // Contorno de corte: borde superior, pestaña lateral y dientes de la base
  const outline: Point[] = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right + layout.glueTabWidth, y: top + 3 },
    { x: right + layout.glueTabWidth, y: foldY - 3 },
    { x: right, y: foldY }
  ]
  for (let tab = tabsPerPiece - 1; tab >= 0; tab -= 1) {
    const tabLeft = left + tab * layout.baseTabWidth
    const tabRight = tabLeft + layout.baseTabWidth
    outline.push(
      { x: tabRight - TAB_SLANT, y: tabBottom },
      { x: tabLeft + TAB_SLANT, y: tabBottom },
      { x: tabLeft, y: foldY }
    )
  }
  polygon(sheet, outline, 'cut')

  line(sheet, { x: left, y: foldY }, { x: right, y: foldY }, 'fold')
  line(sheet, { x: right, y: top }, { x: right, y: foldY }, 'fold')
  text(sheet, t('pdf.glue'), { x: right + layout.glueTabWidth / 2 + 1.2, y: top + layout.wallHeight / 2 }, {
    size: 7.5,
    color: SOFT,
    rotate: 90,
    align: 'center'
  })

  for (let cell = 0; cell < piece.cellCount; cell += 1) {
    const cellLeft = left + cell * layout.cellWidth
    const center = cellLeft + layout.cellWidth / 2
    const frame = piece.firstCell + cell

    const slitLeft = center - layout.slit.width / 2
    const slitTop = top + layout.slit.top
    polygon(
      sheet,
      [
        { x: slitLeft, y: slitTop },
        { x: slitLeft + layout.slit.width, y: slitTop },
        { x: slitLeft + layout.slit.width, y: slitTop + layout.slit.height },
        { x: slitLeft, y: slitTop + layout.slit.height }
      ],
      'cut',
      CUTOUT
    )

    const imageY = imageTop + (layout.imageBandHeight - layout.image.height) / 2
    sheet.page.drawImage(images[frame], {
      x: px(center - layout.image.width / 2),
      y: py(sheet, imageY + layout.image.height),
      width: px(layout.image.width),
      height: px(layout.image.height)
    })

    // El número va en la pestaña, que queda escondida bajo la base
    text(sheet, String(frame + 1), { x: cellLeft + layout.baseTabWidth / 2, y: foldY + 6.5 }, {
      size: 7,
      color: SOFT,
      align: 'center'
    })
  }

  // Sentido de giro: los dibujos tienen que pasar de mayor a menor
  const arrowY = top + layout.slit.top + layout.slit.height / 2
  for (const boundary of [1, piece.cellCount - 1]) {
    const x = left + boundary * layout.cellWidth
    arrow(sheet, { x: x + 4.5, y: arrowY }, { x: x - 4.5, y: arrowY })
  }

  return tabBottom
}

function drawBase(sheet: Sheet, layout: ZoetropeLayout, center: Point) {
  const radius = layout.diameter / 2
  circle(sheet, center, radius, 'cut')
  circle(sheet, center, radius - layout.baseTabHeight, 'guide')
  line(sheet, { x: center.x - 4, y: center.y }, { x: center.x + 4, y: center.y }, 'cut')
  line(sheet, { x: center.x, y: center.y - 4 }, { x: center.x, y: center.y + 4 }, 'cut')
  circle(sheet, center, 1.2, 'cut')
  text(sheet, t('pdf.base'), { x: center.x, y: center.y + 12 }, { size: 9, bold: true, color: SOFT, align: 'center' })

  const hint = wrap(sheet, t('pdf.baseHint'), radius * 1.1, { size: 7 })
  hint.forEach((row, index) => {
    text(sheet, row, { x: center.x, y: center.y + 16.5 + index * 3.2 }, { size: 7, color: SOFT, align: 'center' })
  })
}

export async function buildZoetropePdf(images: ToyImage[], size: ZoetropeSize, options: ToyPdfOptions = {}) {
  const layout = zoetropeLayout(images.length, size, aspectOf(images))
  const toyName = t('toy.zoetrope.name')
  const { doc, fonts } = await createDocument(toyName, options)
  const embedded = await embedImages(doc, images)
  const sheets: Sheet[] = []

  let wallBottom = CONTENT_TOP
  layout.pieces.forEach((piece, index) => {
    const sheet = addSheet(doc, fonts, true)
    sheets.push(sheet)
    const detail = layout.pieces.length > 1
      ? `${t('pdf.wallPiece', { current: index + 1, total: layout.pieces.length })} · ${t('pdf.printAtRealSize')}`
      : t('pdf.printAtRealSize')
    header(sheet, toyName, options, detail)
    wallBottom = drawWallPiece(sheet, layout, piece, embedded)
  })

  // La base va debajo de la tira si cabe; si no, en una hoja propia
  const usableBottom = A4.short - PAGE_MARGIN - 6
  let baseSheet = sheets[sheets.length - 1]
  let baseTop = wallBottom + 8
  if (layout.pieces.length > 1 || baseTop + layout.diameter > usableBottom) {
    baseSheet = addSheet(doc, fonts, true)
    sheets.push(baseSheet)
    header(baseSheet, toyName, options, t('pdf.printAtRealSize'))
    baseTop = CONTENT_TOP
  }

  const radius = layout.diameter / 2
  drawBase(baseSheet, layout, { x: PAGE_MARGIN + radius, y: baseTop + radius })
  const stepsLeft = PAGE_MARGIN + layout.diameter + 12
  const assembly = [
    t('toy.zoetrope.step1'),
    t('toy.zoetrope.step2'),
    t('toy.zoetrope.step3'),
    t('toy.zoetrope.step4'),
    t(layout.pieces.length > 1 ? 'toy.zoetrope.step5.twoPieces' : 'toy.zoetrope.step5.onePiece'),
    t('toy.zoetrope.step6'),
    t('toy.zoetrope.step7'),
    t('toy.zoetrope.step8')
  ]
  steps(baseSheet, assembly, { x: stepsLeft, y: baseTop + 5 }, baseSheet.width - PAGE_MARGIN - stepsLeft)

  sheets.forEach((sheet, index) => footer(sheet, index + 1, sheets.length))
  return await doc.save()
}

// ── Fenaquistiscopio ────────────────────────────────────────────────────

export async function buildPhenakistoscopePdf(images: ToyImage[], options: ToyPdfOptions = {}) {
  const layout = phenakistoscopeLayout(images.length, aspectOf(images))
  const toyName = t('toy.phenakistoscope.name')
  const { doc, fonts } = await createDocument(toyName, options)
  const embedded = await embedImages(doc, images)
  const sheet = addSheet(doc, fonts, false)
  header(sheet, toyName, options, t('pdf.printAtRealSize'))

  const center: Point = { x: sheet.width / 2, y: CONTENT_TOP + layout.radius }
  // Punto a una distancia del centro y un ángulo medido desde las 12, en sentido horario
  const polar = (radius: number, angle: number, sideways = 0): Point => ({
    x: center.x + Math.sin(angle) * radius + Math.cos(angle) * sideways,
    y: center.y - Math.cos(angle) * radius + Math.sin(angle) * sideways
  })

  circle(sheet, center, layout.radius, 'cut')

  const slitInner = layout.radius - layout.slit.depth
  for (let frame = 0; frame < layout.frameCount; frame += 1) {
    const axis = frame * layout.sectorAngle
    const boundary = axis + layout.sectorAngle / 2
    const { width, height, baseRadius } = layout.image

    // El dibujo se apoya con la base hacia el centro
    const corner = polar(baseRadius, axis, -width / 2)
    sheet.page.drawImage(embedded[frame], {
      x: px(corner.x),
      y: py(sheet, corner.y),
      width: px(width),
      height: px(height),
      rotate: degrees((-axis * 180) / Math.PI)
    })

    const label = polar(baseRadius - 3.2, axis)
    text(sheet, String(frame + 1), { x: label.x, y: label.y + 1 }, { size: 6.5, color: SOFT, align: 'center' })

    line(sheet, polar(12, boundary), polar(slitInner, boundary), 'guide')

    // Rendija: una muesca abierta en el borde, entre dibujo y dibujo
    const half = layout.slit.width / 2
    polygon(
      sheet,
      [
        polar(slitInner, boundary, -half),
        polar(layout.radius + 0.4, boundary, -half),
        polar(layout.radius + 0.4, boundary, half),
        polar(slitInner, boundary, half)
      ],
      'cut',
      CUTOUT
    )
  }

  circle(sheet, center, layout.hubRadius, 'guide')
  line(sheet, { x: center.x - 5, y: center.y }, { x: center.x + 5, y: center.y }, 'cut')
  line(sheet, { x: center.x, y: center.y - 5 }, { x: center.x, y: center.y + 5 }, 'cut')
  circle(sheet, center, 1.2, 'cut')

  // Sentido de giro: los dibujos tienen que pasar de mayor a menor
  arrow(sheet, { x: center.x + 6, y: center.y - 9.5 }, { x: center.x - 6, y: center.y - 9.5 })

  const assembly = [
    t('toy.phenakistoscope.step1'),
    t('toy.phenakistoscope.step2'),
    t('toy.phenakistoscope.step3'),
    t('toy.phenakistoscope.step4'),
    t('toy.phenakistoscope.step5'),
    t('toy.phenakistoscope.step6')
  ]
  steps(sheet, assembly, { x: PAGE_MARGIN, y: CONTENT_TOP + layout.radius * 2 + 10 }, sheet.width - PAGE_MARGIN * 2)
  footer(sheet, 1, 1)
  return await doc.save()
}

// ── Folioscopio ─────────────────────────────────────────────────────────

export async function buildFlipbookPdf(images: ToyImage[], options: ToyPdfOptions = {}) {
  const layout = flipbookLayout(images.length, aspectOf(images))
  const toyName = t('toy.flipbook.name')
  const { doc, fonts } = await createDocument(toyName, options)
  const embedded = await embedImages(doc, images)
  const sheets: Sheet[] = []
  const assembly = [t('toy.flipbook.step1'), t('toy.flipbook.step2'), t('toy.flipbook.step3'), t('toy.flipbook.step4')]

  for (let sheetIndex = 0; sheetIndex < layout.sheetCount; sheetIndex += 1) {
    const sheet = addSheet(doc, fonts, false)
    sheets.push(sheet)
    header(sheet, toyName, options, t('pdf.printAtRealSize'))
    // Las instrucciones van solo en la primera hoja, sobre las tarjetas
    if (sheetIndex === 0) {
      assembly.forEach((step, index) => {
        text(sheet, `${index + 1}. ${step}`, { x: PAGE_MARGIN, y: 27 + index * 4.6 }, { size: 8.5 })
      })
    }

    for (let slot = 0; slot < layout.cardsPerSheet; slot += 1) {
      const frame = sheetIndex * layout.cardsPerSheet + slot
      if (frame >= images.length) break
      const left = layout.origin.x + (slot % layout.columns) * layout.card.width
      const top = layout.origin.y + Math.floor(slot / layout.columns) * layout.card.height
      const right = left + layout.card.width
      const bottom = top + layout.card.height

      // Margen por donde se grapa, con el número de orden y dos marcas de grapa
      polygon(sheet, [
        { x: left, y: top },
        { x: left + layout.bindingWidth, y: top },
        { x: left + layout.bindingWidth, y: bottom },
        { x: left, y: bottom }
      ], 'guide', CUTOUT)
      text(sheet, String(frame + 1), { x: left + layout.bindingWidth / 2, y: top + layout.card.height / 2 + 2.4 }, { size: 16, bold: true, align: 'center' })
      for (const fraction of [0.22, 0.78]) {
        const y = top + layout.card.height * fraction
        line(sheet, { x: left + 5, y }, { x: left + 11, y }, 'cut')
      }
      if (frame === 0) {
        text(sheet, t('pdf.staple'), { x: left + layout.bindingWidth / 2, y: bottom - 3 }, { size: 6.5, color: SOFT, align: 'center' })
      }

      const imageLeft = left + layout.bindingWidth + (layout.card.width - layout.bindingWidth - layout.image.width) / 2
      const imageTop = top + (layout.card.height - layout.image.height) / 2
      sheet.page.drawImage(embedded[frame], {
        x: px(imageLeft),
        y: py(sheet, imageTop + layout.image.height),
        width: px(layout.image.width),
        height: px(layout.image.height)
      })

      polygon(sheet, [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], 'cut')
    }
  }

  sheets.forEach((sheet, index) => footer(sheet, index + 1, sheets.length, t('pdf.legendFlipbook')))
  return await doc.save()
}

// ── Taumatropo ──────────────────────────────────────────────────────────

/** images: las dos caras, en orden. Las dos van derechas: al doblar quedan bien colocadas. */
export async function buildThaumatropePdf(images: [ToyImage, ToyImage], options: ToyPdfOptions = {}) {
  const layout = thaumatropeLayout(aspectOf(images))
  const toyName = t('toy.thaumatrope.name')
  const { doc, fonts } = await createDocument(toyName, options)
  const embedded = await embedImages(doc, images)
  const sheet = addSheet(doc, fonts, false)
  header(sheet, toyName, options, t('pdf.printAtRealSize'))

  const { radius, foldLength, foldDistance } = layout
  const centerX = sheet.width / 2
  const topCenter: Point = { x: centerX, y: CONTENT_TOP + radius }
  const foldY = topCenter.y + foldDistance
  const bottomCenter: Point = { x: centerX, y: foldY + foldDistance }
  const foldLeft: Point = { x: centerX - foldLength / 2, y: foldY }
  const foldRight: Point = { x: centerX + foldLength / 2, y: foldY }

  // Contorno de corte: los dos círculos unidos, sin la parte por donde se doblan
  const r = px(radius).toFixed(3)
  const point = (p: Point) => `${px(p.x).toFixed(3)} ${px(p.y).toFixed(3)}`
  sheet.page.drawSvgPath(`M ${point(foldLeft)} A ${r} ${r} 0 1 1 ${point(foldRight)} A ${r} ${r} 0 1 1 ${point(foldLeft)} Z`, {
    x: 0,
    y: sheet.height * MM,
    borderColor: STROKES.cut.color,
    borderWidth: STROKES.cut.width
  })
  line(sheet, foldLeft, foldRight, 'fold')

  ;[topCenter, bottomCenter].forEach((center, index) => {
    sheet.page.drawImage(embedded[index], {
      x: px(center.x - layout.image.width / 2),
      y: py(sheet, center.y + layout.image.height / 2),
      width: px(layout.image.width),
      height: px(layout.image.height)
    })
    text(sheet, String(index + 1), { x: center.x, y: center.y - layout.image.height / 2 - 3 }, { size: 7, color: SOFT, align: 'center' })
    // Agujeros para el cordel, a los lados: al doblar coinciden los de las dos caras
    for (const side of [-1, 1]) {
      circle(sheet, { x: center.x + side * layout.holeOffset, y: center.y }, layout.holeRadius, 'cut')
    }
  })

  const assembly = [
    t('toy.thaumatrope.step1'),
    t('toy.thaumatrope.step2'),
    t('toy.thaumatrope.step3'),
    t('toy.thaumatrope.step4'),
    t('toy.thaumatrope.step5')
  ]
  steps(sheet, assembly, { x: PAGE_MARGIN, y: bottomCenter.y + radius + 12 }, sheet.width - PAGE_MARGIN * 2)
  footer(sheet, 1, 1, t('pdf.legendThaumatrope'))
  return await doc.save()
}
