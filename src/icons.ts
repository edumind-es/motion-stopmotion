/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Iconos de la interfaz: una sola familia dibujada con trazo, para que todos
// parezcan hechos por la misma mano. Lienzo de 64, trazo redondeado y, como
// mucho, un relleno suave de acento. Toman el color del texto que los rodea.

const PATHS = {
  camera: '<path d="M8 22h10l5-7h18l5 7h10v28H8z"/><circle cx="32" cy="35" r="9"/><circle cx="32" cy="35" r="9" class="icon__accent"/>',
  play: '<path d="M22 14l28 18-28 18z"/><path d="M22 14l28 18-28 18z" class="icon__accent"/>',
  stop: '<rect x="16" y="16" width="32" height="32" rx="5"/><rect x="16" y="16" width="32" height="32" rx="5" class="icon__accent"/>',
  undo: '<path d="M24 14L10 26l14 12"/><path d="M10 26h26a16 16 0 010 32H24"/>',
  redo: '<path d="M40 14l14 12-14 12"/><path d="M54 26H28a16 16 0 000 32h12"/>',
  flag: '<path d="M14 56V10"/><path d="M14 12h34l-8 11 8 11H14"/>',
  tools: '<path d="M10 18h44M10 32h44M10 46h44"/><circle cx="24" cy="18" r="5" class="icon__knob"/><circle cx="42" cy="32" r="5" class="icon__knob"/><circle cx="20" cy="46" r="5" class="icon__knob"/>',
  folder: '<path d="M8 16h18l6 7h24v27H8z"/>',
  trash: '<path d="M12 18h40M24 18v-6h16v6M18 18l3 36h22l3-36"/>',
  copy: '<rect x="20" y="20" width="32" height="32" rx="5"/><path d="M44 20v-8H12v32h8"/>',
  film: '<rect x="8" y="14" width="48" height="36" rx="5"/><path d="M27 24l13 8-13 8z"/>',
  disc: '<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="3"/><path d="M32 8v8M32 48v8M8 32h8M48 32h8M15 15l6 6M43 43l6 6M49 15l-6 6M21 43l-6 6"/>',
  save: '<path d="M32 8v30M20 28l12 12 12-12"/><path d="M10 44v10h44V44"/>',
  open: '<path d="M32 40V10M20 20l12-12 12 12"/><path d="M10 44v10h44V44"/>',
  close: '<path d="M16 16l32 32M48 16L16 48"/>',
  clock: '<circle cx="32" cy="34" r="22"/><path d="M32 20v14l10 6M24 6h16"/>',
  pencil: '<path d="M12 52l4-14L42 12l10 10-26 26z"/><path d="M36 18l10 10"/>',
  mic: '<rect x="24" y="8" width="16" height="28" rx="8"/><path d="M14 30a18 18 0 0036 0M32 48v8"/>',
  path: '<path d="M10 50c10-34 34 6 44-30"/><circle cx="10" cy="50" r="4"/><circle cx="54" cy="20" r="4"/>',
  star: '<path d="M32 8l7 16 17 2-13 12 4 17-15-9-15 9 4-17L8 26l17-2z"/>',
  help: '<circle cx="32" cy="32" r="24"/><path d="M24 26a8 8 0 1112 7c-3 2-4 3-4 7"/><path d="M32 47v1"/>',
  back: '<path d="M26 16L10 32l16 16"/><path d="M10 32h44"/>',
  plus: '<path d="M32 12v40M12 32h40"/>',
  target: '<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="13"/><circle cx="32" cy="32" r="3"/>',
  picto: '<rect x="10" y="10" width="44" height="44" rx="7"/><circle cx="24" cy="25" r="5"/><path d="M12 46l13-13 9 9 7-7 11 11"/>',
  text: '<path d="M14 18V12h36v6M32 12v40M24 52h16"/>',
  warning: '<path d="M32 8l26 46H6z"/><path d="M32 26v14M32 47v1"/>'
} as const

export type IconName = keyof typeof PATHS

/** Icono decorativo: siempre va junto a un texto que dice lo mismo. */
export function icon(name: IconName) {
  return `<svg class="icon" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${PATHS[name]}</svg>`
}
