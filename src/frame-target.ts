/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Objetivo de fotos: cuántas fotos se propone hacer el grupo. Se muestra en
// el contador como «hechas de objetivo».

import { numberDialog } from './dialogs'
import { t } from './i18n'

const STORAGE_KEY = 'motion_frame_target'

export function createFrameTarget(onChange: () => void) {
  let target: number | null = parseInt(localStorage.getItem(STORAGE_KEY) ?? '', 10) || null

  return {
    get value() {
      return target
    },
    async choose() {
      const chosen = await numberDialog({
        title: t('target.title'),
        detail: t('target.question'),
        initial: target ?? 12,
        min: 1,
        max: 120,
        lessLabel: t('target.less'),
        moreLabel: t('target.more'),
        okLabel: t('target.set'),
        clearLabel: t('target.clear')
      })
      if (chosen === undefined) return
      target = chosen
      if (chosen === null) localStorage.removeItem(STORAGE_KEY)
      else localStorage.setItem(STORAGE_KEY, String(chosen))
      onChange()
    }
  }
}
