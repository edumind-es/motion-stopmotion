/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import { downloadName, slugify } from '../filenames'

describe('nombres de los archivos que se descargan', () => {
  it('quita tildes, eñes, espacios y signos', () => {
    expect(slugify('El niño y la CIGÜEÑA ¡vuelan!')).toBe('el-nino-y-la-ciguena-vuelan')
  })

  it('no deja guiones al principio ni al final y corta los nombres largos', () => {
    expect(slugify('  --hola--  ')).toBe('hola')
    expect(slugify('a'.repeat(80))).toHaveLength(40)
  })

  it('un nombre solo con emojis u otro alfabeto no deja el archivo sin nombre', () => {
    expect(slugify('🎬🎬')).toBe('')
    expect(downloadName('🎬🎬', 'webm')).toMatch(/^motion-proyecto-\d{4}-\d{2}-\d{2}\.webm$/)
  })

  it('lleva el nombre del proyecto, la fecha y la extensión', () => {
    expect(downloadName('El caracol', 'json')).toMatch(/^motion-el-caracol-\d{4}-\d{2}-\d{2}\.json$/)
    expect(downloadName(undefined, 'zip')).toMatch(/^motion-proyecto-\d{4}-\d{2}-\d{2}\.zip$/)
  })
})
