import * as THREE from 'three'

export type ProceduralGait = { phase: { value: number }; activity: { value: number } }

// Static figures have no skeleton or animation clips. Deform their legs and
// outer arms in figure space so their clothes and body move together while the
// pelvis, chest, and head retain their authored positions.
export function attachProceduralGait(model: THREE.Object3D, style: 'walk' | 'skate' = 'walk'): ProceduralGait {
  model.updateMatrixWorld(true)
  const figureToWorld = model.matrixWorld.clone()
  const worldToFigure = figureToWorld.clone().invert()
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
        shader.uniforms.uWalkerToFigure = { value: toFigure }
        shader.uniforms.uWalkerFromFigure = { value: fromFigure }
        shader.vertexShader = `uniform float uWalkerPhase;\nuniform float uWalkerActivity;\nuniform mat4 uWalkerToFigure;\nuniform mat4 uWalkerFromFigure;\n${shader.vertexShader}`.replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec3 gaitPoint = (uWalkerToFigure * vec4(position, 1.0)).xyz;
          float gaitHeight = ${size.y.toFixed(6)};
          float gaitY = (gaitPoint.y - ${bounds.min.y.toFixed(6)}) / gaitHeight;
          float gaitSide = gaitPoint.x < ${center.x.toFixed(6)} ? -1.0 : 1.0;
          float gaitPhase = uWalkerPhase + (gaitSide < 0.0 ? 3.141593 : 0.0);
          float gaitLegMask = 1.0 - smoothstep(0.38, 0.50, gaitY);
          float gaitLegAngle = sin(gaitPhase) * ${style === 'skate' ? '0.24 * (gaitSide < 0.0 ? 1.0 : 0.0)' : '0.42'} * uWalkerActivity;
          vec3 gaitHip = vec3(${center.x.toFixed(6)} + gaitSide * ${(size.x * .14).toFixed(6)}, ${bounds.min.y.toFixed(6)} + gaitHeight * 0.51, ${center.z.toFixed(6)});
          vec3 gaitLegVector = gaitPoint - gaitHip;
          vec3 gaitLegMoved = gaitHip + vec3(gaitLegVector.x, cos(gaitLegAngle) * gaitLegVector.y - sin(gaitLegAngle) * gaitLegVector.z, sin(gaitLegAngle) * gaitLegVector.y + cos(gaitLegAngle) * gaitLegVector.z);
          gaitPoint = mix(gaitPoint, gaitLegMoved, gaitLegMask);
          float gaitKneeMask = 1.0 - smoothstep(0.20, 0.33, gaitY);
          gaitPoint.y += max(0.0, -sin(gaitPhase)) * gaitHeight * 0.025 * gaitKneeMask * uWalkerActivity;
          float gaitOuter = smoothstep(${(size.x * .22).toFixed(6)}, ${(size.x * .34).toFixed(6)}, abs(gaitPoint.x - ${center.x.toFixed(6)}));
          float gaitArmMask = gaitOuter * smoothstep(0.52, 0.64, gaitY) * (1.0 - smoothstep(0.87, 0.97, gaitY));
          float gaitArmAngle = -sin(gaitPhase) * ${style === 'skate' ? '0.08' : '0.25'} * uWalkerActivity;
          vec3 gaitShoulder = vec3(${center.x.toFixed(6)} + gaitSide * ${(size.x * .25).toFixed(6)}, ${bounds.min.y.toFixed(6)} + gaitHeight * 0.79, ${center.z.toFixed(6)});
          vec3 gaitArmVector = gaitPoint - gaitShoulder;
          vec3 gaitArmMoved = gaitShoulder + vec3(gaitArmVector.x, cos(gaitArmAngle) * gaitArmVector.y - sin(gaitArmAngle) * gaitArmVector.z, sin(gaitArmAngle) * gaitArmVector.y + cos(gaitArmAngle) * gaitArmVector.z);
          gaitPoint = mix(gaitPoint, gaitArmMoved, gaitArmMask);
          transformed = (uWalkerFromFigure * vec4(gaitPoint, 1.0)).xyz;`,
        )
      }
      material.customProgramCacheKey = () => `${previousKey()}-procedural-gait-${style}-v1`
      material.needsUpdate = true
    }
  }
  return { phase, activity }
}
