import { track } from './analytics'

const albumUri = 'spotify:album:4jG9BnjtTMttg9E3sfg1B8'
const tracks = [
  ['6eGUJXdHOrlprCeqohtlW3', '苦難精算師', '4:05'],
  ['2OL3D6q6Qs1PY0NV3u4dNu', '缸', '3:06'],
  ['51LtYR0cpjc8wW33Dx0AWV', '空', '2:57'],
  ['1sVa1skVE7TerpNTWVyrGh', '人洞山', '3:27'],
  ['1GJTIMW1qLe9Y7mv9IW0IL', '孑', '0:55'],
  ['5zpFUmekUFVlDjKDTuCbtl', '白日夢', '3:44'],
  ['7iNnvOWQSTQPLn5WPu0gdU', '床', '3:52'],
  ['6DQYFsOi8HcYoCuqKPYSFq', '八', '3:46'],
  ['08jNiT4cHNretoUfjZcHqm', '老張', '3:39'],
  ['0YvNutuR31gfnDFSSiVbld', '芽', '3:12'],
  ['54hpc7UxPBdpcsC7xFKEWB', '但', '2:22'],
] as const
const initialTrack = `spotify:track:${tracks[2][0]}`

const playbackGlyph = `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="album-play-icon" d="M8 5.5v13l11-6.5z" fill="currentColor"/><path class="album-pause-icon" d="M8 6v12m8-12v12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>`

export const albumPlayerMarkup = `
  <div class="music-preview-content">
    <button class="album-play" type="button" data-spotify-uri="${albumUri}" data-track-name="앨범" aria-label="앨범 재생" autofocus>
      <img class="music-preview-artwork" src="https://i.scdn.co/image/ab67616d0000b2731fb78bbf9355ff55c3f6aac3" alt="瓦合 앨범 커버" width="640" height="640" loading="lazy" />
      <span class="album-cover-control">${playbackGlyph}</span>
    </button>
    <div class="album-playback">
      <div class="album-player-dock">
        <p id="album-player-status" role="status" hidden></p>
        <div id="music-preview-player" class="album-player"></div>
      </div>
      <div class="album-scroll" tabindex="0" role="region" aria-label="瓦合 수록곡">
        <ol class="album-track-list" role="list">
          ${tracks.map(([id, name, duration]) => `<li>
            <button class="album-track" type="button" data-spotify-uri="spotify:track:${id}" data-track-name="${name}" aria-label="${name} 재생">
              <span class="album-track-name" lang="zh-Hant">${name}</span>
              <span class="album-track-duration" aria-hidden="true">${duration}</span>
              <span class="album-track-control">${playbackGlyph}</span>
            </button>
          </li>`).join('')}
        </ol>
      </div>
    </div>
  </div>`

type PlaybackUpdate = { data: { playingURI?: string; isPaused: boolean } }
type SpotifyController = {
  loadEntity(uri: string): void
  play(): void
  pause(): void
  destroy(): void
  addListener(event: 'playback_update', callback: (event: PlaybackUpdate) => void): void
}
type SpotifyIframeApi = {
  createController(element: HTMLElement, options: { uri: string; width: number; height: number }, callback: (controller: SpotifyController) => void): void
}

let spotifyApi: Promise<SpotifyIframeApi | null> | undefined

function loadSpotifyApi() {
  return spotifyApi ??= new Promise(resolve => {
    const spotifyWindow = window as Window & { onSpotifyIframeApiReady?: (api: SpotifyIframeApi) => void }
    const script = document.createElement('script')
    script.src = 'https://open.spotify.com/embed/iframe-api/v1'
    const timeout = window.setTimeout(() => resolve(null), 6500)
    spotifyWindow.onSpotifyIframeApiReady = api => {
      window.clearTimeout(timeout)
      resolve(api)
    }
    script.addEventListener('error', () => {
      window.clearTimeout(timeout)
      resolve(null)
    }, { once: true })
    document.head.append(script)
  })
}

export function createAlbumPlayer(dialog: HTMLDialogElement) {
  const content = dialog.querySelector<HTMLElement>('.music-preview-content')!
  const scroll = dialog.querySelector<HTMLElement>('.album-scroll')!
  const player = dialog.querySelector<HTMLElement>('#music-preview-player')!
  const status = dialog.querySelector<HTMLElement>('#album-player-status')!
  const buttons = [...dialog.querySelectorAll<HTMLButtonElement>('button[data-spotify-uri]')]
  let controller: SpotifyController | undefined
  let entity = initialTrack
  let playingTrack: string | undefined
  let isPlaying = false
  let requestedPlay = false
  let fallback = false
  let session = 0
  let playbackHint = 0

  function showStatus(message: string) {
    if (status.textContent === message) return
    status.textContent = message
    status.hidden = !message
  }

  function updateButtons() {
    for (const button of buttons) {
      const uri = button.dataset.spotifyUri
      const current = uri === entity || uri === playingTrack
      const playing = current && isPlaying
      button.toggleAttribute('data-current', current)
      button.toggleAttribute('data-playing', playing)
      button.setAttribute('aria-label', `${button.dataset.trackName} ${playing ? '일시정지' : '재생'}`)
    }
  }

  function showFallbackPlayer() {
    const [, type, id] = entity.split(':')
    const url = `https://open.spotify.com/embed/${type}/${id}`
    if (player.querySelector('iframe')?.src !== url) {
      const iframe = document.createElement('iframe')
      iframe.src = url
      iframe.title = 'Spotify 음악 플레이어'
      iframe.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture'
      iframe.allowFullscreen = true
      player.replaceChildren(iframe)
    }
    if (requestedPlay) showStatus('Spotify 플레이어에서 재생을 눌러 주세요.')
  }

  function play() {
    controller?.play()
    window.clearTimeout(playbackHint)
    playbackHint = window.setTimeout(() => {
      if (dialog.open && !isPlaying) showStatus('Spotify 플레이어에서 재생을 눌러 주세요.')
    }, 4500)
  }

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const uri = button.dataset.spotifyUri!
      if (uri === entity || uri === playingTrack) {
        if (isPlaying) {
          controller?.pause()
          return
        }
      } else {
        entity = uri
        playingTrack = undefined
        isPlaying = false
        controller?.loadEntity(entity)
        showStatus('')
        updateButtons()
      }
      track('music_select', { example_id: 'album_player', music_item: button.dataset.trackName! })
      requestedPlay = true
      if (fallback) showFallbackPlayer()
      else if (controller) play()
    })
  }

  return {
    open() {
      const opening = ++session
      content.scrollTop = 0
      scroll.scrollTop = 0
      entity = initialTrack
      playingTrack = undefined
      isPlaying = false
      requestedPlay = false
      fallback = false
      showStatus('Spotify 플레이어를 불러오는 중입니다.')
      updateButtons()
      void loadSpotifyApi().then(api => {
        if (!dialog.open || opening !== session) return
        showStatus('')
        if (!api) {
          fallback = true
          showFallbackPlayer()
          return
        }
        const placeholder = document.createElement('div')
        player.replaceChildren(placeholder)
        api.createController(placeholder, { uri: entity, width: player.clientWidth, height: 152 }, current => {
          if (!dialog.open || opening !== session) {
            current.destroy()
            return
          }
          controller = current
          player.querySelector('iframe')?.setAttribute('title', 'Spotify 음악 플레이어')
          current.addListener('playback_update', ({ data }) => {
            if (!dialog.open || current !== controller || (data.playingURI && entity !== albumUri && data.playingURI !== entity)) return
            const currentUri = data.playingURI || playingTrack
            const playing = !data.isPaused
            if (currentUri === playingTrack && playing === isPlaying) return
            if (playing !== isPlaying || (playing && playingTrack && currentUri !== playingTrack)) {
              const uri = currentUri || entity
              const musicItem = tracks.find(([id]) => uri === `spotify:track:${id}`)?.[1] ?? '앨범'
              track(playing ? 'music_play' : 'music_pause', { example_id: 'album_player', music_item: musicItem })
            }
            playingTrack = currentUri
            isPlaying = playing
            if (isPlaying) showStatus('')
            updateButtons()
          })
          if (requestedPlay) play()
        })
      })
    },
    close() {
      session++
      window.clearTimeout(playbackHint)
      controller?.destroy()
      controller = undefined
      player.replaceChildren()
      showStatus('')
    },
  }
}
