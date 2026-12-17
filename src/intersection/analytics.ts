type ExampleId = 'intersection' | 'truck' | 'manhole' | 'posters' | 'storefront' | 'graffiti' | 'album_player' | 'social_links'
type EventName = 'example_start' | 'example_end' | 'scene_load_error' | 'music_select' | 'music_play' | 'music_pause' | 'destination_click' | 'interface_toggle' | 'fullscreen_change'
type Parameters = { example_id: ExampleId } & Record<string, string | number>

declare global {
  interface Window {
    gtag?: (command: 'event', name: EventName, parameters: Parameters) => void
  }
}

export function track(name: EventName, parameters: Parameters) {
  try {
    window.gtag?.('event', name, parameters)
  } catch {
    // Analytics is optional for scene controls and outbound navigation.
  }
}

// Each open example keeps its own foreground interval, including nested dialogs.
export function createExampleTracker(visible: boolean) {
  const open = new Map<ExampleId, number | 'new' | 'paused'>()

  function start(id: ExampleId, reason: 'open' | 'resume') {
    open.set(id, performance.now())
    track('example_start', { example_id: id, start_reason: reason })
  }

  function finish(id: ExampleId, reason: string) {
    const since = open.get(id)
    if (typeof since !== 'number') return
    open.set(id, 'paused')
    track('example_end', { example_id: id, end_reason: reason, duration_ms: Math.round(performance.now() - since) })
  }

  return {
    open(id: ExampleId) {
      if (open.has(id)) return
      if (visible) start(id, 'open')
      else open.set(id, 'new')
    },
    close(id: ExampleId) {
      finish(id, 'close')
      open.delete(id)
    },
    hide(reason: 'tab_hidden' | 'page_exit') {
      if (!visible) return
      visible = false
      for (const id of [...open.keys()].reverse()) finish(id, reason)
    },
    show() {
      if (visible) return
      visible = true
      for (const [id, since] of open) start(id, since === 'new' ? 'open' : 'resume')
    },
  }
}
