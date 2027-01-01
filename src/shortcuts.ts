/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Atajos de teclado. Aquí solo se decide qué tecla hace qué; cada acción la
// aporta quien usa el módulo y devuelve, si quiere, el texto del aviso.

import { isModalOpen } from './dialogs'
import { showKeyboardHint } from './feedback'
import { t } from './i18n'

type Hint = string | void

export interface ShortcutActions {
  capture: () => void
  togglePlayback: () => Hint
  toggleLoop: () => Hint
  moveSelection: (step: -1 | 1) => void
  undo: () => void
  redo: () => void
  toggleGrid: () => Hint
  toggleOnion: () => Hint
  toggleMirror: () => Hint
  changeFps: (delta: -1 | 1) => Hint
  // Borra la foto seleccionada tras confirmar; resuelve true si se borró
  deleteSelected: () => Promise<boolean>
}

function hint(key: string, message: Hint) {
  if (message) showKeyboardHint(key, message)
}

export function initShortcuts(actions: ShortcutActions) {
  window.addEventListener('keydown', (event) => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) {
      return
    }
    // Con una ventana abierta encima, las teclas son para esa ventana
    if (isModalOpen()) return

    const key = event.key.toLowerCase()

    // Espacio y Enter sobre un botón o un enlace pulsan ese control: no hacen una foto
    const onControl = event.target instanceof Element && event.target.closest('button, a[href], summary, [role="button"], [tabindex]') !== null
    if ((key === ' ' || key === 'enter') && onControl) return

    // Las combinaciones del navegador (Ctrl+C, Ctrl+P…) no son atajos de la app
    if ((event.ctrlKey || event.metaKey || event.altKey) && key !== 'z') return

    switch (key) {
      case ' ':
      case 'enter':
      case 'c':
      case 'f':
        event.preventDefault()
        // Mantener la tecla pulsada no dispara una ráfaga de fotos
        if (event.repeat) break
        actions.capture()
        if (key === 'c' || key === 'f') hint(key.toUpperCase(), t('shortcut.photo'))
        break

      case 'p':
        event.preventDefault()
        hint('P', actions.togglePlayback())
        break

      case 'l':
        event.preventDefault()
        hint('L', actions.toggleLoop())
        break

      case 'arrowleft':
        event.preventDefault()
        actions.moveSelection(-1)
        hint('←', t('shortcut.previous'))
        break

      case 'arrowright':
        event.preventDefault()
        actions.moveSelection(1)
        hint('→', t('shortcut.next'))
        break

      case 'd':
        event.preventDefault()
        actions.undo()
        hint('D', t('shortcut.undo'))
        break

      case 'z':
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault()
          if (event.shiftKey) {
            actions.redo()
            hint('⌘⇧Z', t('shortcut.redo'))
          } else {
            actions.undo()
            hint('⌘Z', t('shortcut.undo'))
          }
        }
        break

      case 'r':
        event.preventDefault()
        actions.redo()
        hint('R', t('shortcut.redo'))
        break

      case 'g':
        event.preventDefault()
        hint('G', actions.toggleGrid())
        break

      case 'o':
        event.preventDefault()
        hint('O', actions.toggleOnion())
        break

      case 'm':
        event.preventDefault()
        hint('M', actions.toggleMirror())
        break

      case 'arrowup':
        if (event.shiftKey) {
          event.preventDefault()
          hint('⇧↑', actions.changeFps(1))
        }
        break

      case 'arrowdown':
        if (event.shiftKey) {
          event.preventDefault()
          hint('⇧↓', actions.changeFps(-1))
        }
        break

      case 'backspace':
        event.preventDefault()
        if (!event.repeat) {
          void actions.deleteSelected().then((deleted) => {
            if (deleted) hint('⌫', t('shortcut.deleted'))
          })
        }
        break
    }
  })
}
