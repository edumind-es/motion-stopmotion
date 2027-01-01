/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { afterEach, describe, expect, it } from 'vitest'
import { AVAILABLE_LANGS, formatLocale, getLang, setLang, t, tn } from '../i18n'
import { es } from '../locales/es'
import { gl } from '../locales/gl'

const datos = (texto: string) => (texto.match(/\{[a-zA-Z]+\}/g) ?? []).sort()

afterEach(() => {
  setLang('es')
  localStorage.clear()
})

describe('idiomas', () => {
  it('devuelve el texto en español por su clave', () => {
    expect(t('dialog.cancel')).toBe('Cancelar')
  })

  it('rellena los datos entre llaves', () => {
    expect(t('workshop.framesSampled', { total: 37, used: 12 })).toBe('Tu animación tiene 37 fotos. Se usan 12, repartidas de principio a fin.')
    expect(t('pdf.sheet', { current: 2, total: 3 })).toBe('Motion EDUmind · hoja 2 de 3')
  })

  it('distingue una cosa de varias', () => {
    expect(tn('count.photos', 1)).toBe('1 foto')
    expect(tn('count.photos', 0)).toBe('0 fotos')
    expect(tn('count.photos', 12)).toBe('12 fotos')
    expect(tn('count.duration', 2.5, { seconds: '2,5' })).toBe('2,5 segundos')
  })

  it('cada texto con forma de «una» tiene su forma de «varias»', () => {
    const claves = Object.keys(es)
    const sinPareja = claves.filter((clave) => clave.endsWith('.one') && !claves.includes(clave.replace(/\.one$/, '.other')))
    expect(sinPareja).toEqual([])
  })

  it('recuerda el idioma elegido', () => {
    setLang('gl')
    expect(getLang()).toBe('gl')
    expect(localStorage.getItem('motion_lang')).toBe('gl')
    expect(document.documentElement.lang).toBe('gl')
  })

  it('lo que falte en galego se muestra en español, nunca en blanco', () => {
    setLang('gl')
    for (const clave of Object.keys(es) as (keyof typeof es)[]) {
      expect(t(clave).length).toBeGreaterThan(0)
    }
  })

  it('los números llevan coma decimal también en galego', () => {
    setLang('gl')
    expect((1.2).toLocaleString(formatLocale(), { maximumFractionDigits: 1 })).toBe('1,2')
    setLang('es')
    expect((2.5).toLocaleString(formatLocale(), { maximumFractionDigits: 1 })).toBe('2,5')
  })

  it('ofrece español y galego', () => {
    expect(AVAILABLE_LANGS.map((lang) => lang.code)).toEqual(['es', 'gl'])
  })
})

describe('coherencia de las traducciones', () => {
  it('el galego está completo: no falta ninguna clave', () => {
    const pendientes = Object.keys(es).filter((clave) => !(clave in gl))
    expect(pendientes).toEqual([])
  })

  it('en galego se ve galego', () => {
    setLang('gl')
    expect(t('action.undo')).toBe('Desfacer')
    expect(t('finish.summary', { photos: '6 fotos', seconds: '1 segundo' })).toBe('6 fotos · 1 segundo. Que queres facer con ela?')
  })

  it('el galego no tiene claves que no existan en español', () => {
    const sobrantes = Object.keys(gl).filter((clave) => !(clave in es))
    expect(sobrantes).toEqual([])
  })

  it('cada traducción usa los mismos datos entre llaves que el original', () => {
    for (const [clave, texto] of Object.entries(gl)) {
      expect(datos(texto as string), clave).toEqual(datos(es[clave as keyof typeof es]))
    }
  })

  it('ningún texto en español está vacío', () => {
    const vacios = Object.entries(es).filter(([, texto]) => !texto.trim()).map(([clave]) => clave)
    expect(vacios).toEqual([])
  })
})
