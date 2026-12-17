import './style.css'
import { createExampleTracker, track } from './analytics'
import logoUrl from '../assets/logo-vector.svg'
import { IntersectionScene } from './scene'
import { albumPlayerMarkup, createAlbumPlayer } from './album-player'

const previewCloseIcon = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>`

document.title = '차오동 — Form in place'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="intersection hide-interface" id="intersection" aria-label="차오동 로고의 3D 교차로 설치 장면">
    <div class="scene-stage" id="scene-stage">
      <canvas id="intersection-canvas" tabindex="-1" aria-label="높은 곳에서 비스듬히 내려다본 사거리 중앙에 검은 크롬 로고 조형물이 노면에서 살짝 떠 있습니다."></canvas>
    </div>
    <div class="scene-vignette" aria-hidden="true"></div>
    <header class="scene-header scene-interface">
      <a class="scene-brand" href="${import.meta.env.BASE_URL}" aria-label="차오동 홈"><img src="${logoUrl}" alt="" /><span>차오동<span class="brand-subtitle">OBJECTS IN CONTEXT</span></span></a>
      <div class="scene-header-right"><span class="study-number">SPATIAL STUDY <span>001</span></span><button id="fullscreen" class="icon-button" aria-label="전체 화면" title="전체 화면"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4" stroke="currentColor" stroke-width="1.5"/></svg></button></div>
    </header>
    <div class="scene-index scene-interface"><span class="live-indicator"></span> INTERSECTION <span>/ FIXED VIEW</span></div>
    <footer class="scene-footer scene-interface">
      <div class="scene-title"><span class="scene-eyebrow">AN URBAN INSTALLATION</span><h1>Form, in place.</h1><p>도시의 중심에 놓인 하나의 형태.</p></div>
      <div class="scene-material"><span class="material-swatch" aria-hidden="true"></span><div><span>01 — MATERIAL</span><strong>Distressed black chrome</strong></div></div>
    </footer>
    <button id="toggle-interface" class="view-toggle" type="button" aria-label="장면 정보 표시" title="장면 정보 표시" aria-pressed="true"><svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.5"/><path d="M12 11v5m0-8h.01" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button>
    <div class="scene-loading" id="scene-loading" role="status"><span class="loading-mark"></span><span>장면을 준비하고 있습니다</span></div>
    <div class="scene-error" id="scene-error" role="alert" hidden><h2>3D 장면을 불러올 수 없습니다.</h2><p>브라우저의 하드웨어 가속을 켠 뒤 다시 시도해 주세요.</p><button type="button" id="reload">다시 불러오기</button></div>
    <button id="focus-close" class="scene-preview-close focus-close" type="button" aria-label="교차로 전체 보기" title="교차로 전체 보기 (Esc)" hidden>${previewCloseIcon}</button>
    <dialog id="music-preview" class="scene-preview music-preview" aria-label="瓦合 앨범 재생">
      <button id="music-preview-close" class="scene-preview-close" type="button" aria-label="음악 플레이어 닫기">${previewCloseIcon}</button>
      ${albumPlayerMarkup}
    </dialog>
    <dialog id="social-preview" class="scene-preview social-preview" aria-label="노파티포차오동 공식 SNS">
      <a data-platform="instagram" href="https://www.instagram.com/nopartyforcaodong/" target="_blank" rel="noopener noreferrer" aria-label="공식 인스타그램 열기 (새 탭)">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="2.5" y="2.5" width="19" height="19" rx="5.4"/><circle cx="12" cy="12" r="4.5"/><circle cx="17.6" cy="6.5" r="1.2" fill="currentColor" stroke="none"/></svg>
      </a>
      <a data-platform="x" href="https://x.com/nopartyforcd" target="_blank" rel="noopener noreferrer" aria-label="공식 X(트위터) 열기 (새 탭)">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.64 7.584H.47l8.6-9.835L0 1.154h7.594l5.243 6.932 6.064-6.933Zm-1.29 19.49h2.039L6.487 3.242H4.3l13.31 17.401Z"/></svg>
      </a>
      <a data-platform="youtube" href="https://www.youtube.com/@nopartyforcaodong" target="_blank" rel="noopener noreferrer" aria-label="공식 유튜브 채널 열기 (새 탭)">
        <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path fill-rule="evenodd" d="M23 7a3 3 0 0 0-2.1-2.1C19 4.4 12 4.4 12 4.4s-7 0-8.9.5A3 3 0 0 0 1 7a27 27 0 0 0 0 10 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5A3 3 0 0 0 23 17a27 27 0 0 0 0-10ZM10 8.6v6.8l5.8-3.4Z"/></svg>
      </a>
      <button class="scene-preview-close" type="button" aria-label="SNS 창 닫기">${previewCloseIcon}</button>
    </dialog>
  </main>`

const root = document.querySelector<HTMLElement>('#intersection')!
const stage = document.querySelector<HTMLElement>('#scene-stage')!
const canvas = document.querySelector<HTMLCanvasElement>('#intersection-canvas')!
const loading = document.querySelector<HTMLElement>('#scene-loading')!
const focusClose = document.querySelector<HTMLButtonElement>('#focus-close')!
const musicPreview = document.querySelector<HTMLDialogElement>('#music-preview')!
const socialPreview = document.querySelector<HTMLDialogElement>('#social-preview')!
const albumPlayer = createAlbumPlayer(musicPreview)
const examples = createExampleTracker(!document.hidden)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) examples.hide('tab_hidden')
  else examples.show()
})
window.addEventListener('pagehide', () => examples.hide('page_exit'))
window.addEventListener('pageshow', () => {
  if (!document.hidden) examples.show()
})
let scene: IntersectionScene | undefined

async function initializeScene() {
  try {
    scene = new IntersectionScene(canvas, stage)
    await scene.ready
    root.dataset.ready = 'true'
    loading.hidden = true
    examples.open('intersection')
  } catch (error) {
    scene?.dispose()
    console.error('Intersection scene failed', error)
    loading.hidden = true
    document.querySelector<HTMLElement>('#scene-error')!.hidden = false
    track('scene_load_error', { example_id: 'intersection' })
  }
}

// Let the loading screen paint before the synchronous WebGL setup.
requestAnimationFrame(() => requestAnimationFrame(initializeScene))

canvas.addEventListener('click', event => {
  if (!scene || !loading.hidden || musicPreview.open || socialPreview.open) return
  const action = scene.clickGraphic(event.clientX, event.clientY)
  if (typeof action === 'object') {
    examples.open(action.subject)
    focusClose.hidden = false
    root.classList.add('graphic-focused')
    focusClose.focus({ preventScroll: true })
  } else if (action === 'music') {
    musicPreview.showModal()
    examples.open('album_player')
    albumPlayer.open()
    scene.setPreviewOpen(true)
  } else if (action === 'social') {
    socialPreview.showModal()
    examples.open('social_links')
    scene.setPreviewOpen(true)
  } else if (action === 'shopProduct') {
    track('destination_click', { example_id: 'storefront', destination: 'gimbab_records' })
    window.open('https://www.gimbabrecords.com/product/detail.html?product_no=25501', '_blank', 'noopener,noreferrer')
  }
})

function leaveFocus() {
  const subject = scene?.leaveFocus()
  if (subject) examples.close(subject)
  focusClose.hidden = true
  root.classList.remove('graphic-focused')
  canvas.focus({ preventScroll: true })
}

focusClose.addEventListener('click', leaveFocus)
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.repeat && !focusClose.hidden && !musicPreview.open && !socialPreview.open) {
    leaveFocus()
  }
})

function restoreSceneAfterPreview() {
  if (musicPreview.open || socialPreview.open) return
  scene?.setPreviewOpen(false)
  if (!focusClose.hidden) focusClose.focus({ preventScroll: true })
}

socialPreview.querySelector('button')!.addEventListener('click', () => socialPreview.close())
socialPreview.addEventListener('click', event => {
  const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-platform]')
  if (link) track('destination_click', { example_id: 'social_links', destination: link.dataset.platform! })
  if (event.target === socialPreview) socialPreview.close()
})
socialPreview.addEventListener('close', () => {
  if (socialPreview.open) return
  examples.close('social_links')
  restoreSceneAfterPreview()
})
document.querySelector<HTMLButtonElement>('#music-preview-close')!.addEventListener('click', () => musicPreview.close())
musicPreview.addEventListener('click', event => {
  if (event.target === musicPreview) musicPreview.close()
})
musicPreview.addEventListener('close', () => {
  if (musicPreview.open) return
  examples.close('album_player')
  albumPlayer.close()
  restoreSceneAfterPreview()
})

const toggle = document.querySelector<HTMLButtonElement>('#toggle-interface')!
toggle.addEventListener('click', () => {
  const hidden = root.classList.toggle('hide-interface')
  toggle.setAttribute('aria-pressed', String(hidden))
  track('interface_toggle', { example_id: 'intersection', state: hidden ? 'hidden' : 'visible' })
  const label = hidden ? '장면 정보 표시' : '장면 정보 숨기기'
  toggle.setAttribute('aria-label', label)
  toggle.title = label
})

const fullscreen = document.querySelector<HTMLButtonElement>('#fullscreen')!
if (!document.fullscreenEnabled) fullscreen.hidden = true
fullscreen.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await root.requestFullscreen()
  } catch (error) { console.warn('Fullscreen unavailable', error) }
})
document.addEventListener('fullscreenchange', () => {
  track('fullscreen_change', { example_id: 'intersection', state: document.fullscreenElement ? 'on' : 'off' })
  const label = document.fullscreenElement ? '전체 화면 종료' : '전체 화면'
  fullscreen.setAttribute('aria-label', label)
  fullscreen.title = label
})
document.querySelector('#reload')!.addEventListener('click', () => location.reload())
if (import.meta.hot) import.meta.hot.dispose(() => scene?.dispose())
