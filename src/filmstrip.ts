/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Tira de fotos: una miniatura por foto, en orden. Al tocar una se elige, y
// a su lado aparecen sus acciones (repetir, mover, borrar).

import { t } from './i18n'
import { icon } from './icons'
import type { IconName } from './icons'
import type { FrameData } from './types'

export interface FilmstripCallbacks {
  onSelect: (id: string) => void
  onDuplicate: (id: string) => void
  onDelete: (id: string) => void
  // Mover una foto un puesto antes (-1) o después (1)
  onMove: (id: string, step: -1 | 1) => void
  // Soltar una foto arrastrada encima de otra
  onReorder: (fromId: string, toId: string) => void
}

export class Filmstrip {
  private container: HTMLElement
  private callbacks: FilmstripCallbacks
  private thumbs = new Map<string, HTMLButtonElement>()
  private tools: HTMLElement
  private empty: HTMLElement
  private selectedId: string | null = null
  private dragId: string | null = null
  private lastCount = 0

  constructor(container: HTMLElement, callbacks: FilmstripCallbacks) {
    this.container = container
    this.callbacks = callbacks

    this.empty = document.createElement('p')
    this.empty.className = 'strip__empty'
    this.empty.textContent = t('strip.empty')

    const tool = (action: string, iconName: IconName, label: string, danger = false) =>
      `<button type="button" class="btn${danger ? ' is-danger' : ''}" data-tool="${action}">${icon(iconName)}<span>${label}</span></button>`
    this.tools = document.createElement('div')
    this.tools.className = 'thumb-tools'
    this.tools.innerHTML =
      tool('earlier', 'back', t('strip.moveEarlier')) +
      tool('later', 'redo', t('strip.moveLater')) +
      tool('duplicate', 'copy', t('strip.duplicate')) +
      tool('delete', 'trash', t('strip.delete'), true)

    this.tools.addEventListener('click', (event) => {
      const action = (event.target as HTMLElement).closest<HTMLElement>('[data-tool]')?.dataset.tool
      if (!action || !this.selectedId) return
      if (action === 'earlier') this.callbacks.onMove(this.selectedId, -1)
      if (action === 'later') this.callbacks.onMove(this.selectedId, 1)
      if (action === 'duplicate') this.callbacks.onDuplicate(this.selectedId)
      if (action === 'delete') this.callbacks.onDelete(this.selectedId)
    })
  }

  private createThumb(frame: FrameData) {
    const thumb = document.createElement('button')
    thumb.type = 'button'
    thumb.className = 'thumb'
    thumb.draggable = true
    thumb.dataset.id = frame.id

    const image = document.createElement('img')
    image.src = frame.objectUrl
    image.alt = ''
    image.decoding = 'async'
    const number = document.createElement('span')
    number.className = 'thumb__number'
    thumb.append(image, number)

    thumb.addEventListener('click', () => this.callbacks.onSelect(frame.id))

    // Arrastrar con el ratón para cambiar el orden (en táctil se usan «Antes» y «Después»)
    thumb.addEventListener('dragstart', (event) => {
      this.dragId = frame.id
      thumb.classList.add('is-dragging')
      event.dataTransfer?.setData('text/plain', frame.id)
      if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
    })
    thumb.addEventListener('dragend', () => {
      this.dragId = null
      this.thumbs.forEach((item) => item.classList.remove('is-dragging', 'is-drop-target'))
    })
    thumb.addEventListener('dragover', (event) => {
      if (!this.dragId || this.dragId === frame.id) return
      event.preventDefault()
      thumb.classList.add('is-drop-target')
    })
    thumb.addEventListener('dragleave', () => thumb.classList.remove('is-drop-target'))
    thumb.addEventListener('drop', (event) => {
      event.preventDefault()
      thumb.classList.remove('is-drop-target')
      if (this.dragId && this.dragId !== frame.id) this.callbacks.onReorder(this.dragId, frame.id)
    })

    return thumb
  }

  render(frames: FrameData[], selectedId: string | null) {
    const previousSelected = this.selectedId
    this.selectedId = selectedId

    // Miniaturas: se reutilizan las que ya existen; solo se crean las nuevas
    const alive = new Set(frames.map((frame) => frame.id))
    for (const [id, thumb] of this.thumbs) {
      if (!alive.has(id)) {
        thumb.remove()
        this.thumbs.delete(id)
      }
    }

    const order: HTMLElement[] = []
    frames.forEach((frame, index) => {
      let thumb = this.thumbs.get(frame.id)
      if (!thumb) {
        thumb = this.createThumb(frame)
        this.thumbs.set(frame.id, thumb)
      }
      const selected = frame.id === selectedId
      thumb.setAttribute('aria-pressed', String(selected))
      thumb.setAttribute('aria-label', frame.source === 'picto' && frame.label
        ? t('strip.photoPicto', { index: index + 1, label: frame.label })
        : t('strip.photo', { index: index + 1 }))
      thumb.querySelector('.thumb__number')!.textContent = String(index + 1)
      order.push(thumb)

      if (selected) {
        this.tools.querySelector<HTMLButtonElement>('[data-tool="earlier"]')!.disabled = index === 0
        this.tools.querySelector<HTMLButtonElement>('[data-tool="later"]')!.disabled = index === frames.length - 1
        order.push(this.tools)
      }
    })
    if (!frames.length) order.push(this.empty)

    // El DOM solo se toca si el orden ha cambiado, y sin perder el foco
    const current = Array.from(this.container.children)
    const changed = current.length !== order.length || current.some((node, index) => node !== order[index])
    if (changed) {
      const focused = document.activeElement
      this.container.replaceChildren(...order)
      if (focused instanceof HTMLElement && this.container.contains(focused)) focused.focus()
    }

    // Quien ha pedido menos movimiento en su dispositivo no ve deslizarse la tira
    const behavior: ScrollBehavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
    if (frames.length > this.lastCount && !selectedId) {
      // Foto nueva: se enseña el final de la tira
      this.container.scrollTo({ left: this.container.scrollWidth, behavior })
    } else if (selectedId && selectedId !== previousSelected) {
      this.thumbs.get(selectedId)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior })
    }
    this.lastCount = frames.length
  }

  // Marca la foto que se está viendo durante la reproducción
  markPlaying(id: string | null) {
    this.thumbs.forEach((thumb, thumbId) => thumb.classList.toggle('is-playing', thumbId === id))
    if (id) this.thumbs.get(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
}
