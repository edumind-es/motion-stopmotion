/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Narración del proyecto: grabar la voz, escucharla, borrarla y guardarla
// junto al proyecto. Todo se queda en el dispositivo.

import { AudioPlayback, AudioRecorder, formatDuration } from './audio-recorder'
import { confirmDialog } from './dialogs'
import { t } from './i18n'
import { showLopdNotice } from './media-notice'
import { deleteAudioTrack, loadAudioTrack, saveAudioTrack } from './storage'

export interface NarrationTrack {
  blob: Blob
  durationMs: number
}

export interface NarrationDeps {
  getProjectId: () => string
  setStatus: (message: string, keepVisible?: boolean) => void
}

export function createNarration(deps: NarrationDeps) {
  const recordBtn = document.getElementById('audioRecordBtn') as HTMLButtonElement
  const playBtn = document.getElementById('audioPlayBtn') as HTMLButtonElement
  const deleteBtn = document.getElementById('audioDeleteBtn') as HTMLButtonElement
  const levelBar = document.getElementById('audioLevelBar') as HTMLElement
  const statusEl = document.getElementById('audioStatus') as HTMLElement
  const recordLabel = document.getElementById('audioRecordLabel') as HTMLElement

  const playback = new AudioPlayback()
  let blob: Blob | null = null
  let durationMs = 0

  // Deja el panel acorde con lo que hay: con narración o sin ella
  function showIdle() {
    const hasTrack = blob !== null
    playBtn.hidden = !hasTrack
    deleteBtn.hidden = !hasTrack
    statusEl.textContent = hasTrack ? t('voice.has', { duration: formatDuration(durationMs) }) : t('voice.none')
    recordLabel.textContent = hasTrack ? t('voice.rerecord') : t('voice.record')
    levelBar.style.width = '0'
  }

  // Carga la narración de un proyecto (al arrancar y al cambiar de proyecto)
  async function reload(projectId: string) {
    playback.unload()
    blob = null
    durationMs = 0

    const result = await loadAudioTrack(projectId)
    if (result) {
      blob = result.blob
      durationMs = result.meta.durationMs
      playback.load(blob)
    }
    showIdle()
  }

  const recorder = new AudioRecorder({
    onStateChange: (state) => {
      const recording = state === 'recording'
      recordBtn.classList.toggle('is-recording', recording)
      if (recording) {
        recordLabel.textContent = t('voice.stop')
        statusEl.textContent = t('voice.recording', { duration: formatDuration(0) })
      }
    },
    onLevelChange: (level) => {
      levelBar.style.width = `${Math.round(level * 100)}%`
    },
    onDurationChange: (ms) => {
      durationMs = ms
      statusEl.textContent = t('voice.recording', { duration: formatDuration(ms) })
    },
    onError: (message) => {
      deps.setStatus(message, true)
      statusEl.textContent = t('voice.error')
    }
  })

  recordBtn.addEventListener('click', () => {
    showLopdNotice(() => {
      if (recorder.currentState === 'recording') {
        void recorder.stop().then((recorded) => {
          if (recorded) {
            blob = recorded
            playback.load(recorded)
            void saveAudioTrack(deps.getProjectId(), recorded, durationMs)
            deps.setStatus(t('voice.saved'))
          }
          showIdle()
        })
      } else {
        void recorder.start()
      }
    })
  })

  playBtn.addEventListener('click', () => {
    if (!blob) return
    playback.play(0)
    deps.setStatus(t('voice.playing'))
  })

  deleteBtn.addEventListener('click', async () => {
    const confirmed = await confirmDialog({
      message: t('confirm.deleteVoice'),
      detail: t('confirm.cannotUndo'),
      okLabel: t('confirm.deletePhoto.ok'),
      danger: true
    })
    if (!confirmed) return
    playback.unload()
    blob = null
    durationMs = 0
    void deleteAudioTrack(deps.getProjectId())
    showIdle()
    deps.setStatus(t('voice.deleted'))
  })

  return {
    reload,
    // La narración acompaña a la animación cuando se ve en pantalla
    playFrom: (positionMs: number) => {
      if (blob && positionMs < durationMs) playback.play(positionMs)
    },
    stopPlayback: () => playback.pause(),
    // Narración actual, para incluirla en el vídeo o en el archivo de proyecto
    getTrack: (): NarrationTrack | null => (blob ? { blob, durationMs } : null)
  }
}
