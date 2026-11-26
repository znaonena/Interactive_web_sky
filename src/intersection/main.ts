import './style.css'
import logoUrl from '../assets/logo-vector.svg'
import { IntersectionScene } from './scene'

document.title = '차오동 — Form in place'
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="intersection hide-interface" id="intersection" aria-label="차오동 로고의 3D 교차로 설치 장면">
    <div class="scene-stage" id="scene-stage">
      <canvas id="intersection-canvas" aria-label="높은 곳에서 비스듬히 내려다본 사거리 중앙에 검은 크롬 로고 조형물이 서 있습니다."></canvas>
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
  </main>`

const root = document.querySelector<HTMLElement>('#intersection')!
const stage = document.querySelector<HTMLElement>('#scene-stage')!
const canvas = document.querySelector<HTMLCanvasElement>('#intersection-canvas')!
const loading = document.querySelector<HTMLElement>('#scene-loading')!
let scene: IntersectionScene | undefined

requestAnimationFrame(async () => {
  try {
    scene = new IntersectionScene(canvas, stage)
    await scene.ready
    root.dataset.ready = 'true'
    loading.hidden = true
  } catch (error) {
    scene?.dispose()
    console.error('Intersection scene failed', error)
    loading.hidden = true
    document.querySelector<HTMLElement>('#scene-error')!.hidden = false
  }
})

const toggle = document.querySelector<HTMLButtonElement>('#toggle-interface')!
toggle.addEventListener('click', () => {
  const hidden = root.classList.toggle('hide-interface')
  toggle.setAttribute('aria-pressed', String(hidden))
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
  const label = document.fullscreenElement ? '전체 화면 종료' : '전체 화면'
  fullscreen.setAttribute('aria-label', label)
  fullscreen.title = label
})
document.querySelector('#reload')!.addEventListener('click', () => location.reload())
if (import.meta.hot) import.meta.hot.dispose(() => scene?.dispose())
