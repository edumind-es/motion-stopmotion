/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Selector de pictogramas: catálogo guardado en la app y, si se pide,
// búsqueda en ARASAAC. Tocar un pictograma crea una foto con él, o lo deja
// preparado para pegarlo sobre la próxima foto si se marca esa opción.

import { t } from './i18n'
import { createPictoFrame, flattenPictoItems, loadPictoCatalogs, searchArasaac } from './pictograms'
import type { FrameData, PictoItem } from './types'

export interface PictoModalDeps {
  getFps: () => number
  canAddFrames: () => boolean
  addFrame: (frame: FrameData) => void
  // Deja el pictograma preparado para la siguiente foto
  addOverlay: (picto: { img?: string; emoji: string; label: string }) => void
  setStatus: (message: string, keepVisible?: boolean) => void
}

export function createPictoModal(deps: PictoModalDeps) {
  const modal = document.getElementById('pictoModal') as HTMLDialogElement
  const grid = document.getElementById('pictoGrid') as HTMLElement
  const search = document.getElementById('pictoSearch') as HTMLInputElement
  const remoteToggle = document.getElementById('pictoRemote') as HTMLInputElement
  const overlayToggle = document.getElementById('pictoOverlay') as HTMLInputElement
  const status = document.getElementById('pictoStatus') as HTMLElement

  let localItems: PictoItem[] = []
  let remoteItems: PictoItem[] = []
  let remoteSearchTimer: number | undefined

  function maybeSearchRemote(term: string) {
    if (!remoteToggle.checked || term.length < 3) {
      remoteItems = []
      return
    }

    status.textContent = t('picto.searching')
    if (remoteSearchTimer) window.clearTimeout(remoteSearchTimer)

    remoteSearchTimer = window.setTimeout(async () => {
      try {
        remoteItems = await searchArasaac(term, 40)
        status.textContent = remoteItems.length ? t('picto.results', { count: remoteItems.length }) : t('picto.noResults')
        render(term)
      } catch (error) {
        console.error(error)
        status.textContent = t('picto.error')
      }
    }, 280)
  }

  async function choose(item: PictoItem, asOverlay: boolean) {
    if (asOverlay) {
      deps.addOverlay({ img: item.img, emoji: item.emoji || '🖼️', label: item.label })
      deps.setStatus(t('status.pictoReady', { label: item.label }))
      modal.close()
      return
    }

    if (!deps.canAddFrames()) return
    const blob = await createPictoFrame(item, { width: 1280, height: 720 })
    deps.addFrame({
      id: Math.random().toString(36).slice(2, 9),
      source: 'picto',
      label: item.label,
      durationMs: Math.round(1000 / deps.getFps()),
      width: 1280,
      height: 720,
      createdAt: Date.now(),
      blob,
      objectUrl: URL.createObjectURL(blob)
    })
    deps.setStatus(t('status.pictoFrame', { label: item.label }))
    status.textContent = t('status.pictoFrame', { label: item.label })
  }

  function render(query: string) {
    grid.innerHTML = ''
    const items = [...localItems, ...remoteItems]
      .filter((item) => !query || item.label.toLowerCase().includes(query))
      .slice(0, 50)

    items.forEach((item) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'picto'
      // La etiqueta puede venir de internet (ARASAAC): se escribe como texto,
      // nunca como HTML.
      const label = document.createElement('span')
      label.textContent = item.label
      if (item.img) {
        const image = document.createElement('img')
        image.src = item.img
        image.alt = ''
        button.append(image, label)
      } else {
        const emoji = document.createElement('span')
        emoji.className = 'picto__emoji'
        emoji.setAttribute('aria-hidden', 'true')
        emoji.textContent = item.emoji || '🖼️'
        button.append(emoji, label)
      }

      // Mayús+clic sigue sirviendo para pegarlo sobre la próxima foto
      button.addEventListener('click', (event) => void choose(item, overlayToggle.checked || event.shiftKey))
      grid.appendChild(button)
    })
  }

  const open = () => {
    if (!modal.open) modal.showModal()
  }

  document.getElementById('closePictoModal')?.addEventListener('click', () => modal.close())
  modal.addEventListener('click', (event) => {
    if (event.target === modal) modal.close()
  })
  modal.addEventListener('keydown', (event) => event.stopPropagation())

  search.addEventListener('input', () => {
    const term = search.value.toLowerCase()
    render(term)
    maybeSearchRemote(term)
  })

  remoteToggle.addEventListener('change', () => {
    remoteItems = []
    status.textContent = remoteToggle.checked ? t('picto.onlineOn') : t('picto.localReady')
    render(search.value.toLowerCase())
    if (remoteToggle.checked) maybeSearchRemote(search.value.toLowerCase())
  })

  return {
    open,
    close: () => modal.close(),
    async load() {
      localItems = flattenPictoItems(await loadPictoCatalogs())
      render('')
    }
  }
}
