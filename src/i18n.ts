/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Idiomas de la interfaz. Los textos viven en src/locales/, uno por idioma;
// aquí solo se elige el idioma y se busca cada texto por su clave.

import { es } from './locales/es'
import type { MessageKey } from './locales/es'
import { gl } from './locales/gl'

export type { MessageKey }
export type Lang = 'es' | 'gl'

export const AVAILABLE_LANGS: { code: Lang; label: string }[] = [
  { code: 'es', label: 'Español' },
  { code: 'gl', label: 'Galego' }
]

const STORAGE_KEY = 'motion_lang'
const dictionaries: Record<Lang, Partial<Record<MessageKey, string>>> = { es, gl }

function isLang(value: unknown): value is Lang {
  return AVAILABLE_LANGS.some((lang) => lang.code === value)
}

// El idioma elegido a mano manda; si no, el del navegador; si no, español
function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (isLang(stored)) return stored
    const browser = navigator.language.slice(0, 2).toLowerCase()
    if (isLang(browser)) return browser
  } catch {
    // Sin almacenamiento ni navegador (pruebas, generación de PDF fuera del navegador)
  }
  return 'es'
}

let currentLang: Lang = detectLang()

export function getLang(): Lang {
  return currentLang
}

export function setLang(lang: Lang) {
  currentLang = lang
  try {
    localStorage.setItem(STORAGE_KEY, lang)
    document.documentElement.lang = lang
  } catch {
    // Sin almacenamiento: el cambio vale solo para esta sesión
  }
}

/**
 * Idioma para dar formato a números y fechas. Algunos navegadores no traen
 * los datos del galego y caerían al inglés («1.2»): se usa entonces el
 * español, que comparte la coma decimal.
 */
export function formatLocale(): string {
  try {
    return Intl.NumberFormat.supportedLocalesOf(currentLang).length ? currentLang : 'es'
  } catch {
    return 'es'
  }
}

export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  let text: string = dictionaries[currentLang][key] ?? es[key]
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value))
    }
  }
  return text
}

type PluralBase = MessageKey extends infer K ? (K extends `${infer Base}.one` ? Base : never) : never

/** Texto que cambia según la cantidad: «1 foto», «5 fotos». El número llega como {count}. */
export function tn(base: PluralBase, count: number, vars?: Record<string, string | number>): string {
  return t(`${base}.${count === 1 ? 'one' : 'other'}` as MessageKey, { count, ...vars })
}
