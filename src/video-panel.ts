/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Convertir un vídeo en fotos: desde un archivo o grabando un clip corto
// con la cámara. El vídeo original no se guarda.

import { t } from './i18n'
import { showLopdNotice } from './media-notice'
import { CameraVideoRecorder, importVideoBlob, importVideoFile } from './video-importer'
import type { FrameData } from './types'

export interface VideoPanelDeps {
  getFps: () => number
  // Cuántas fotos más caben en el proyecto
  getRemainingFrames: () => number
  canAddFrames: () => boolean
  addFrames: (frames: FrameData[]) => void
  getCameraStream: () => MediaStream | null
  setStatus: (message: string, keepVisible?: boolean) => void
}

export function initVideoPanel(deps: VideoPanelDeps) {
  const fileInput = document.getElementById('videoFileInput') as HTMLInputElement
  const importBtn = document.getElementById('videoImportBtn') as HTMLButtonElement
  const recordBtn = document.getElementById('videoRecordBtn') as HTMLButtonElement
  const recordLabel = document.getElementById('videoRecordLabel') as HTMLElement
  let recorder: CameraVideoRecorder | null = null

  const progress = (current: number, total: number) => deps.setStatus(t('video.extracting', { current, total }), true)

  function showRecording(recording: boolean) {
    recordBtn.classList.toggle('is-recording', recording)
    recordLabel.textContent = recording ? t('tools.videoClipStop') : t('tools.videoClip')
  }

  importBtn.addEventListener('click', () => {
    showLopdNotice(() => fileInput.click())
  })

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]
    if (!file) return
    fileInput.value = ''

    if (!deps.canAddFrames()) return

    deps.setStatus(t('video.analysing', { name: file.name }), true)
    importBtn.disabled = true

    try {
      const result = await importVideoFile(file, {
        fps: deps.getFps(),
        maxFrames: deps.getRemainingFrames(),
        onProgress: progress
      })
      deps.addFrames(result.frames)
      deps.setStatus(t('video.imported', { count: result.frames.length }))
    } catch (error) {
      deps.setStatus(error instanceof Error ? error.message : t('video.failed'), true)
    } finally {
      importBtn.disabled = false
    }
  })

  recordBtn.addEventListener('click', () => {
    showLopdNotice(() => {
      if (recorder?.isRecording()) {
        // Parar la grabación y convertir el clip en fotos
        recordBtn.disabled = true
        showRecording(false)

        void recorder.stop().then(async (blob) => {
          try {
            const result = await importVideoBlob(blob, {
              fps: deps.getFps(),
              maxFrames: deps.getRemainingFrames(),
              onProgress: progress
            })
            deps.addFrames(result.frames)
            deps.setStatus(t('video.imported', { count: result.frames.length }))
          } catch (error) {
            deps.setStatus(error instanceof Error ? error.message : t('video.failed'), true)
          } finally {
            recordBtn.disabled = false
            recorder = null
          }
        })
      } else {
        const stream = deps.getCameraStream()
        if (!stream) {
          deps.setStatus(t('video.noCamera'), true)
          return
        }

        recorder = new CameraVideoRecorder(stream)
        recorder.start()
        showRecording(true)
        deps.setStatus(t('video.clipRecording'), true)
      }
    })
  })
}
