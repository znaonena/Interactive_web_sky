import { signalState, type CrossingAxis } from './traffic.ts'

export const VEHICLE_ROUTE_END = 110
export const VEHICLE_ROUTE_LENGTH = VEHICLE_ROUTE_END * 2
export const VEHICLE_STOP = -25
export const VEHICLE_GAP = 8.5
const CLEARING_SECONDS = 8.5

export interface VehicleMotion {
  distance: number
  speed: number
  acceleration?: number
  currentSpeed?: number
}

export function routePosition(distance: number) {
  return ((distance + VEHICLE_ROUTE_END) % VEHICLE_ROUTE_LENGTH + VEHICLE_ROUTE_LENGTH) % VEHICLE_ROUTE_LENGTH - VEHICLE_ROUTE_END
}

// Cars remain in the same order on a lane, including across the offscreen loop.
export function advanceVehicleLane(cars: VehicleMotion[], axis: CrossingAxis, dt: number, seconds: number) {
  if (!cars.length || dt <= 0) return
  const signal = signalState(seconds)
  const mayEnter = signal.vehicleGreenAxis === axis && signal.greenSecondsRemaining >= CLEARING_SECONDS
  const previous = cars.map(car => car.distance)
  for (let i = 0; i < cars.length; i++) {
    const car = cars[i]
    const leader = i === cars.length - 1 ? previous[0] + VEHICLE_ROUTE_LENGTH : previous[i + 1]
    const gap = leader - previous[i] - VEHICLE_GAP
    const position = routePosition(previous[i])
    const cruisingSpeed = car.currentSpeed === undefined
      ? car.speed
      : Math.min(car.speed, car.currentSpeed + (car.acceleration ?? 0) * dt)
    let movement = Math.max(0, Math.min(cruisingSpeed * dt, gap))
    if (!mayEnter && position <= VEHICLE_STOP && position + movement > VEHICLE_STOP) {
      movement = Math.max(0, VEHICLE_STOP - position)
    }
    car.distance += movement
    if (car.currentSpeed !== undefined) car.currentSpeed = movement / dt
  }
}
