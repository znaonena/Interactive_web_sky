import { CROSSWALK_CENTER_DISTANCE, CROSSWALK_DEPTH } from './crossing.ts'

// Dimensions in street-layout units, before the intersection's display scale.
export const TRUCK_PARKING = {
  firstBoundary: CROSSWALK_CENTER_DISTANCE + CROSSWALK_DEPTH / 2,
  truckStall: 1,
  sedanStall: 0,
  roadLine: 11.45,
  curbLine: 15.65,
  sidewalkEdge: 15.78,
  taper: 1.25,
  truckScale: 1.5,
}

// The parked sedan spans 6.83 units including its plates, with clearance at both ends.
const sedanStallEnd = TRUCK_PARKING.firstBoundary + 7.2
const truckStallEnd = sedanStallEnd + 12.6
export const TRUCK_PARKING_END = truckStallEnd + 12.6
export const PARKING_BOUNDARIES = [TRUCK_PARKING.firstBoundary, sedanStallEnd, truckStallEnd, TRUCK_PARKING_END] as const
