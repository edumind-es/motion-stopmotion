/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Respuestas inmediatas a lo que hace el usuario: destello y sonido al
// hacer una foto, contador, cuenta atrás y aviso de atajo de teclado.

function transient(className: string, lifetimeMs: number, content?: string) {
  const el = document.createElement('div')
  el.className = className
  el.setAttribute('aria-hidden', 'true')
  if (content !== undefined) el.textContent = content
  document.body.appendChild(el)
  setTimeout(() => el.remove(), lifetimeMs)
  return el
}

export function showCaptureFlash() {
  transient('capture-flash', 300)
}

export function showCaptureCounter(count: number) {
  transient('capture-counter', 700, String(count))
}

export function vibrateOnCapture() {
  if ('vibrate' in navigator) navigator.vibrate(50)
}

// Cuenta atrás 3, 2, 1 a pantalla completa antes de hacer la foto
export function showCountdown(): Promise<void> {
  return new Promise((resolve) => {
    const overlay = document.createElement('div')
    overlay.className = 'capture-countdown'
    overlay.setAttribute('role', 'timer')
    document.body.appendChild(overlay)
    let n = 3

    function tick() {
      if (n === 0) {
        overlay.remove()
        return resolve()
      }
      const number = document.createElement('span')
      number.className = 'capture-countdown__number'
      number.textContent = String(n)
      overlay.replaceChildren(number)
      n -= 1
      setTimeout(tick, 900)
    }
    tick()
  })
}

// Clic de obturador hecho con el sintetizador del navegador (sin archivos de sonido)
export function playShutterSound() {
  try {
    const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    const ctx = new AudioContextClass()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.type = 'sine'
    osc.frequency.setValueAtTime(920, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.09)
    gain.gain.setValueAtTime(0.28, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.13)
    osc.start(ctx.currentTime)
    osc.stop(ctx.currentTime + 0.13)
    osc.onended = () => void ctx.close()
  } catch {
    // Sin sonido disponible: no pasa nada
  }
}

export function showKeyboardHint(key: string, action: string) {
  document.querySelector('.key-hint')?.remove()
  const hint = document.createElement('div')
  hint.className = 'key-hint'
  const keyEl = document.createElement('kbd')
  keyEl.textContent = key
  hint.append(keyEl, action)
  document.body.appendChild(hint)
  setTimeout(() => {
    hint.style.opacity = '0'
    setTimeout(() => hint.remove(), 220)
  }, 1200)
}
