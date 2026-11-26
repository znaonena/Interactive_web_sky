export type CrossingAxis = 'x' | 'z'

export const SIGNAL_PHASE_SECONDS = 30
export const ALL_RED_SECONDS = 2
export const GREEN_SECONDS = SIGNAL_PHASE_SECONDS - ALL_RED_SECONDS
// Begin the scene shortly before the south crossing changes from red to green.
export const SCENE_TRAFFIC_OFFSET_SECONDS = 56

export function signalState(seconds: number) {
  const window = Math.floor(Math.max(0, seconds) / SIGNAL_PHASE_SECONDS)
  const phaseSeconds = Math.max(0, seconds) % SIGNAL_PHASE_SECONDS
  const pedestrianGreenAxis: CrossingAxis | null = phaseSeconds < GREEN_SECONDS
    ? window % 2 === 0 ? 'x' : 'z'
    : null
  // People cross each road perpendicular to its vehicles, so both allowed motions share an axis.
  const vehicleGreenAxis = pedestrianGreenAxis
  return { window, phaseSeconds, pedestrianGreenAxis, vehicleGreenAxis, greenSecondsRemaining: Math.max(0, GREEN_SECONDS - phaseSeconds) }
}

export function canStartCrossing(axis: CrossingAxis, duration: number, seconds: number, delay = 0) {
  const state = signalState(seconds)
  return state.pedestrianGreenAxis === axis
    && state.phaseSeconds >= delay
    && state.greenSecondsRemaining >= duration + .75
}

export function cornerSignalState(cornerIndex: number, seconds: number) {
  const { pedestrianGreenAxis, vehicleGreenAxis } = signalState(seconds)
  const pedestrianAxis: CrossingAxis = cornerIndex % 2 === 0 ? 'x' : 'z'
  return {
    pedestrianGreen: pedestrianAxis === pedestrianGreenAxis,
    vehicleGreen: vehicleGreenAxis !== null && pedestrianAxis !== vehicleGreenAxis,
  }
}
