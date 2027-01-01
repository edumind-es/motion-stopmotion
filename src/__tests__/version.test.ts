/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

import { describe, expect, it } from 'vitest'
import paquete from '../../package.json'
import { APP_VERSION } from '../app-shell'

describe('versión', () => {
  it('la que enseña la app es la del paquete', () => {
    expect(APP_VERSION).toBe(paquete.version)
  })

  it('el paquete declara las dos licencias', () => {
    expect(paquete.license).toBe('(AGPL-3.0-or-later OR EUPL-1.2)')
  })
})
