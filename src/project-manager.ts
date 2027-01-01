/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// «Mis proyectos». Todos los proyectos viven en este dispositivo; para
// llevarlos a otro se descargan como archivo y se abren allí.

import { confirmDialog, promptDialog } from './dialogs'
import { formatLocale, t, tn } from './i18n'
import { icon } from './icons'
import { createProject, deleteAudioTrack, deleteProject, listProjects, renameProject } from './storage'
import type { ProjectMeta } from './types'

export interface ProjectManagerCallbacks {
  onSwitch: (projectId: string, projectName: string) => Promise<void>
  onNew: (projectId: string, projectName: string) => void
  // Se ha cambiado el nombre del proyecto abierto
  onRename: (projectId: string, projectName: string) => void
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(formatLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export class ProjectManager {
  private dialog: HTMLDialogElement
  private list: HTMLElement
  private callbacks: ProjectManagerCallbacks
  private currentProjectId: string

  constructor(callbacks: ProjectManagerCallbacks, currentProjectId: string) {
    this.callbacks = callbacks
    this.currentProjectId = currentProjectId

    this.dialog = document.createElement('dialog')
    this.dialog.className = 'sheet sheet--tall'
    this.dialog.id = 'projectsDialog'
    this.dialog.setAttribute('aria-labelledby', 'projectsTitle')
    this.dialog.innerHTML = `
      <button type="button" class="btn btn--ghost sheet__close" data-close>${icon('close')}<span>${t('tools.close')}</span></button>
      <h2 class="sheet__title" id="projectsTitle">${t('projects.title')}</h2>
      <p class="sheet__lead">${t('projects.localOnly')}</p>
      <div class="projects" id="projectsList" aria-live="polite"></div>
      <p class="sheet__status"><button type="button" class="btn btn--primary" id="projectNew">${icon('plus')}<span>${t('projects.new')}</span></button></p>
    `
    document.body.appendChild(this.dialog)
    this.list = this.dialog.querySelector('#projectsList')!

    this.dialog.querySelector('#projectNew')!.addEventListener('click', () => void this.handleNew())
    this.dialog.addEventListener('keydown', (event) => event.stopPropagation())
    this.dialog.addEventListener('click', (event) => {
      const target = event.target as HTMLElement
      if (target === this.dialog || target.closest('[data-close]')) this.close()
    })
    this.list.addEventListener('click', (event) => {
      const button = (event.target as HTMLElement).closest<HTMLElement>('[data-action]')
      const card = button?.closest<HTMLElement>('[data-id]')
      if (!button || !card) return
      const { id, name } = card.dataset as { id: string; name: string }
      if (button.dataset.action === 'open') void this.handleSwitch(id, name)
      if (button.dataset.action === 'rename') void this.handleRename(id, name)
      if (button.dataset.action === 'delete') void this.handleDelete(id, name)
    })
  }

  setCurrentProject(id: string) {
    this.currentProjectId = id
  }

  async open() {
    if (!this.dialog.open) this.dialog.showModal()
    await this.refreshList()
  }

  close() {
    this.dialog.close()
  }

  private async refreshList() {
    const projects = await listProjects()
    this.list.replaceChildren(...projects.map((project) => this.card(project)))
    if (!projects.length) {
      const empty = document.createElement('p')
      empty.className = 'tools__note'
      empty.textContent = t('projects.none')
      this.list.append(empty)
    }
  }

  // El nombre lo escribe el usuario: se pone siempre como texto, nunca como HTML
  private card(project: ProjectMeta) {
    const isCurrent = project.id === this.currentProjectId
    const card = document.createElement('article')
    card.className = `project-card${isCurrent ? ' is-current' : ''}`
    card.dataset.id = project.id
    card.dataset.name = project.name

    const info = document.createElement('div')
    info.className = 'project-card__info'
    const name = document.createElement('span')
    name.className = 'project-card__name'
    name.textContent = project.name
    const meta = document.createElement('span')
    meta.className = 'project-card__meta'
    meta.textContent = `${tn('count.photos', project.frameCount)} · ${formatDate(project.lastSaved)}`
    info.append(name, meta)

    const actions = document.createElement('div')
    actions.className = 'project-card__actions'
    const action = (kind: string, label: string, danger = false) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'chip'
      button.dataset.action = kind
      if (danger) button.dataset.danger = ''
      button.textContent = label
      return button
    }

    if (isCurrent) {
      const current = document.createElement('span')
      current.className = 'project-card__current'
      current.textContent = t('projects.current')
      actions.append(current, action('rename', t('projects.rename')))
    } else {
      // El proyecto abierto no se borra desde aquí: se vacía desde «Más herramientas»
      actions.append(action('open', t('projects.open')), action('rename', t('projects.rename')), action('delete', t('projects.delete'), true))
    }

    card.append(info, actions)
    return card
  }

  private async handleNew() {
    const name = await promptDialog({ title: t('projects.newPrompt'), initial: t('projects.newDefault'), okLabel: t('projects.create') })
    if (name === null) return
    const id = await createProject(name)
    this.currentProjectId = id
    this.close()
    this.callbacks.onNew(id, name)
  }

  private async handleSwitch(id: string, name: string) {
    this.close()
    this.currentProjectId = id
    await this.callbacks.onSwitch(id, name)
  }

  private async handleRename(id: string, currentName: string) {
    const name = await promptDialog({ title: t('projects.renamePrompt'), initial: currentName, okLabel: t('projects.renameOk') })
    if (!name || name === currentName) return
    await renameProject(id, name)
    if (id === this.currentProjectId) this.callbacks.onRename(id, name)
    await this.refreshList()
  }

  private async handleDelete(id: string, name: string) {
    const confirmed = await confirmDialog({
      message: t('projects.deleteConfirm', { name }),
      detail: t('projects.deleteDetail'),
      okLabel: t('confirm.deletePhoto.ok'),
      danger: true
    })
    if (!confirmed) return
    await deleteProject(id)
    await deleteAudioTrack(id)
    await this.refreshList()
  }
}
