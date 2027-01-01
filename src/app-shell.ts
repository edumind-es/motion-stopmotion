/*
 * Copyright (C) 2024-2026 Luis Vilela Acuña <contacto@edumind.es>
 * SPDX-License-Identifier: AGPL-3.0-or-later OR EUPL-1.2
 */

// Estructura de la interfaz: una sola pantalla con la cámara, cuatro botones
// grandes y la tira de fotos; lo demás vive en ventanas que se abren desde
// ella. Aquí solo se construye el HTML; el comportamiento se conecta en main.ts.

import { AVAILABLE_LANGS, getLang, t } from './i18n'
import { icon } from './icons'
import type { IconName } from './icons'
import type { MessageKey } from './i18n'

export const APP_VERSION = '4.0.0'

const REPO = 'https://github.com/edumind-es/motion-stopmotion'

function chip(id: string, label: MessageKey, attrs = '') {
  return `<button type="button" class="chip" id="${id}" ${attrs}>${t(label)}</button>`
}

function toggle(id: string, label: MessageKey) {
  return `<button type="button" class="chip" id="${id}" aria-pressed="false">${t(label)}</button>`
}

function group(iconName: IconName, title: MessageKey, world: string, body: string) {
  return `
    <section class="tools__group" style="--world: var(--m-${world})">
      <h3 class="tools__heading">${icon(iconName)}<span>${t(title)}</span></h3>
      ${body}
    </section>`
}

function slider(id: string, label: MessageKey, min: number, max: number, step: number, valueId?: string) {
  return `
    <label class="field field--slider" for="${id}">
      <span class="field__label">${t(label)}</span>
      <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" />
      ${valueId ? `<output class="field__value" id="${valueId}" for="${id}"></output>` : ''}
    </label>`
}

function toolsDrawer() {
  const templates = (['story', 'movement', 'experiment', 'pictograms', 'geometry', 'growth', 'art'] as const)
    .map((name) => `<button type="button" class="chip template-btn" data-template="${name}">${t(`template.${name}`)}</button>`)
    .join('')

  const languages = AVAILABLE_LANGS
    .map((lang) => `<option value="${lang.code}" ${lang.code === getLang() ? 'selected' : ''}>${lang.label}</option>`)
    .join('')

  return `
    <dialog class="drawer" id="toolsDrawer" aria-labelledby="toolsTitle">
      <header class="drawer__header">
        <h2 class="drawer__title" id="toolsTitle">${t('tools.title')}</h2>
        <button type="button" class="btn btn--ghost" data-close>${icon('close')}<span>${t('tools.close')}</span></button>
      </header>
      <div class="drawer__body">
        ${group('camera', 'tools.camera', 'mental', `
          <label class="field" for="cameraSelect">
            <span class="field__label">${t('tools.cameraSelect')}</span>
            <select id="cameraSelect" class="field__select"></select>
          </label>
          <div class="chips">
            ${toggle('rotate', 'tools.rotate')}
            ${toggle('mirror', 'tools.mirror')}
            ${toggle('onionToggle', 'tools.onion')}
            ${toggle('gridToggle', 'tools.grid')}
          </div>
          ${slider('onionOpacity', 'tools.onionOpacity', 0, 1, 0.05)}
          ${slider('zoomSlider', 'tools.zoom', 1, 3, 0.1, 'zoomValue')}
        `)}

        ${group('clock', 'tools.rhythm', 'fisico', `
          ${slider('fps', 'tools.speed', 1, 15, 1, 'fpsValue')}
          <div class="chips">
            ${toggle('loopToggle', 'tools.loop')}
            ${toggle('countdownToggle', 'tools.countdown')}
          </div>
          <p class="field__label" id="autoLabel">${t('tools.auto')}</p>
          <div class="chips" role="group" aria-labelledby="autoLabel">
            <button type="button" class="chip" id="autoCapture3" data-auto-interval="3" aria-pressed="false">${t('tools.autoSeconds', { seconds: 3 })}</button>
            <button type="button" class="chip" id="autoCapture5" data-auto-interval="5" aria-pressed="false">${t('tools.autoSeconds', { seconds: 5 })}</button>
            <button type="button" class="chip" id="autoCapture10" data-auto-interval="10" aria-pressed="false">${t('tools.autoSeconds', { seconds: 10 })}</button>
            ${chip('autoCaptureStop', 'tools.autoStop')}
          </div>
          <div class="chips">
            <button type="button" class="chip" id="targetBtn">${icon('target')}<span id="targetLabel">${t('tools.targetNone')}</span></button>
          </div>
        `)}

        ${group('pencil', 'tools.create', 'emocional', `
          <div class="chips">
            ${toggle('drawingToggle', 'tools.draw')}
            ${chip('addText', 'tools.text')}
            ${chip('openPictoModal', 'tools.pictos')}
          </div>
          <p class="tools__note" id="overlayStatus">${t('tools.pendingNone')}</p>
          <div class="chips">
            ${chip('clearOverlays', 'tools.clearPending', 'hidden')}
          </div>
        `)}

        ${group('mic', 'tools.sound', 'social', `
          <p class="tools__note" id="audioStatus">${t('voice.none')}</p>
          <div class="meter" aria-hidden="true"><div class="meter__bar" id="audioLevelBar"></div></div>
          <div class="chips">
            <button type="button" class="chip" id="audioRecordBtn"><span id="audioRecordLabel">${t('voice.record')}</span></button>
            ${chip('audioPlayBtn', 'voice.listen', 'hidden')}
            ${chip('audioDeleteBtn', 'voice.delete', 'hidden')}
          </div>
        `)}

        ${group('film', 'tools.video', 'interior', `
          <div class="chips">
            ${chip('videoImportBtn', 'tools.videoFile')}
            <button type="button" class="chip" id="videoRecordBtn"><span id="videoRecordLabel">${t('tools.videoClip')}</span></button>
          </div>
          <input type="file" id="videoFileInput" accept="video/*" hidden />
        `)}

        ${group('path', 'tools.guide', 'mental', `
          <p class="tools__note">${t('tools.guideHelp')}</p>
          <div class="chips">${toggle('guideToggle', 'tools.guideOn')}</div>
          <div class="tools__sub" id="guideControls" hidden>
            <label class="field" for="guideStartFrame">
              <span class="field__label">${t('tools.guideStart')}</span>
              <input type="number" id="guideStartFrame" class="field__number" min="0" value="0" inputmode="numeric" />
            </label>
            <label class="field" for="guideDuration">
              <span class="field__label">${t('tools.guideDuration')}</span>
              <input type="number" id="guideDuration" class="field__number" min="1" value="12" inputmode="numeric" />
            </label>
            <label class="field" for="guideEasing">
              <span class="field__label">${t('tools.guideEasing')}</span>
              <select id="guideEasing" class="field__select">
                <option value="linear">${t('tools.easing.linear')}</option>
                <option value="ease-in">${t('tools.easing.easeIn')}</option>
                <option value="ease-out">${t('tools.easing.easeOut')}</option>
                <option value="ease-in-out">${t('tools.easing.easeInOut')}</option>
              </select>
            </label>
          </div>
        `)}

        ${group('star', 'tools.templates', 'fisico', `
          <p class="tools__note" id="templateStatus">${t('tools.templatesHelp')}</p>
          <div class="chips">${templates}</div>
        `)}

        ${group('save', 'tools.files', 'interior', `
          <div class="chips">
            ${chip('exportZip', 'tools.zip')}
            ${chip('exportGif', 'tools.gif')}
            ${chip('importProject', 'tools.openFile')}
          </div>
          <input type="file" id="importFile" accept=".json,.ndjson" hidden />
          <label class="field" for="exportResolution">
            <span class="field__label">${t('tools.quality')}</span>
            <select id="exportResolution" class="field__select">
              <option value="original">${t('tools.quality.original')}</option>
              <option value="720p">${t('tools.quality.720p')}</option>
              <option value="1080p">${t('tools.quality.1080p')}</option>
            </select>
          </label>
          <label class="field" for="langSelect">
            <span class="field__label">${t('tools.language')}</span>
            <select id="langSelect" class="field__select">${languages}</select>
          </label>
          <div class="chips">
            ${chip('reset', 'tools.emptyProject', 'data-danger')}
            ${chip('purge', 'tools.wipe', 'data-danger')}
          </div>
        `)}

        <section class="tools__group tools__group--foot">
          <button type="button" class="btn btn--ghost" id="helpBtn">${icon('help')}<span>${t('tools.help')}</span></button>
        </section>
      </div>
    </dialog>`
}

function finishDialog() {
  const output = (id: string, iconName: IconName, world: string, title: MessageKey, desc: MessageKey) => `
    <button type="button" class="output" id="${id}" style="--world: var(--m-${world})">
      ${icon(iconName)}
      <span class="output__title">${t(title)}</span>
      <span class="output__desc">${t(desc)}</span>
    </button>`

  return `
    <dialog class="sheet" id="finishDialog" aria-labelledby="finishTitle">
      <button type="button" class="btn btn--ghost sheet__close" data-close>${icon('close')}<span>${t('tools.close')}</span></button>
      <h2 class="sheet__title" id="finishTitle">${t('finish.title')}</h2>
      <p class="sheet__lead" id="finishSummary"></p>
      <div class="outputs">
        ${output('finishVideo', 'film', 'mental', 'finish.video', 'finish.videoDesc')}
        ${output('finishToys', 'disc', 'fisico', 'finish.toys', 'finish.toysDesc')}
        ${output('finishSave', 'save', 'interior', 'finish.save', 'finish.saveDesc')}
      </div>
      <p class="sheet__status" id="finishStatus" role="status" aria-live="polite"></p>
      <button type="button" class="btn btn--ghost" id="finishCancel" hidden>${t('finish.cancel')}</button>
    </dialog>`
}

function pictoDialog() {
  return `
    <dialog class="sheet sheet--tall" id="pictoModal" aria-labelledby="pictoTitle">
      <button type="button" class="btn btn--ghost sheet__close" id="closePictoModal">${icon('close')}<span>${t('tools.close')}</span></button>
      <h2 class="sheet__title" id="pictoTitle">${t('picto.title')}</h2>
      <div class="picto-controls">
        <label class="field" for="pictoSearch">
          <span class="field__label">${t('picto.search')}</span>
          <input type="search" id="pictoSearch" class="field__text" autocomplete="off" />
        </label>
        <label class="check"><input type="checkbox" id="pictoOverlay" /><span>${t('picto.asOverlay')}</span></label>
        <label class="check"><input type="checkbox" id="pictoRemote" /><span>${t('picto.online')}</span></label>
      </div>
      <p class="tools__note" id="pictoStatus" role="status" aria-live="polite">${t('picto.howFrame')}</p>
      <div class="picto-grid" id="pictoGrid"></div>
    </dialog>`
}

function helpDialog() {
  const key = (keys: string, label: MessageKey) => `<li><span class="keys">${keys}</span><span>${t(label)}</span></li>`
  const faq = (name: 'camera' | 'data' | 'video' | 'move') => `
    <details class="faq">
      <summary>${t(`help.faq.${name}.q`)}</summary>
      <p>${t(`help.faq.${name}.a`)}</p>
    </details>`
  const link = (href: string, label: MessageKey) => `<a href="${href}" target="_blank" rel="noopener noreferrer">${t(label)}</a>`

  return `
    <dialog class="sheet sheet--tall" id="helpDialog" aria-labelledby="helpTitle">
      <button type="button" class="btn btn--ghost sheet__close" data-close>${icon('close')}<span>${t('tools.close')}</span></button>
      <h2 class="sheet__title" id="helpTitle">${t('help.title')}</h2>
      <div class="prose">
        <h3>${t('help.how')}</h3>
        <ol>
          <li>${t('help.how1')}</li>
          <li>${t('help.how2')}</li>
          <li>${t('help.how3')}</li>
          <li>${t('help.how4')}</li>
        </ol>
        <p><a href="./guia-alumnado.html" target="_blank" rel="noopener noreferrer">${t('help.studentGuide')}</a></p>
        <p><a href="./guia-docente.html" target="_blank" rel="noopener noreferrer">${t('help.teacherGuide')}</a></p>

        <h3>${t('help.keys')}</h3>
        <ul class="keylist">
          ${key(`<kbd>${t('key.space')}</kbd> <kbd>C</kbd>`, 'help.key.photo')}
          ${key('<kbd>P</kbd>', 'help.key.play')}
          ${key('<kbd>←</kbd> <kbd>→</kbd>', 'help.key.arrows')}
          ${key('<kbd>D</kbd> <kbd>Ctrl</kbd>+<kbd>Z</kbd>', 'help.key.undo')}
          ${key('<kbd>R</kbd>', 'help.key.redo')}
          ${key('<kbd>G</kbd>', 'help.key.grid')}
          ${key('<kbd>O</kbd>', 'help.key.onion')}
          ${key('<kbd>L</kbd>', 'help.key.loop')}
          ${key('<kbd>M</kbd>', 'help.key.mirror')}
          ${key('<kbd>⇧</kbd>+<kbd>↑</kbd> <kbd>↓</kbd>', 'help.key.speed')}
          ${key('<kbd>⌫</kbd>', 'help.key.delete')}
        </ul>

        <h3>${t('help.faq')}</h3>
        ${faq('camera')}
        ${faq('data')}
        ${faq('video')}
        ${faq('move')}

        <h3>${t('help.credits')}</h3>
        <p><strong>${t('help.author')}</strong><br />${t('help.license')}</p>
        <p>${t('help.pictos')}</p>
        <p>${t('help.fonts')}</p>
        <p class="links">
          ${link(REPO, 'help.code')}
          ${link(`${REPO}/blob/main/CREDITS.md`, 'help.allCredits')}
          ${link(`${REPO}/issues`, 'help.report')}
          ${link('https://edumind.es/privacidad', 'help.privacy')}
          ${link('https://edumind.es/legal', 'help.legal')}
          ${link('https://edumind.es/terminos', 'help.terms')}
          ${link('https://donar.edumind.es', 'help.support')}
        </p>
        <p class="version">${t('help.version', { version: APP_VERSION })}</p>
      </div>
    </dialog>`
}

function welcomeDialog() {
  return `
    <dialog class="sheet sheet--welcome" id="welcomeDialog" aria-labelledby="welcomeTitle">
      <h2 class="sheet__title" id="welcomeTitle">${t('welcome.title')}</h2>
      <ol class="steps">
        <li>${t('welcome.step1')}</li>
        <li>${t('welcome.step2')}</li>
        <li>${t('welcome.step3')}</li>
      </ol>
      <p class="sheet__lead">${t('welcome.privacy')}</p>
      <button type="button" class="btn btn--primary btn--large" id="welcomeStart">${t('welcome.start')}</button>
    </dialog>`
}

export function renderShell() {
  const app = document.getElementById('app')!
  const embedParams = new URLSearchParams(window.location.search)
  if (embedParams.get('embed') === '1' || embedParams.get('board') === '1') {
    document.body.dataset.edumindEmbed = 'true'
  }
  document.documentElement.lang = getLang()

  app.innerHTML = `
    <a class="skip-link" href="#capture">${t('app.skip')}</a>
    <div class="worlds" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>

    <header class="top">
      <h1 class="visually-hidden">${t('app.name')}</h1>
      <button type="button" class="project" id="projectsBtn">
        ${icon('folder')}
        <span class="project__name" id="projectName">${t('top.untitled')}</span>
        <span class="project__hint">${t('top.projects')}</span>
      </button>
      <p class="counter" id="counter">${t('count.empty')}</p>
      <p class="status" id="status" role="status" aria-live="polite"></p>
      <button type="button" class="btn btn--ghost" id="toolsBtn" aria-haspopup="dialog">${icon('tools')}<span>${t('top.tools')}</span></button>
    </header>

    <div class="update" id="updateNotice" role="status" hidden>
      <span>${t('update.available')}</span>
      <button type="button" class="btn btn--primary" id="updateNow">${t('update.now')}</button>
      <button type="button" class="btn btn--ghost" id="updateLater">${t('update.later')}</button>
    </div>

    <main class="work">
      <section class="stage" id="stage" data-mode="live" aria-label="${t('stage.camera')}">
        <video id="camera" playsinline muted></video>
        <canvas id="overlay"></canvas>
        <p class="stage__label" id="stageLabel">${t('stage.camera')}</p>
        <button type="button" class="btn btn--stage" id="backToCamera" hidden>${icon('back')}<span>${t('stage.backToCamera')}</span></button>
        <div class="stage__notices">
          <p class="stage__notice" id="autoIndicator" hidden>
            <span id="autoIndicatorText"></span>
            <button type="button" class="btn btn--stage" id="autoStopStage">${t('stage.autoStop')}</button>
          </p>
          <p class="stage__notice" id="drawingNotice" hidden>
            <span>${t('stage.drawing')}</span>
            <button type="button" class="btn btn--stage" id="drawingDone">${t('stage.drawingDone')}</button>
          </p>
          <p class="stage__notice" id="pendingNotice" hidden></p>
        </div>
        <div class="stage__alert" id="permissionAlert" role="alert" hidden>
          ${icon('warning')}
          <p id="permissionText"></p>
          <button type="button" class="btn btn--primary" id="retryCamera">${t('stage.retryCamera')}</button>
        </div>
      </section>

      <div class="actions">
        <button type="button" class="action action--photo" id="capture">${icon('camera')}<span>${t('action.photo')}</span></button>
        <button type="button" class="action action--play" id="play">${icon('play')}<span id="playLabel">${t('action.play')}</span></button>
        <div class="action-pair">
          <button type="button" class="action action--undo" id="undo">${icon('undo')}<span>${t('action.undo')}</span></button>
          <button type="button" class="action action--redo" id="redo" hidden>${icon('redo')}<span>${t('action.redo')}</span></button>
        </div>
        <button type="button" class="action action--finish" id="finish">${icon('flag')}<span>${t('action.finish')}</span></button>
      </div>
    </main>

    <section class="strip" id="strip" aria-label="${t('strip.label')}"></section>

    ${toolsDrawer()}
    ${finishDialog()}
    ${pictoDialog()}
    ${helpDialog()}
    ${welcomeDialog()}
  `
}
