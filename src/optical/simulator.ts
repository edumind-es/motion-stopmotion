/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Simulador de los juguetes ópticos: los hace girar en pantalla y enseña la
// diferencia entre mirarlos a través de las rendijas o sin ellas.

import { phenakistoscopeLayout, toyPosition } from './geometry'

export type ToyKind = 'zoetrope' | 'phenakistoscope' | 'flipbook' | 'thaumatrope'

const PAPER = '#f7f3e8'
const INK = '#1b2333'
const VIEW_WIDTH = 560
const VIEW_HEIGHT = 400
// Tiempo que el ojo «retiene» una imagen: lo que se emborrona sin rendijas
const EYE_PERSISTENCE_MS = 80
const BLUR_SAMPLES = 10
// A partir de esta velocidad el ojo ya no separa las dos caras del taumatropo
const FUSION_FACES_PER_SECOND = 10

export class ToySimulator {
  private ctx: CanvasRenderingContext2D
  private scene: HTMLCanvasElement | null = null
  // Folioscopio y taumatropo: una imagen ya preparada por dibujo o por cara
  private cards: HTMLCanvasElement[] = []
  private kind: ToyKind = 'zoetrope'
  private frameCount = 0
  private cellWidth = 0
  private drawingsPerSecond = 8
  private withSlits = true
  private elapsedMs = 0
  private lastTick: number | null = null
  private rafId: number | null = null

  constructor(canvas: HTMLCanvasElement) {
    const scale = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = VIEW_WIDTH * scale
    canvas.height = VIEW_HEIGHT * scale
    this.ctx = canvas.getContext('2d')!
    this.ctx.scale(scale, scale)
  }

  get playing() {
    return this.rafId !== null
  }

  setScene(kind: ToyKind, images: ImageBitmap[]) {
    this.kind = kind
    this.frameCount = images.length
    this.scene = null
    this.cards = []
    if (images.length > 0) {
      if (kind === 'zoetrope') this.scene = this.buildStrip(images)
      else if (kind === 'phenakistoscope') this.scene = this.buildDisc(images)
      else if (kind === 'flipbook') this.cards = images.map((image) => this.buildCard(image))
      else this.cards = images.slice(0, 2).map((image) => this.buildFace(image))
    }
    this.draw()
  }

  setSpeed(drawingsPerSecond: number) {
    // Se conserva el punto del giro para que cambiar la velocidad no dé un salto
    const position = (this.elapsedMs / 1000) * this.drawingsPerSecond
    this.drawingsPerSecond = drawingsPerSecond
    this.elapsedMs = (position / drawingsPerSecond) * 1000
    this.draw()
  }

  setSlits(withSlits: boolean) {
    this.withSlits = withSlits
    this.draw()
  }

  play() {
    if (this.rafId !== null) return
    this.lastTick = null
    const tick = (now: number) => {
      if (this.lastTick !== null) this.elapsedMs += now - this.lastTick
      this.lastTick = now
      this.draw()
      this.rafId = requestAnimationFrame(tick)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  pause() {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId)
    this.rafId = null
  }

  // Coloca el giro en un instante concreto (para pruebas y capturas)
  seek(elapsedMs: number) {
    this.elapsedMs = elapsedMs
    this.draw()
  }

  destroy() {
    this.pause()
    this.scene = null
    this.cards = []
  }

  // Tarjeta del folioscopio: margen de grapado a la izquierda y el dibujo a la derecha
  private buildCard(image: ImageBitmap) {
    const card = document.createElement('canvas')
    card.width = 440
    card.height = 280
    const ctx = card.getContext('2d')!
    const binding = 90
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, card.width, card.height)
    ctx.fillStyle = '#d6d3ca'
    ctx.fillRect(0, 0, binding, card.height)
    const scale = Math.min((card.width - binding - 24) / image.width, (card.height - 24) / image.height)
    const width = image.width * scale
    const height = image.height * scale
    ctx.drawImage(image, binding + (card.width - binding - width) / 2, (card.height - height) / 2, width, height)
    return card
  }

  // Cara del taumatropo: el dibujo dentro de un disco
  private buildFace(image: ImageBitmap) {
    const size = 320
    const face = document.createElement('canvas')
    face.width = size
    face.height = size
    const ctx = face.getContext('2d')!
    ctx.beginPath()
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, size, size)
    // El mayor rectángulo con la proporción de la foto que cabe en el disco
    const aspect = image.width / image.height
    const height = (size - 36) / Math.sqrt(1 + aspect ** 2)
    const width = height * aspect
    ctx.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
    return face
  }

  // Tira del zoótropo desenrollada: un hueco por dibujo
  private buildStrip(images: ImageBitmap[]) {
    const cellHeight = 250
    const aspect = images[0].width / images[0].height
    const cellWidth = Math.round(Math.min(360, Math.max(150, (cellHeight - 20) * aspect + 20)))
    const strip = document.createElement('canvas')
    strip.width = cellWidth * images.length
    strip.height = cellHeight
    const ctx = strip.getContext('2d')!
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, strip.width, strip.height)

    images.forEach((image, index) => {
      const scale = Math.min((cellWidth - 20) / image.width, (cellHeight - 20) / image.height)
      const width = image.width * scale
      const height = image.height * scale
      ctx.drawImage(image, index * cellWidth + (cellWidth - width) / 2, (cellHeight - height) / 2, width, height)
    })

    this.cellWidth = cellWidth
    return strip
  }

  // Disco del fenaquistiscopio, con la misma geometría que la plantilla
  private buildDisc(images: ImageBitmap[]) {
    const size = 380
    const layout = phenakistoscopeLayout(images.length, images[0].width / images[0].height)
    const scale = size / 2 / layout.radius
    const disc = document.createElement('canvas')
    disc.width = size
    disc.height = size
    const ctx = disc.getContext('2d')!
    ctx.translate(size / 2, size / 2)

    ctx.fillStyle = PAPER
    ctx.beginPath()
    ctx.arc(0, 0, layout.radius * scale, 0, Math.PI * 2)
    ctx.fill()

    images.forEach((image, index) => {
      ctx.save()
      ctx.rotate(index * layout.sectorAngle)
      const width = layout.image.width * scale
      const height = layout.image.height * scale
      ctx.drawImage(image, -width / 2, -(layout.image.baseRadius * scale) - height, width, height)

      // Rendija: una muesca recortada en el borde, entre dibujo y dibujo
      ctx.rotate(layout.sectorAngle / 2)
      ctx.globalCompositeOperation = 'destination-out'
      const slitWidth = Math.max(3, layout.slit.width * scale)
      ctx.fillRect(-slitWidth / 2, -layout.radius * scale - 1, slitWidth, layout.slit.depth * scale + 1)
      ctx.restore()
    })

    ctx.fillStyle = INK
    ctx.beginPath()
    ctx.arc(0, 0, 4, 0, Math.PI * 2)
    ctx.fill()
    return disc
  }

  private draw() {
    const ctx = this.ctx
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT)
    if (this.kind === 'flipbook') return this.drawFlipbook()
    if (this.kind === 'thaumatrope') return this.drawThaumatrope()
    if (!this.scene) return

    if (this.withSlits) {
      this.drawToy(toyPosition(this.elapsedMs, this.drawingsPerSecond, true), 1)
    } else {
      // Sin rendijas el ojo mezcla todo lo que pasa durante un instante
      for (let sample = 0; sample < BLUR_SAMPLES; sample += 1) {
        const instant = this.elapsedMs - (sample / BLUR_SAMPLES) * EYE_PERSISTENCE_MS
        this.drawToy(toyPosition(instant, this.drawingsPerSecond, false), 1 / (sample + 1))
      }
    }

    if (this.kind === 'zoetrope') this.drawDrumShade()
  }

  // Folioscopio: lo que se ve es la hoja que toca en cada instante
  private drawFlipbook() {
    if (!this.cards.length) return
    const index = toyPosition(this.elapsedMs, this.drawingsPerSecond, true) % this.cards.length
    const card = this.cards[index]
    this.ctx.drawImage(card, (VIEW_WIDTH - card.width) / 2, (VIEW_HEIGHT - card.height) / 2)
  }

  // Taumatropo: el disco da vueltas sobre el cordel. Despacio se ve una cara
  // y luego la otra; deprisa, el ojo las junta.
  private drawThaumatrope() {
    const [front, back] = this.cards
    if (!front) return
    const ctx = this.ctx
    const centerX = VIEW_WIDTH / 2
    const centerY = VIEW_HEIGHT / 2

    // Cordel a cada lado
    ctx.strokeStyle = PAPER
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, centerY)
    ctx.lineTo(centerX - front.width / 2, centerY)
    ctx.moveTo(centerX + front.width / 2, centerY)
    ctx.lineTo(VIEW_WIDTH, centerY)
    ctx.stroke()

    if (this.drawingsPerSecond >= FUSION_FACES_PER_SECOND) {
      ctx.drawImage(front, centerX - front.width / 2, centerY - front.height / 2)
      ctx.globalAlpha = 0.5
      ctx.drawImage(back ?? front, centerX - front.width / 2, centerY - front.height / 2)
      ctx.globalAlpha = 1
      return
    }

    // Media vuelta por cada cara: el disco se ve de frente, de canto y por detrás
    const turn = Math.cos(toyPosition(this.elapsedMs, this.drawingsPerSecond, false) * Math.PI)
    const face = turn >= 0 ? front : back ?? front
    ctx.save()
    ctx.translate(centerX, centerY)
    ctx.scale(1, Math.max(0.03, Math.abs(turn)))
    ctx.drawImage(face, -face.width / 2, -face.height / 2)
    ctx.restore()
  }

  // Sombra en los lados para sugerir la curva del tambor
  private drawDrumShade() {
    const ctx = this.ctx
    const shade = ctx.createLinearGradient(0, 0, VIEW_WIDTH, 0)
    shade.addColorStop(0, 'rgba(6, 10, 22, 0.92)')
    shade.addColorStop(0.24, 'rgba(6, 10, 22, 0)')
    shade.addColorStop(0.76, 'rgba(6, 10, 22, 0)')
    shade.addColorStop(1, 'rgba(6, 10, 22, 0.92)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT)
  }

  private drawToy(position: number, alpha: number) {
    const ctx = this.ctx
    const scene = this.scene!
    ctx.save()
    ctx.globalAlpha = alpha

    if (this.kind === 'phenakistoscope') {
      // Los dibujos están en sentido horario: girando al revés pasan en orden
      ctx.translate(VIEW_WIDTH / 2, VIEW_HEIGHT / 2)
      ctx.rotate((-position * Math.PI * 2) / this.frameCount)
      ctx.drawImage(scene, -scene.width / 2, -scene.height / 2)
    } else {
      // Ventana al interior del tambor: la tira pasa hacia la izquierda
      const total = scene.width
      const offset = ((position * this.cellWidth) % total + total) % total
      const top = (VIEW_HEIGHT - scene.height) / 2
      const start = VIEW_WIDTH / 2 - this.cellWidth / 2 - offset
      for (let x = start - total; x < VIEW_WIDTH; x += total) {
        if (x + total > 0) ctx.drawImage(scene, x, top)
      }
    }

    ctx.restore()
  }
}
