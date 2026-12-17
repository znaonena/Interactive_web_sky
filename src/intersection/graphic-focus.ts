import * as THREE from 'three'

export function graphicFrame(matrix: THREE.Matrix4, width: number, height: number,
  center = new THREE.Vector3(), normal = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0)) {
  const linear = new THREE.Matrix3().setFromMatrix4(matrix)
  const right = new THREE.Vector3().crossVectors(up, normal).applyMatrix3(linear)
  const vertical = up.clone().applyMatrix3(linear)
  const facing = new THREE.Vector3().crossVectors(right, vertical).normalize()
  return {
    maxDistance: Infinity,
    cropToBounds: false,
    center: center.clone().applyMatrix4(matrix),
    rotation: new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(right.clone().normalize(), vertical.clone().normalize(), facing),
    ),
    width: width * right.length(),
    height: height * vertical.length(),
  }
}

export type GraphicFrame = ReturnType<typeof graphicFrame>

export function framedView(frame: GraphicFrame, aspect: number) {
  const visibleHeight = Math.max(frame.height, frame.width / aspect) / (frame.cropToBounds ? 1 : .78)
  // Keep the camera near the surface even when a wide wall is framed on a narrow screen.
  const subjectSize = Math.max(frame.width, frame.height)
  const preferredDistance = frame.cropToBounds ? subjectSize * 2.4 : Math.min(visibleHeight / (2 * Math.tan(Math.PI / 8)), subjectSize)
  const distance = Math.min(preferredDistance, frame.maxDistance)
  const fov = THREE.MathUtils.radToDeg(2 * Math.atan(visibleHeight / (2 * distance)))
  // In a facade crop, keep the pavement and fixtures, but exclude the road in front of them.
  const near = frame.cropToBounds ? Math.max(.1, distance - 6) : .1
  return { center: frame.center, rotation: frame.rotation, distance, fov, near }
}
