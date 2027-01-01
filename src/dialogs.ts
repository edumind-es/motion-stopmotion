/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Diálogos propios en lugar de confirm(), prompt() y alert() del navegador:
// botones grandes, textos claros y mismo aspecto en todos los dispositivos.
// Se apoyan en <dialog>, que ya atrapa el foco, cierra con Escape y devuelve
// el foco al botón desde el que se abrió.

import './dialogs.css'
import { t } from './i18n'

export interface ConfirmOptions {
  message: string
  detail?: string
  okLabel?: string
  cancelLabel?: string
  // Acción que no se puede deshacer: botón rojo y foco inicial en «Cancelar»
  danger?: boolean
}

export interface PromptOptions {
  title: string
  initial?: string
  placeholder?: string
  okLabel?: string
  maxLength?: number
}

function createDialog(role: 'dialog' | 'alertdialog') {
  const dialog = document.createElement('dialog')
  dialog.className = 'app-dialog'
  dialog.setAttribute('role', role)
  dialog.setAttribute('aria-labelledby', 'appDialogTitle')

  // Los atajos de la app (Espacio hace una foto, etc.) no actúan aquí
  dialog.addEventListener('keydown', (event) => event.stopPropagation())
  // Un toque fuera del cuadro equivale a cancelar
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close('cancel')
  })
  dialog.addEventListener('close', () => dialog.remove())
  return dialog
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) {
  const el = document.createElement(tag)
  el.className = className
  if (text !== undefined) el.textContent = text
  return el
}

function button(label: string, variant: 'primary' | 'danger' | 'ghost', type: 'button' | 'submit' = 'button') {
  const el = element('button', `app-dialog__btn app-dialog__btn--${variant}`, label)
  el.type = type
  return el
}

/** Pregunta de sí o no. Devuelve true solo si se acepta. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  const dialog = createDialog('alertdialog')
  const title = element('h2', 'app-dialog__title', options.message)
  title.id = 'appDialogTitle'
  dialog.append(title)

  if (options.detail) {
    const detail = element('p', 'app-dialog__detail', options.detail)
    detail.id = 'appDialogDetail'
    dialog.setAttribute('aria-describedby', detail.id)
    dialog.append(detail)
  }

  const cancel = button(options.cancelLabel ?? t('dialog.cancel'), 'ghost')
  const ok = button(options.okLabel ?? t('dialog.ok'), options.danger ? 'danger' : 'primary')
  cancel.addEventListener('click', () => dialog.close('cancel'))
  ok.addEventListener('click', () => dialog.close('ok'))

  const actions = element('div', 'app-dialog__actions')
  actions.append(cancel, ok)
  dialog.append(actions)

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'))
    document.body.append(dialog)
    dialog.showModal()
    ;(options.danger ? cancel : ok).focus()
  })
}

/** Pide un texto corto. Devuelve null si se cancela o se deja vacío. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  const dialog = createDialog('dialog')
  const form = element('form', 'app-dialog__form')

  const label = element('label', 'app-dialog__title', options.title)
  label.id = 'appDialogTitle'
  label.htmlFor = 'appDialogInput'

  const input = element('input', 'app-dialog__input')
  input.id = 'appDialogInput'
  input.type = 'text'
  input.maxLength = options.maxLength ?? 60
  input.value = options.initial ?? ''
  input.placeholder = options.placeholder ?? ''
  input.autocomplete = 'off'

  const cancel = button(t('dialog.cancel'), 'ghost')
  const ok = button(options.okLabel ?? t('dialog.ok'), 'primary', 'submit')
  cancel.addEventListener('click', () => dialog.close('cancel'))
  form.addEventListener('submit', (event) => {
    event.preventDefault()
    dialog.close('ok')
  })

  const actions = element('div', 'app-dialog__actions')
  actions.append(cancel, ok)
  form.append(label, input, actions)
  dialog.append(form)

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      const value = input.value.trim()
      resolve(dialog.returnValue === 'ok' && value ? value : null)
    })
    document.body.append(dialog)
    dialog.showModal()
    input.focus()
    input.select()
  })
}

/** Aviso que solo hay que leer y cerrar. */
export function alertDialog(message: string, detail?: string): Promise<void> {
  const dialog = createDialog('alertdialog')
  const title = element('h2', 'app-dialog__title', message)
  title.id = 'appDialogTitle'
  dialog.append(title)
  if (detail) dialog.append(element('p', 'app-dialog__detail', detail))

  const ok = button(t('dialog.understood'), 'primary')
  ok.addEventListener('click', () => dialog.close('ok'))
  const actions = element('div', 'app-dialog__actions')
  actions.append(ok)
  dialog.append(actions)

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve())
    document.body.append(dialog)
    dialog.showModal()
    ok.focus()
  })
}

/** Aviso con varios puntos que hay que aceptar para continuar. */
export function noticeDialog(options: { title: string; items: string[]; okLabel: string }): Promise<boolean> {
  const dialog = createDialog('alertdialog')
  const title = element('h2', 'app-dialog__title', options.title)
  title.id = 'appDialogTitle'
  const list = element('ul', 'app-dialog__list')
  list.append(...options.items.map((item) => element('li', '', item)))

  const cancel = button(t('dialog.cancel'), 'ghost')
  const ok = button(options.okLabel, 'primary')
  cancel.addEventListener('click', () => dialog.close('cancel'))
  ok.addEventListener('click', () => dialog.close('ok'))
  const actions = element('div', 'app-dialog__actions')
  actions.append(cancel, ok)
  dialog.append(title, list, actions)

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'ok'))
    document.body.append(dialog)
    dialog.showModal()
    ok.focus()
  })
}

export interface NumberOptions {
  title: string
  detail?: string
  initial: number
  min: number
  max: number
  lessLabel: string
  moreLabel: string
  okLabel: string
  clearLabel: string
}

/**
 * Elegir un número con botones grandes de menos y más.
 * Devuelve el número, null si se pide quitarlo, o undefined si se cancela.
 */
export function numberDialog(options: NumberOptions): Promise<number | null | undefined> {
  const dialog = createDialog('dialog')
  const title = element('h2', 'app-dialog__title', options.title)
  title.id = 'appDialogTitle'
  dialog.append(title)
  if (options.detail) dialog.append(element('p', 'app-dialog__detail', options.detail))

  let value = options.initial
  const output = element('output', '', String(value))
  output.setAttribute('aria-live', 'polite')
  const less = element('button', '', '−')
  const more = element('button', '', '+')
  less.type = 'button'
  more.type = 'button'
  less.setAttribute('aria-label', options.lessLabel)
  more.setAttribute('aria-label', options.moreLabel)
  const change = (delta: number) => {
    value = Math.min(options.max, Math.max(options.min, value + delta))
    output.textContent = String(value)
  }
  less.addEventListener('click', () => change(-1))
  more.addEventListener('click', () => change(1))
  const stepper = element('div', 'app-dialog__stepper')
  stepper.append(less, output, more)

  const clear = button(options.clearLabel, 'ghost')
  const ok = button(options.okLabel, 'primary')
  clear.addEventListener('click', () => dialog.close('clear'))
  ok.addEventListener('click', () => dialog.close('ok'))
  const actions = element('div', 'app-dialog__actions')
  actions.append(clear, ok)
  dialog.append(stepper, actions)

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      resolve(dialog.returnValue === 'ok' ? value : dialog.returnValue === 'clear' ? null : undefined)
    })
    document.body.append(dialog)
    dialog.showModal()
    ok.focus()
  })
}

/** ¿Hay alguna ventana abierta por encima de la app? (para pausar los atajos) */
export function isModalOpen() {
  return Boolean(document.querySelector('dialog[open], .capture-countdown'))
}
