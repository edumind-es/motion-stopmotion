/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Instalación y uso sin conexión. Cuando hay una versión nueva se avisa; no
// se recarga la página por su cuenta.

import { registerSW } from 'virtual:pwa-register'

export interface PwaEvents {
  // Hay una versión nueva; llamar a apply() la instala y recarga la página
  onUpdateAvailable: (apply: () => Promise<void>) => void
  onOfflineReady: () => void
}

export function initPWA(events: PwaEvents) {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      events.onUpdateAvailable(() => updateSW(true))
    },
    onOfflineReady() {
      events.onOfflineReady()
    }
  })
}
