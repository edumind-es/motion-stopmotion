/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Nombres de los archivos que se descargan: con el nombre del proyecto,
// sin tildes ni espacios, para que valgan en cualquier sistema.

export function slugify(name: string) {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function downloadName(projectName: string | undefined, extension: string) {
  const date = new Date().toISOString().slice(0, 10)
  return `motion-${slugify(projectName ?? '') || 'proyecto'}-${date}.${extension}`
}
