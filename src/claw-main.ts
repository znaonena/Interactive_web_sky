import './style.css'
import { ClawGame, OUTLET } from './claw-game'
import type { Phase } from './claw-game'
import { ClawScene } from './claw-scene'

const star = '<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 3v26M3 16h26M7 7l18 18M7 25 25 7" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>'
const arrow = (rotation: number) => `<svg viewBox="0 0 24 24" fill="none" style="transform:rotate(${rotation}deg)" aria-hidden="true"><path d="m7 13 5-5 5 5M12 8v10" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="shell">
    <header class="topbar">
      <a class="brand" href="./" aria-label="Plush Club 홈"><span class="brand-symbol">${star}</span><span>plush club<span class="brand-period">.</span></span></a>
      <a class="header-center" href="${import.meta.env.BASE_URL}?example=6">06 · 하늘의숲으로 가기 ↗</a>
      <button class="refill-button" id="refill" type="button"><span>↻</span> 인형 다시 채우기</button>
    </header>
    <section class="experience" aria-label="3차원 인형뽑기 게임">
      <div class="stage" id="stage">
        <canvas id="scene" aria-label="3D 인형뽑기 기계. 방향키로 이동하고 스페이스로 집게를 내립니다."></canvas>
        <div class="machine-id"><span class="live-dot"></span> THE CLAW MACHINE <span>NO. 008</span></div>
        <button class="camera-reset" id="camera-reset" type="button" title="처음 시점으로" aria-label="카메라 처음 시점으로">↺</button>
        <div class="stage-caption"><span>DESIGNED FOR LITTLE WINS.</span><span>드래그해 둘러보기 <i>·</i> 스크롤로 확대</span></div>
        <div class="scene-error" id="scene-error" hidden>3D 화면을 시작할 수 없어요. 브라우저의 하드웨어 가속을 켜고 새로고침해 주세요.</div>
        <div class="prize-toast" id="prize-toast" role="status">${star}<span>새로운 친구를 만났어요!</span></div>
      </div>
      <aside class="play-panel">
        <div class="eyebrow"><span></span> A LITTLE LUCK, A LITTLE SKILL</div>
        <h1>작은 행운을<br><em>잡아보세요.</em></h1>
        <p class="intro-copy">마음에 드는 친구에게 한 걸음 더.<br>집게를 움직여 나만의 인형을 데려오세요.</p>
        <div class="game-stats"><div><span>도전 횟수</span><strong id="attempts">00</strong></div><div><span>만난 친구</span><strong id="wins">00<small>개</small></strong></div><span class="free-play">FREE<br>PLAY</span></div>
        <div class="status-card">
          <div class="status-heading"><span class="status-dot" id="status-dot"></span><strong id="status-title">집게 위치를 맞춰주세요</strong><span class="status-badge" id="status-badge">READY</span></div>
          <p id="status-description">마음에 드는 인형 위로 집게를 옮겨보세요.</p>
          <div class="phase-track" aria-label="진행 단계"><span class="current">이동</span><i></i><span>내리기</span><i></i><span>집기</span><i></i><span>꺼내기</span></div>
        </div>
        <div class="position-controls">
          <div class="map-block"><div class="section-label">위에서 본 위치 <span>TOP VIEW</span></div><canvas id="aim-map" width="400" height="280" aria-label="인형과 집게 위치 안내도"></canvas><div class="map-legend"><i></i> 집게 위치 <span>▧ 인형 출구</span></div></div>
          <div class="direction-controls"><span class="section-label">집게 이동</span><div class="dpad"><button class="direction up" data-key="ArrowUp" type="button" aria-label="집게 뒤로 이동">${arrow(0)}</button><button class="direction left" data-key="ArrowLeft" type="button" aria-label="집게 왼쪽 이동">${arrow(-90)}</button><span class="dpad-center">✣</span><button class="direction right" data-key="ArrowRight" type="button" aria-label="집게 오른쪽 이동">${arrow(90)}</button><button class="direction down" data-key="ArrowDown" type="button" aria-label="집게 앞으로 이동">${arrow(180)}</button></div><span class="direction-caption">키보드 방향키 또는 버튼</span></div>
        </div>
        <button class="drop-button" id="drop" type="button"><span id="drop-label">집게 내리기</span><kbd>SPACE <span>↵</span></kbd></button>
        <p class="control-note" id="control-note">스페이스를 누르면 인형뽑기가 자동으로 진행돼요.</p>
        <div class="gentle-note">${star}<p>조금 아슬아슬해도 괜찮아요.<br>작은 행운은 다시 찾아오니까요.</p></div>
      </aside>
    </section>
    <footer class="page-footer"><span>PLUSH CLUB — THE LITTLE JOY COLLECTION</span><span>NO COINS NEEDED. JUST A LITTLE LUCK.</span></footer>
  </main>`

const get = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const canvas = get<HTMLCanvasElement>('#scene')
const stage = get<HTMLElement>('#stage')
const dropButton = get<HTMLButtonElement>('#drop')
const refillButton = get<HTMLButtonElement>('#refill')
const directions = [...document.querySelectorAll<HTMLButtonElement>('.direction')]
const map = get<HTMLCanvasElement>('#aim-map').getContext('2d')!
const keys = new Set<string>()
let game = new ClawGame()
let scene: ClawScene | null = null
let lastPhase: Phase | null = null
let lastWins = 0
let toastTimer = 0
let lastFrame = performance.now()

const phaseContent: Record<Phase, [string, string, number]> = {
  ready: ['집게 위치를 맞춰주세요', 'READY', 0],
  lowering: ['집게가 내려가고 있어요', 'DROPPING', 1],
  closing: ['친구를 꼭 잡는 중이에요', 'GRABBING', 2],
  lifting: ['조심조심, 들어 올려요', 'LIFTING', 2],
  travel: ['인형 출구로 이동해요', 'MOVING', 3],
  releasing: ['집게를 펼치고 있어요', 'RELEASING', 3],
  returning: ['다음 도전을 준비해요', 'RETURNING', 3],
}

function drop() {
  if (!scene || !game.drop()) return
  keys.clear()
  updateUI()
}

function updateUI() {
  const busy = game.phase !== 'ready'
  dropButton.disabled = busy || !scene
  refillButton.disabled = busy
  directions.forEach(button => { button.disabled = busy || !scene; button.classList.toggle('pressed', keys.has(button.dataset.key!)) })
  get<HTMLElement>('#attempts').textContent = String(game.attempts).padStart(2, '0')
  get<HTMLElement>('#wins').innerHTML = `${String(game.won).padStart(2, '0')}<small>개</small>`
  get<HTMLElement>('#status-description').textContent = busy ? (game.message.includes('미끄러') ? game.message : '자동 진행 중이에요. 잠시만 기다려 주세요.') : game.message
  if (lastPhase !== game.phase) {
    lastPhase = game.phase
    const [title, badge, index] = phaseContent[game.phase]
    get<HTMLElement>('#status-title').textContent = title
    get<HTMLElement>('#status-badge').textContent = badge
    get<HTMLElement>('#status-dot').classList.toggle('busy', busy)
    get<HTMLElement>('#drop-label').textContent = busy ? '인형뽑기 진행 중' : '집게 내리기'
    get<HTMLElement>('#control-note').textContent = busy ? '집게가 돌아올 때까지 방향키와 스페이스 입력이 잠겨요.' : '스페이스를 누르면 인형뽑기가 자동으로 진행돼요.'
    document.querySelectorAll('.phase-track > span').forEach((item, i) => { item.classList.toggle('current', i === index); item.classList.toggle('done', i < index) })
  }
  if (game.won > lastWins) {
    lastWins = game.won
    get<HTMLElement>('#prize-toast').classList.add('visible')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(() => get<HTMLElement>('#prize-toast').classList.remove('visible'), 3500)
  }
}

function drawMap() {
  const x = (value: number) => 20 + (value + 3.1) / 6.2 * 360
  const z = (value: number) => 18 + (value + 2.2) / 4.4 * 244
  map.clearRect(0, 0, 400, 280)
  map.fillStyle = '#e9e6dd'; map.beginPath(); map.roundRect(6, 6, 388, 268, 15); map.fill()
  map.strokeStyle = '#d9d7cd'; map.lineWidth = 1
  for (let i = 1; i < 5; i++) { map.beginPath(); map.moveTo(10 + i * 76, 12); map.lineTo(10 + i * 76, 268); map.stroke() }
  for (let i = 1; i < 4; i++) { map.beginPath(); map.moveTo(12, 12 + i * 64); map.lineTo(388, 12 + i * 64); map.stroke() }
  map.fillStyle = '#c6b5a2'; map.beginPath(); map.roundRect(x(OUTLET.x) - 40, z(OUTLET.z) - 36, 80, 70, 6); map.fill()
  map.fillStyle = '#f5eee3'; map.font = '17px sans-serif'; map.textAlign = 'center'; map.fillText('OUT', x(OUTLET.x), z(OUTLET.z) + 5)
  for (const toy of game.toys) {
    if (toy.state === 'won' || toy.state === 'chute') continue
    map.fillStyle = toy.color; map.strokeStyle = '#8d8575'; map.lineWidth = 1.5
    map.beginPath(); map.arc(x(toy.x), z(toy.z), 15 * toy.scale, 0, Math.PI * 2); map.fill(); map.stroke()
  }
  const cx = x(game.claw.x), cy = z(game.claw.z)
  map.strokeStyle = '#a55e48'; map.lineWidth = 2.5; map.beginPath(); map.arc(cx, cy, 19, 0, Math.PI * 2); map.stroke()
  map.beginPath(); map.moveTo(cx - 27, cy); map.lineTo(cx + 27, cy); map.moveTo(cx, cy - 27); map.lineTo(cx, cy + 27); map.stroke()
}

window.addEventListener('keydown', event => {
  if (event.code === 'Space' || event.key.startsWith('Arrow')) {
    event.preventDefault()
    if (event.code === 'Space') { if (!event.repeat) drop() }
    else if (game.phase === 'ready') keys.add(event.key)
  }
})
window.addEventListener('keyup', event => keys.delete(event.key))
window.addEventListener('blur', () => keys.clear())
document.addEventListener('visibilitychange', () => { keys.clear(); lastFrame = performance.now() })
for (const button of directions) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault()
    if (game.phase !== 'ready') return
    keys.add(button.dataset.key!); button.setPointerCapture(event.pointerId)
  })
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(event, () => keys.delete(button.dataset.key!))
}
dropButton.addEventListener('click', drop)
get<HTMLButtonElement>('#camera-reset').addEventListener('click', () => scene?.resetCamera())
refillButton.addEventListener('click', () => {
  if (game.phase !== 'ready') return
  game = new ClawGame(); scene?.setGame(game); keys.clear(); lastWins = 0; lastPhase = null
  get<HTMLElement>('#prize-toast').classList.remove('visible'); updateUI()
})

try {
  scene = new ClawScene(canvas, game)
  new ResizeObserver(() => { const rect = stage.getBoundingClientRect(); scene?.resize(rect.width, rect.height) }).observe(stage)
} catch (error) {
  get<HTMLElement>('#scene-error').hidden = false
  console.error('Unable to initialize the claw machine', error)
}

function frame(now: number) {
  const dt = Math.min((now - lastFrame) / 1000, .05); lastFrame = now
  game.step(dt, { x: Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), z: Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')) })
  scene?.render(dt)
  updateUI(); drawMap()
  requestAnimationFrame(frame)
}
updateUI(); drawMap(); requestAnimationFrame(frame)
