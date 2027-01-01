/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Nivel de burbuja con el acelerómetro del dispositivo, para colocar la
// tableta recta. Solo aparece cuando el dispositivo informa de verdad de su
// inclinación; en un ordenador de mesa no se muestra.

const MAX_TILT_DEG = 20
const RADIUS_PX = 12

export function initLevelIndicator(stage: HTMLElement) {
  if (typeof DeviceOrientationEvent === 'undefined') return

  const indicator = document.createElement('div')
  indicator.className = 'level-indicator'
  indicator.setAttribute('aria-hidden', 'true')
  indicator.hidden = true
  const ring = document.createElement('div')
  ring.className = 'level-indicator__ring'
  const bubble = document.createElement('div')
  bubble.className = 'level-indicator__bubble'
  indicator.append(ring, bubble)
  stage.append(indicator)

  function apply(gamma: number, beta: number) {
    const clamp = (value: number) => Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, value)) / MAX_TILT_DEG
    const x = clamp(gamma)
    const y = clamp(beta - 90)
    bubble.style.left = `calc(50% + ${x * RADIUS_PX}px)`
    bubble.style.top = `calc(50% + ${y * RADIUS_PX}px)`
    indicator.classList.toggle('level-indicator--level', Math.abs(x) < 0.15 && Math.abs(y) < 0.15)
  }

  function listen() {
    window.addEventListener('deviceorientation', (event) => {
      if (event.gamma === null || event.beta === null) return
      indicator.hidden = false
      apply(event.gamma, event.beta)
    }, { passive: true })
  }

  // En iOS hay que pedir permiso tras un gesto: se pide con el primer toque en el escenario
  const request = (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }).requestPermission
  if (typeof request === 'function') {
    stage.addEventListener('click', () => {
      request.call(DeviceOrientationEvent).then((result) => {
        if (result === 'granted') listen()
      }).catch(() => { /* permiso denegado: no se muestra el nivel */ })
    }, { once: true })
  } else {
    listen()
  }
}
