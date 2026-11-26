import './style.css'
import { ParkScene } from './scene'
import { ANIMALS, CLOTHES, RIDES, SNACKS, SNACK_CORNER, ridePhase } from './shared'
import type { Player, RideId, Snapshot } from './shared'

document.title = '06. 하늘의숲 — 함께 노는 밤의 놀이공원'
const tree = '<svg viewBox="0 0 40 40" fill="none" aria-hidden="true"><path d="M19 5 9 21h6L6 32h26l-9-11h6L19 5Z" fill="currentColor"/><path d="M19 31v6" stroke="currentColor" stroke-width="3"/><path d="M32 5a5 5 0 0 0 4 8 6 6 0 1 1-4-8Z" fill="#ffe5a2"/></svg>'
const rideIcons: Record<RideId | 'snack', string> = { coaster: '〰', carousel: '♞', viking: '◡', snack: '☁' }
document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <main class="park-app">
    <canvas id="park-canvas" aria-label="보라빛 밤의 3D 놀이공원 하늘의숲"></canvas>
    <div class="park-vignette"></div>
    <header class="park-header">
      <a href="${import.meta.env.BASE_URL}" class="park-brand" title="차오동 홈으로 돌아가기"><span class="forest-mark">${tree}</span><span><strong>하늘의숲</strong><small>SKY FOREST · EXAMPLE 06</small></span></a>
      <div class="night-pill"><span>✧</span> 오늘 밤도, 반짝이는 순간들</div>
      <div class="header-actions"><span class="online-pill"><i></i><b id="online-count">0</b>명 함께하는 중</span><button id="share-park" class="icon-button" type="button" title="같은 네트워크의 친구 초대">초대 링크 ↗</button><button id="leave-park" class="icon-button joined-only" type="button">나가기</button></div>
    </header>
    <div class="park-title"><div class="park-eyebrow">A NIGHT TO REMEMBER</div><h1>별이 내리는 밤,<br>우리 같이 놀아요.</h1><p>작은 친구들과 함께 만드는 커다란 추억.</p></div>
    <aside class="attractions joined-only" aria-label="놀이공원 안내">
      <div class="panel-heading"><span>오늘의 설렘</span><small>PARK GUIDE</small></div>
      ${Object.entries(RIDES).map(([id, ride]) => `<button class="attraction-item" data-target="${id}" type="button"><span class="ride-icon ${id}">${rideIcons[id as RideId]}</span><span><strong>${ride.short}</strong><small id="ride-status-${id}">탑승 준비 중</small></span><b>↗</b></button>`).join('')}
      <button class="attraction-item" data-target="snack" type="button"><span class="ride-icon snack">☁</span><span><strong>구름 스낵코너</strong><small>달콤한 휴식이 필요할 때</small></span><b>↗</b></button>
      <div class="guide-note">✦ 가고 싶은 곳을 누르면 입구를 표시해요.</div>
    </aside>
    <div class="camera-tools"><button id="overview" type="button" title="전체 공원 / 내 캐릭터 시점">▦</button><button id="zoom-out" type="button" aria-label="화면 축소">−</button><button id="zoom-in" type="button" aria-label="화면 확대">+</button></div>
    <div class="player-card joined-only"><span class="player-color" id="player-color">✿</span><div><strong id="player-name"></strong><small id="player-animal"></small></div><span class="coin-badge">✦ <b id="coins">100</b><small>별코인</small></span></div>
    <div class="movement-help joined-only"><div class="keyboard-hint"><span>↑</span><div><span>←</span><span>↓</span><span>→</span></div><p>방향키로 산책해요</p></div><div id="joystick" class="joystick" aria-label="캐릭터 이동 조이스틱"><div class="joystick-ring"></div><div id="joystick-knob" class="joystick-knob">✣</div></div></div>
    <section class="interaction-card joined-only" aria-label="놀이기구 탑승"><span class="interaction-symbol" id="interaction-icon">♞</span><div><strong id="interaction-title">달빛 회전목마</strong><p id="interaction-description">입구로 걸어가 볼까요?</p></div><button id="interact" type="button" disabled>입구로 이동</button></section>
    <div class="park-footer"><span>WHERE LITTLE FRIENDS MAKE BIG MEMORIES</span><span><i id="connection-dot"></i><b id="connection-label">공원에 연결 중</b></span></div>
    <div id="join-overlay" class="join-overlay"><form id="join-form" class="join-card"><div class="join-badge">${tree}<span>WELCOME TO SKY FOREST</span></div><h2>오늘 밤의 친구는<br>어떤 모습일까요?</h2><p>커다란 얼굴, 작은 발걸음.<br>새로운 동물 친구가 되어 하늘의숲을 산책해요.</p><div class="character-tokens" aria-hidden="true"><span>🐰</span><span>🐻</span><span>🐱</span><i>✧</i></div><label for="nickname">공원에서 불릴 이름</label><input id="nickname" name="nickname" maxlength="12" placeholder="닉네임을 입력해 주세요" autocomplete="off" required /><div class="nickname-note">입장할 때마다 동물과 의상이 랜덤으로 정해져요.</div><button id="join-button" class="join-button" type="submit" disabled>공원에 연결 중… <span>↗</span></button><p id="join-error" class="join-error" role="status"></p><div class="join-bottom">✦ 입장 선물 <strong>100 별코인</strong> · 놀이기구는 무료!</div></form></div>
    <section id="snack-menu" class="snack-menu" hidden aria-label="스낵 메뉴"><div class="snack-heading"><span>☁ 구름 스낵코너</span><button id="close-snacks" type="button" aria-label="간식 메뉴 닫기">×</button></div><p>한 입 먹으면 밤이 조금 더 달콤해져요.</p>${Object.entries(SNACKS).map(([id, item]) => `<button class="snack-item" type="button" data-snack="${id}"><span>${item.icon}</span><strong>${item.name}</strong><small>✦ ${item.price}</small></button>`).join('')}</section>
    <div id="park-toast" class="park-toast" role="status"></div>
  </main>`

const get = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const app = get<HTMLElement>('.park-app')
const nickname = get<HTMLInputElement>('#nickname')
const joinButton = get<HTMLButtonElement>('#join-button')
const actionButton = get<HTMLButtonElement>('#interact')
const snackMenu = get<HTMLElement>('#snack-menu')
let scene: ParkScene | null = null
let socket: WebSocket | null = null
let ownId = '', players: Player[] = [], epoch = Date.now(), clockOffset = 0
let selected: RideId | 'snack' = 'carousel'
let manualSelectionAt = 0, reconnectTimer = 0, reconnectAttempt = 0, toastTimer = 0
let shareUrl = location.origin + import.meta.env.BASE_URL + '?example=6', joining = false, renderingFailed = false
let lastFrame = performance.now(), lastUI = 0
const keys = new Set<string>()
const touch = { x: 0, z: 0 }

function toast(message: string) {
  const element = get<HTMLElement>('#park-toast'); element.textContent = message; element.classList.add('visible')
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => element.classList.remove('visible'), 4000)
}
function send(value: unknown) { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(value)) }
function myPlayer() { return players.find(player => player.id === ownId) }
function receiveState(state: Snapshot) {
  clockOffset = state.now - Date.now(); epoch = state.epoch; players = state.players
  scene?.setPlayers(players, ownId)
}
function setConnected(connected: boolean) {
  get<HTMLElement>('#connection-dot').classList.toggle('connected', connected)
  get<HTMLElement>('#connection-label').textContent = connected ? '로컬 공원 연결됨' : '공원에 다시 연결 중'
  joinButton.disabled = !connected || joining || renderingFailed
  joinButton.innerHTML = connected ? '하늘의숲 입장하기 <span>↗</span>' : '공원에 연결 중… <span>↗</span>'
}
function connect() {
  const connection = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/park-socket`)
  socket = connection
  connection.addEventListener('open', () => { reconnectAttempt = 0; setConnected(true) })
  connection.addEventListener('message', event => {
    let message; try { message = JSON.parse(event.data) } catch { return }
    if (message.type === 'connected') {
      epoch = message.epoch; clockOffset = message.now - Date.now()
      if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && message.lanUrls?.length) shareUrl = message.lanUrls[0]
    } else if (message.type === 'welcome') {
      ownId = message.id; joining = false; receiveState(message)
      get<HTMLElement>('#join-overlay').classList.add('hidden'); app.classList.add('has-player'); app.classList.remove('riding')
      nickname.blur(); get<HTMLElement>('#join-error').textContent = ''
      scene?.setTarget(selected)
      const player = message.player as Player
      get<HTMLElement>('#player-name').textContent = player.nickname
      get<HTMLElement>('#player-animal').textContent = `${ANIMALS[player.appearance.animal]} 친구 · 오늘 밤의 나`
      get<HTMLElement>('#player-color').style.background = CLOTHES[player.appearance.clothing]
      toast(`${player.nickname}님, 환영해요! 입장 선물로 100 별코인을 받았어요.`)
    } else if (message.type === 'state') receiveState(message)
    else if (message.type === 'notice') {
      if (joining && message.error) { joining = false; setConnected(true); get<HTMLElement>('#join-error').textContent = message.error }
      else toast(message.error || message.message)
    }
  })
  connection.addEventListener('close', () => {
    if (socket !== connection) return
    const wasInside = !!ownId
    ownId = ''; joining = false; keys.clear(); touch.x = touch.z = 0
    players = []; scene?.setPlayers([], ''); scene?.setTarget(null); app.classList.remove('has-player', 'riding')
    snackMenu.hidden = true; get<HTMLElement>('#join-overlay').classList.remove('hidden'); setConnected(false)
    if (wasInside) get<HTMLElement>('#join-error').textContent = '연결이 끊어졌어요. 연결 후 다시 입장해 주세요.'
    clearTimeout(reconnectTimer); reconnectTimer = window.setTimeout(connect, Math.min(5000, 800 * ++reconnectAttempt))
  })
  connection.addEventListener('error', () => { get<HTMLElement>('#join-error').textContent = '공원 서버에 연결할 수 없어요. 서버가 실행 중인지 확인해 주세요.' })
}

get<HTMLFormElement>('#join-form').addEventListener('submit', event => {
  event.preventDefault()
  if (joining || socket?.readyState !== WebSocket.OPEN || renderingFailed) return
  const name = nickname.value.trim()
  if (!name) { nickname.focus(); return }
  joining = true; joinButton.disabled = true; joinButton.textContent = '친구를 만나러 가는 중…'
  send({ type: 'join', nickname: name })
})
get<HTMLButtonElement>('#leave-park').addEventListener('click', () => { nickname.value = ''; ownId = ''; socket?.close() })
get<HTMLButtonElement>('#share-park').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(shareUrl); toast('초대 주소를 복사했어요. 같은 Wi-Fi의 친구에게 보내 주세요.') }
  catch { toast(`같은 네트워크에서 접속: ${shareUrl}`) }
})
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-target]')) button.addEventListener('click', () => {
  selected = button.dataset.target as RideId | 'snack'; manualSelectionAt = Date.now(); scene?.setTarget(selected)
  if (scene) scene.overview = false
  toast(`${selected === 'snack' ? SNACK_CORNER.name : RIDES[selected].name} 입구를 표시했어요. 방향키로 이동해 주세요.`)
})
actionButton.addEventListener('click', () => {
  const player = myPlayer(); if (!player) return
  if (player.ride) send({ type: 'exit' })
  else if (selected === 'snack') snackMenu.hidden = !snackMenu.hidden
  else send({ type: 'board', ride: selected })
})
get<HTMLButtonElement>('#close-snacks').addEventListener('click', () => { snackMenu.hidden = true })
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-snack]')) button.addEventListener('click', () => { send({ type: 'buy', kind: button.dataset.snack }); snackMenu.hidden = true })
get<HTMLButtonElement>('#overview').addEventListener('click', () => { if (scene) { scene.overview = !scene.overview; get<HTMLElement>('#overview').classList.toggle('active', scene.overview) } })
get<HTMLButtonElement>('#zoom-in').addEventListener('click', () => { if (scene) scene.zoom = Math.max(.65, scene.zoom - .15) })
get<HTMLButtonElement>('#zoom-out').addEventListener('click', () => { if (scene) scene.zoom = Math.min(1.65, scene.zoom + .15) })

window.addEventListener('keydown', event => {
  if (!ownId || (event.target as HTMLElement).matches('input,textarea')) return
  if (event.key.startsWith('Arrow')) { event.preventDefault(); keys.add(event.key) }
  if (event.key === 'Escape') snackMenu.hidden = true
})
window.addEventListener('keyup', event => keys.delete(event.key))
function stopMovement() { keys.clear(); touch.x = touch.z = 0; get<HTMLElement>('#joystick-knob').style.transform = 'translate(0,0)'; send({ type: 'input', x: 0, z: 0 }) }
window.addEventListener('blur', stopMovement)
document.addEventListener('visibilitychange', () => { stopMovement(); lastFrame = performance.now() })
const joystick = get<HTMLElement>('#joystick')
let joystickPointer: number | null = null
function moveJoystick(event: PointerEvent) {
  const bounds = joystick.getBoundingClientRect(), dx = event.clientX - bounds.left - bounds.width / 2, dy = event.clientY - bounds.top - bounds.height / 2
  const length = Math.max(35, Math.hypot(dx, dy)); touch.x = dx / length; touch.z = dy / length
  get<HTMLElement>('#joystick-knob').style.transform = `translate(${touch.x * 35}px,${touch.z * 35}px)`
}
joystick.addEventListener('pointerdown', event => { event.preventDefault(); joystickPointer = event.pointerId; joystick.setPointerCapture(event.pointerId); moveJoystick(event) })
joystick.addEventListener('pointermove', event => { if (event.pointerId === joystickPointer) moveJoystick(event) })
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture']) joystick.addEventListener(event, () => { joystickPointer = null; stopMovement() })
window.setInterval(() => { if (ownId) send({ type: 'input', x: touch.x || Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), z: touch.z || Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')) }) }, 50)

function updateUI(now: number) {
  get<HTMLElement>('#online-count').textContent = String(players.length)
  for (const id of Object.keys(RIDES) as RideId[]) {
    const phase = ridePhase(id, now, epoch), occupied = players.filter(player => player.ride?.id === id).length
    get<HTMLElement>(`#ride-status-${id}`).textContent = phase.boarding ? `탑승 가능 · ${Math.ceil(phase.remaining)}초 후 출발 · ${occupied}/${RIDES[id].capacity}` : `운행 중 · ${Math.ceil(phase.remaining)}초 후 도착`
  }
  const player = myPlayer(); if (!player) return
  get<HTMLElement>('#coins').textContent = String(player.coins)
  app.classList.toggle('riding', !!player.ride)
  if (player.ride) {
    const ride = RIDES[player.ride.id], phase = ridePhase(player.ride.id, now, epoch)
    get<HTMLElement>('#interaction-icon').textContent = rideIcons[player.ride.id]
    get<HTMLElement>('#interaction-title').textContent = ride.name
    get<HTMLElement>('#interaction-description').textContent = phase.boarding ? `출발까지 ${Math.ceil(phase.remaining)}초 · 친구들과 함께 기다려요` : `신나는 여행 중! ${Math.ceil(phase.remaining)}초 뒤 도착해요`
    actionButton.disabled = !phase.boarding; actionButton.textContent = phase.boarding ? '내리기' : '운행 중'
    scene?.setTarget(null)
  } else {
    const targets = [...Object.keys(RIDES), 'snack'] as (RideId | 'snack')[]
    const nearest = targets.map(id => { const point = id === 'snack' ? SNACK_CORNER : RIDES[id]; return { id, distance: Math.hypot(player.x - point.x, player.z - point.z) } }).sort((a, b) => a.distance - b.distance)[0]
    if (nearest.distance < 3.5 && Date.now() - manualSelectionAt > 2000) selected = nearest.id
    const target = selected === 'snack' ? SNACK_CORNER : RIDES[selected], distance = Math.hypot(player.x - target.x, player.z - target.z)
    scene?.setTarget(selected)
    get<HTMLElement>('#interaction-icon').textContent = rideIcons[selected]
    get<HTMLElement>('#interaction-title').textContent = target.name
    if (distance > 3.5) { get<HTMLElement>('#interaction-description').textContent = `입구까지 ${Math.ceil(distance)}m · 반짝이는 표시를 따라 걸어가요`; actionButton.disabled = true; actionButton.textContent = '입구로 이동' }
    else if (selected === 'snack') { get<HTMLElement>('#interaction-description').textContent = '별코인으로 달콤한 간식을 골라보세요'; actionButton.disabled = false; actionButton.textContent = '간식 사먹기' }
    else {
      const phase = ridePhase(selected, now, epoch), full = players.filter(p => p.ride?.id === selected).length >= RIDES[selected].capacity
      get<HTMLElement>('#interaction-description').textContent = phase.boarding ? `무료 탑승 · ${Math.ceil(phase.remaining)}초 후 함께 출발해요` : `${Math.ceil(phase.remaining)}초 후 다음 탑승이 시작돼요`
      actionButton.disabled = !phase.boarding || full; actionButton.textContent = full ? '좌석이 찼어요' : phase.boarding ? '탑승하기' : '잠시 기다려요'
    }
    if (Math.hypot(player.x - SNACK_CORNER.x, player.z - SNACK_CORNER.z) > 3.5) snackMenu.hidden = true
  }
  document.querySelectorAll<HTMLElement>('[data-target]').forEach(button => button.classList.toggle('selected', button.dataset.target === selected))
}

try {
  scene = new ParkScene(get<HTMLCanvasElement>('#park-canvas'))
  new ResizeObserver(() => scene?.resize(innerWidth, innerHeight)).observe(app)
} catch (error) {
  renderingFailed = true; get<HTMLElement>('#join-error').textContent = '3D 화면을 시작하지 못했어요. 브라우저의 하드웨어 가속을 켜고 다시 열어 주세요.'; console.error(error)
}
connect()
function frame(at: number) {
  const dt = Math.min(.05, (at - lastFrame) / 1000); lastFrame = at
  const now = Date.now() + clockOffset
  scene?.render(dt, now, epoch)
  if (at - lastUI > 150) { updateUI(now); lastUI = at }
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)
