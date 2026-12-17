import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createExampleTracker } from '../src/intersection/analytics.ts'

test('nested examples count visible time once across hiding, leaving and restoring', t => {
  const events: unknown[] = []
  let now = 0
  t.mock.method(performance, 'now', () => now)
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    gtag: (_: string, name: string, params: object) => events.push([name, params]),
  } })
  t.after(() => Reflect.deleteProperty(globalThis, 'window'))

  const tracker = createExampleTracker(true)
  tracker.open('intersection')
  now = 100
  tracker.open('truck')
  tracker.open('truck')
  now = 200
  tracker.hide('tab_hidden')
  tracker.hide('page_exit')
  tracker.close('truck')
  now = 1000
  tracker.show()
  tracker.show()
  now = 1020
  tracker.hide('page_exit')
  assert.deepEqual(events, [
    ['example_start', { example_id: 'intersection', start_reason: 'open' }],
    ['example_start', { example_id: 'truck', start_reason: 'open' }],
    ['example_end', { example_id: 'truck', end_reason: 'tab_hidden', duration_ms: 100 }],
    ['example_end', { example_id: 'intersection', end_reason: 'tab_hidden', duration_ms: 200 }],
    ['example_start', { example_id: 'intersection', start_reason: 'resume' }],
    ['example_end', { example_id: 'intersection', end_reason: 'page_exit', duration_ms: 20 }],
  ])
})
