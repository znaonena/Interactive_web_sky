import * as THREE from 'three'
import { solveArmReach } from './walking-gestures.ts'

export type ProceduralGait = {
  phase: { value: number }
  activity: { value: number }
  stride: { value: number }
  look: { value: THREE.Vector2 }
  touch: { value: number }
  setHairTouch: (weight: number, brush: number) => void
}

type Joint = [number, number, number]
type ArmLandmarks = [shoulder: Joint, elbow: Joint, wrist: Joint]

// Rest pose landmarks in figure heights, with X and Z centered on the model.
const freeArms: Partial<Record<string, ArmLandmarks>> = {
  daniel: [[.112, .799, -.015], [.151, .635, .01], [.145, .479, .014]],
  leo: [[.103, .794, .012], [.135, .641, .019], [.12, .501, .038]],
  theo: [[.111, .797, -.009], [.146, .648, .012], [.143, .504, .027]],
  riley: [[.101, .809, -.025], [.138, .658, -.006], [.147, .491, -.01]],
  amara: [[.094, .807, -.011], [.134, .654, .023], [.133, .51, .027]],
}

function rotationBetweenSegments(base: THREE.Vector3, tip: THREE.Vector3, start: THREE.Vector3, end: THREE.Vector3, matrix: THREE.Matrix4) {
  const from = tip.clone().sub(base).normalize()
  const to = end.clone().sub(start).normalize()
  matrix.makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(from, to))
  matrix.setPosition(base.clone().applyMatrix4(matrix).negate().add(start))
}

// The static assets have no bones. Animate in figure space so skin, clothing,
// shoes, and hair follow the same movement even when stored in separate meshes.
export function attachProceduralGait(model: THREE.Object3D, style: 'walk' | 'skate' = 'walk', modelName = ''): ProceduralGait {
  model.updateMatrixWorld(true)
  const worldToFigure = model.matrixWorld.clone().invert()
  const meshes: { mesh: THREE.Mesh; toFigure: THREE.Matrix4 }[] = []
  const bounds = new THREE.Box3().makeEmpty()
  model.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    mesh.geometry.computeBoundingBox()
    const toFigure = worldToFigure.clone().multiply(mesh.matrixWorld)
    bounds.union(mesh.geometry.boundingBox!.clone().applyMatrix4(toFigure))
    meshes.push({ mesh, toFigure })
  })
  const center = bounds.getCenter(new THREE.Vector3())
  const size = bounds.getSize(new THREE.Vector3())
  const phase = { value: 0 }
  const activity = { value: 0 }
  const stride = { value: .13 }
  const look = { value: new THREE.Vector2() }
  const touch = { value: 0 }
  const upperReach = { value: new THREE.Matrix4() }
  const forearmReach = { value: new THREE.Matrix4() }
  const landmarks = style === 'walk' ? freeArms[modelName] : undefined
  const arm = landmarks?.map(joint => new THREE.Vector3(...joint))
  const elbow = new THREE.Vector3(), wrist = new THREE.Vector3()
  const target = new THREE.Vector3(), elbowOut = new THREE.Vector3(1, -.6, .65)
  const skating = style === 'skate'

  // Recover each sole's rest offset so models already posed mid-stride can take
  // full alternating steps without retaining a permanent leading foot.
  const feet = [new THREE.Box3(), new THREE.Box3()]
  const crown = new THREE.Box3()
  const point = new THREE.Vector3()
  for (const { mesh, toFigure } of meshes) {
    const positions = mesh.geometry.getAttribute('position')
    for (let index = 0; index < positions.count; index++) {
      point.fromBufferAttribute(positions, index).applyMatrix4(toFigure)
      if (point.y < bounds.min.y + size.y * .15) feet[point.x < center.x ? 0 : 1].expandByPoint(point)
      if (point.y > bounds.max.y - size.y * .11) crown.expandByPoint(point)
    }
  }
  const lowestSole = Math.min(...feet.filter(foot => !foot.isEmpty()).map(foot => foot.min.y))
  const footCenters = feet.map(foot => foot.isEmpty() ? center.z : (foot.min.z + foot.max.z) * .5)
  const groundY = (Number.isFinite(lowestSole) ? lowestSole - bounds.min.y : 0) / size.y
  const ankleYs = feet.map(foot => (foot.isEmpty() ? groundY : (foot.min.y - bounds.min.y) / size.y) + .062)
  const ankleZs = footCenters.map(z => (z - center.z) / size.y - .025)
  const hipZ = (ankleZs[0] + ankleZs[1]) * .5
  const headCenter = crown.getCenter(new THREE.Vector3()).sub(new THREE.Vector3(center.x, bounds.min.y, center.z)).divideScalar(size.y)
  headCenter.y = .865

  for (const { mesh, toFigure } of meshes) {
    const fromFigure = toFigure.clone().invert()
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
    for (const material of materials) {
      const previous = material.onBeforeCompile
      const previousKey = material.customProgramCacheKey.bind(material)
      material.onBeforeCompile = (shader, renderer) => {
        previous(shader, renderer)
        shader.uniforms.uWalkerPhase = phase
        shader.uniforms.uWalkerActivity = activity
        shader.uniforms.uWalkerStride = stride
        shader.uniforms.uWalkerLook = look
        shader.uniforms.uWalkerTouch = touch
        shader.uniforms.uWalkerUpperReach = upperReach
        shader.uniforms.uWalkerForearmReach = forearmReach
        shader.uniforms.uWalkerToFigure = { value: toFigure }
        shader.uniforms.uWalkerFromFigure = { value: fromFigure }
        shader.uniforms.uWalkerOrigin = { value: new THREE.Vector3(center.x, bounds.min.y, center.z) }
        shader.uniforms.uWalkerHead = { value: headCenter }
        shader.uniforms.uWalkerHeight = { value: size.y }
        shader.uniforms.uWalkerWidth = { value: size.x / size.y }
        shader.uniforms.uWalkerAnkleY = { value: new THREE.Vector2(...ankleYs) }
        shader.uniforms.uWalkerAnkleZ = { value: new THREE.Vector2(...ankleZs) }
        shader.uniforms.uWalkerHipZ = { value: hipZ }
        shader.uniforms.uWalkerGroundY = { value: groundY }
        const glslJoint = (joint: Joint) => `vec3(${joint.map(n => n.toFixed(6)).join(', ')})`
        shader.vertexShader = `
          uniform float uWalkerPhase, uWalkerActivity, uWalkerStride, uWalkerHeight, uWalkerWidth, uWalkerTouch;
          uniform vec2 uWalkerLook, uWalkerAnkleY, uWalkerAnkleZ;
          uniform float uWalkerHipZ, uWalkerGroundY;
          uniform vec3 uWalkerOrigin, uWalkerHead;
          uniform mat4 uWalkerToFigure, uWalkerFromFigure, uWalkerUpperReach, uWalkerForearmReach;
          vec2 walkerRotate(vec2 v, float angle) {
            float c = cos(angle), s = sin(angle);
            return vec2(c * v.x - s * v.y, s * v.x + c * v.y);
          }
          vec2 walkerSegment(vec2 point, vec2 start, vec2 end, vec2 posedStart, vec2 posedEnd) {
            vec2 axis = end - start;
            vec2 offset = point - start;
            vec2 local = vec2(dot(offset, axis), dot(offset, vec2(-axis.y, axis.x))) / max(dot(axis, axis), 0.0001);
            vec2 posedAxis = posedEnd - posedStart;
            return posedStart + local.x * posedAxis + local.y * vec2(-posedAxis.y, posedAxis.x);
          }
          vec2 walkerLeg(vec2 rest, vec2 ankle, float step, float swing, float pelvisY) {
            // All joint coordinates here are (height, forward), in figure heights.
            vec2 hip = vec2(0.51, uWalkerHipZ);
            vec2 knee = mix(hip, ankle, 0.5);
            float groundAnkle = uWalkerGroundY + 0.062;
            float lift = sin(3.141593 * swing);
            vec2 posedHip = hip + vec2(pelvisY, 0.0);
            vec2 posedAnkle = vec2(groundAnkle + 0.060 * lift * lift, hip.y + step * uWalkerStride);
            vec2 reach = posedAnkle - posedHip;
            float legLength = hip.x - groundAnkle;
            float bend = 0.5 * sqrt(max(0.0, legLength * legLength - dot(reach, reach)));
            vec2 posedKnee = (posedHip + posedAnkle) * 0.5 + normalize(vec2(reach.y, -reach.x)) * bend;
            vec2 thigh = walkerSegment(rest, hip, knee, posedHip, posedKnee);
            vec2 shin = walkerSegment(rest, knee, ankle, posedKnee, posedAnkle);
            vec2 leg = mix(shin, thigh, smoothstep(knee.x - 0.024, knee.x + 0.024, rest.x));
            // The sole stays level during support. During recovery the toe trails the ankle.
            float footPitch = 0.28 * lift * cos(3.141593 * swing);
            vec2 foot = posedAnkle + walkerRotate(rest - ankle, footPitch);
            return mix(rest, mix(foot, leg, smoothstep(ankle.x, ankle.x + 0.045, rest.x)), uWalkerActivity);
          }
          float walkerAlong(vec3 p, vec3 a, vec3 b) {
            vec3 ab = b - a;
            return dot(p - a, ab) / dot(ab, ab);
          }
          ${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 gaitRest = ((uWalkerToFigure * vec4(position, 1.0)).xyz - uWalkerOrigin) / uWalkerHeight;
          vec3 gaitPoint = gaitRest;
          float gaitY = gaitRest.y;
          bool gaitPositive = gaitRest.x >= 0.0;
          float gaitSide = gaitPositive ? 1.0 : -1.0;
          float gaitCycle = fract(uWalkerPhase / 6.283185 + (gaitPositive ? 0.0 : 0.5));
          float gaitSwing = clamp((gaitCycle - 0.60) / 0.40, 0.0, 1.0);
          // The planted foot travels backward at constant speed. Only the recovering foot lifts.
          float gaitForward = gaitCycle < 0.60 ? 1.0 - 2.0 * gaitCycle / 0.60 : mix(-1.0, 1.0, smoothstep(0.0, 1.0, gaitSwing));
          float gaitOtherCycle = fract(gaitCycle + 0.5);
          float gaitOtherSwing = clamp((gaitOtherCycle - 0.60) / 0.40, 0.0, 1.0);
          float gaitOtherForward = gaitOtherCycle < 0.60 ? 1.0 - 2.0 * gaitOtherCycle / 0.60 : mix(-1.0, 1.0, smoothstep(0.0, 1.0, gaitOtherSwing));
          ${skating ? `
          float gaitLegMask = 1.0 - smoothstep(0.26, 0.52, gaitY);
          float gaitFootMask = 1.0 - smoothstep(0.12, 0.38, gaitY);
          float gaitPush = gaitPositive ? 0.0 : sin(uWalkerPhase) * uWalkerActivity;
          gaitPoint.z += gaitPush * 0.10 * gaitLegMask;
          gaitPoint.y += max(0.0, gaitPush) * 0.025 * gaitFootMask;
          ` : `
          float pelvisY = -0.028 - 0.010 * cos(2.0 * uWalkerPhase - 0.55);
          gaitPoint.y += pelvisY * uWalkerActivity;
          if (gaitY < 0.54) {
            vec2 ankle = gaitPositive ? vec2(uWalkerAnkleY.y, uWalkerAnkleZ.y) : vec2(uWalkerAnkleY.x, uWalkerAnkleZ.x);
            vec2 legPose = walkerLeg(gaitRest.yz, ankle, gaitForward, gaitSwing, pelvisY);
            float legSeam = mix(0.012, 0.055, smoothstep(0.28, 0.51, gaitY));
            if (abs(gaitRest.x) < legSeam) {
              vec2 otherAnkle = gaitPositive ? vec2(uWalkerAnkleY.x, uWalkerAnkleZ.x) : vec2(uWalkerAnkleY.y, uWalkerAnkleZ.y);
              vec2 otherPose = walkerLeg(gaitRest.yz, otherAnkle, gaitOtherForward, gaitOtherSwing, pelvisY);
              legPose = mix(otherPose, legPose, 0.5 + 0.5 * smoothstep(0.0, legSeam, abs(gaitRest.x)));
            }
            gaitPoint.yz = mix(legPose, gaitPoint.yz, smoothstep(0.44, 0.54, gaitY));
          }
          `}
          float gaitOuter = smoothstep(uWalkerWidth * 0.20, uWalkerWidth * 0.36, abs(gaitRest.x));
          float gaitArmMask = gaitOuter * smoothstep(0.40, 0.52, gaitY) * (1.0 - smoothstep(0.79, 0.87, gaitY));
          float gaitArmAngle = ${skating ? '-gaitOtherForward * 0.09' : 'cos(6.283185 * gaitCycle - 0.15) * 2.1 * uWalkerStride'} * uWalkerActivity;
          vec3 gaitShoulder = vec3(gaitSide * uWalkerWidth * 0.27, 0.80, 0.0);
          vec3 gaitArm = gaitRest - gaitShoulder;
          gaitArm.yz = walkerRotate(gaitArm.yz, gaitArmAngle);
          gaitPoint += (gaitShoulder + gaitArm - gaitRest) * gaitArmMask;
          ${landmarks ? `
          if (uWalkerTouch > 0.0 && gaitPositive) {
            vec3 armShoulder = ${glslJoint(landmarks[0])};
            vec3 armElbow = ${glslJoint(landmarks[1])};
            vec3 armWrist = ${glslJoint(landmarks[2])};
            float armUpperT = walkerAlong(gaitRest, armShoulder, armElbow);
            float armLowerT = walkerAlong(gaitRest, armElbow, armWrist);
            float armUpperD = distance(gaitRest, mix(armShoulder, armElbow, clamp(armUpperT, 0.0, 1.0)));
            float armLowerD = distance(gaitRest, mix(armElbow, armWrist, clamp(armLowerT, 0.0, 1.30)));
            float armMask = (1.0 - smoothstep(0.029, 0.052, min(armUpperD, armLowerD)))
              * smoothstep(0.07, 0.12, gaitRest.x) * (1.0 - smoothstep(0.76, armShoulder.y + 0.025, gaitY));
            vec3 armUpper = (uWalkerUpperReach * vec4(gaitRest, 1.0)).xyz;
            vec3 armLower = (uWalkerForearmReach * vec4(gaitRest, 1.0)).xyz;
            vec3 reached = mix(armUpper, armLower, smoothstep(-0.13, 0.15, armLowerT));
            gaitPoint = mix(gaitPoint, reached, armMask * uWalkerTouch);
          }
          ` : ''}
          float gaitHeadMask = smoothstep(0.82, 0.90, gaitY) *
            (1.0 - smoothstep(0.082, 0.13, abs(gaitRest.x - uWalkerHead.x)));
          vec3 gaitHead = gaitPoint - uWalkerHead;
          gaitHead.zx = walkerRotate(gaitHead.zx, uWalkerLook.x);
          gaitHead.xy = walkerRotate(gaitHead.xy, uWalkerLook.y);
          gaitPoint = mix(gaitPoint, gaitHead + uWalkerHead, gaitHeadMask);
          ${skating ? 'gaitPoint.y += (0.5 - 0.5 * cos(uWalkerPhase * 2.0)) * 0.009 * uWalkerActivity * smoothstep(0.12, 0.54, gaitY);' : ''}
          transformed = (uWalkerFromFigure * vec4(uWalkerOrigin + gaitPoint * uWalkerHeight, 1.0)).xyz;`,
        )
      }
      material.customProgramCacheKey = () => `${previousKey()}-procedural-gait-${style}-${landmarks ? modelName : 'standard'}-v4`
      material.needsUpdate = true
    }
  }
  return {
    phase, activity, stride, look, touch,
    setHairTouch(weight, brush) {
      touch.value = arm ? weight : 0
      if (!arm || weight < .001) return
      const [shoulder, restElbow, restWrist] = arm
      target.set(headCenter.x + .073, .943 + brush, headCenter.z + .062)
      solveArmReach(shoulder, target, elbowOut, shoulder.distanceTo(restElbow), restElbow.distanceTo(restWrist), elbow, wrist)
      rotationBetweenSegments(shoulder, restElbow, shoulder, elbow, upperReach.value)
      rotationBetweenSegments(restElbow, restWrist, elbow, wrist, forearmReach.value)
    },
  }
}
