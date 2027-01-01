/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Aviso que se muestra una vez antes de la primera grabación de voz o vídeo.

import { noticeDialog } from './dialogs'
import { t } from './i18n'

const STORAGE_KEY = 'motion_media_consent_v1'

export function showLopdNotice(onAccept: () => void) {
  if (localStorage.getItem(STORAGE_KEY) === 'accepted') {
    onAccept()
    return
  }

  void noticeDialog({
    title: t('notice.title'),
    items: [t('notice.local'), t('notice.permission'), t('notice.delete'), t('notice.file')],
    okLabel: t('notice.accept')
  }).then((accepted) => {
    if (!accepted) return
    localStorage.setItem(STORAGE_KEY, 'accepted')
    onAccept()
  })
}
