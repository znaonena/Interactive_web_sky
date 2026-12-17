import * as THREE from 'three'

// Density is rows per figure height. Dot size is the core radius as a fraction of one cell.
export const PEDESTRIAN_LIGHTS = {
  density: 144,
  dotSize: .17,
  intensity: 1.2,
  filamentOpacity: .30,
  bodyOpacity: .15,
}

// Bake once per source figure, before cloning or playing any animations. getVertexPosition
// also resolves the per-mesh quantization and bone transforms of the skinned GLBs.
export function prepareLightCoordinates(model: THREE.Object3D) {
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const height = bounds.max.y - bounds.min.y
  const origin = bounds.getCenter(new THREE.Vector3())
  origin.y = bounds.min.y
  const point = new THREE.Vector3()
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return
    let geometry = object.geometry as THREE.BufferGeometry
    // A reused primitive can have a different rest transform at each node.
    if (geometry.hasAttribute('lightRest')) object.geometry = geometry = geometry.clone()
    const count = geometry.getAttribute('position').count
    const coords = new THREE.Float32BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) {
      object.getVertexPosition(i, point).applyMatrix4(object.matrixWorld).sub(origin).divideScalar(height)
      coords.setXYZ(i, point.x, point.y, point.z)
    }
    geometry.setAttribute('lightRest', coords)
  })
}

const pattern = /* glsl */`
  varying vec3 vLightRest;
  uniform float lightDensity, lightRadius, lightIntensity, filamentOpacity, bodyOpacity;

  // The first axis runs across the columns, the second along their length.
  vec3 lightGrid(vec2 uv) {
    vec2 cell = abs(fract(uv + .5) - .5);
    float radius = length(cell);
    float aa = clamp(.5 * fwidth(radius), .012, .12);
    float core = 1.0 - smoothstep(max(0.0, lightRadius - aa), lightRadius + aa, radius);
    float halo = exp(-.52 * radius * radius / (lightRadius * lightRadius));
    vec2 threads = 1.0 - smoothstep(vec2(0.0), vec2(.07 + aa), cell);
    float thread = max(threads.x, .72 * threads.y);
    return vec3(core, halo, thread);
  }

  vec3 surfaceLights(vec3 cell, vec3 weight) {
    vec3 side = lightGrid(cell.zy);
    vec3 front = lightGrid(cell.xy);
    vec3 cap = lightGrid(cell.xz);
    return side * weight.x + cap * weight.y + front * weight.z;
  }
`

export function pedestrianLightMaterial(source: THREE.MeshStandardMaterial) {
  const material = new THREE.MeshBasicMaterial({
    // Keep the source cutouts on hair and eyelashes.
    map: source.alphaTest > 0 ? source.map : null,
    alphaMap: source.alphaMap,
    alphaTest: source.alphaTest,
    side: source.side,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  })
  material.forceSinglePass = true
  material.onBeforeCompile = shader => {
    shader.uniforms.lightDensity = { value: PEDESTRIAN_LIGHTS.density }
    shader.uniforms.lightRadius = { value: PEDESTRIAN_LIGHTS.dotSize }
    shader.uniforms.lightIntensity = { value: PEDESTRIAN_LIGHTS.intensity }
    shader.uniforms.filamentOpacity = { value: PEDESTRIAN_LIGHTS.filamentOpacity }
    shader.uniforms.bodyOpacity = { value: PEDESTRIAN_LIGHTS.bodyOpacity }
    shader.vertexShader = 'attribute vec3 lightRest;\nvarying vec3 vLightRest;\n' + shader.vertexShader
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLightRest = lightRest;')
    shader.fragmentShader = pattern + shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 dx = dFdx(vLightRest), dy = dFdy(vLightRest);
      vec3 normal = abs(cross(dx, dy));
      normal /= max(max(normal.x, normal.y), max(normal.z, 1.e-12));
      vec3 weight = pow(normal, vec3(6.0));
      weight /= max(dot(weight, vec3(1.0)), 1.e-6);

      // Thin the grid at street-view distances. Each coarser grid is a subset of
      // the same fixed surface dots, so points fade in place rather than sliding.
      float pixelSpan = length(cross(dx, dy)) / max(max(length(dx), length(dy)), 1.e-8);
      float level = max(0.0, log2(max(1.0, 2.2 * lightDensity * pixelSpan)));
      vec3 cell = vLightRest * vec3(.86, 1.0, .86) * (lightDensity * exp2(-floor(level)));
      vec3 light = mix(surfaceLights(cell, weight), surfaceLights(cell * .5, weight), smoothstep(0.0, 1.0, fract(level)));
      // Composite the luminous lattice over a translucent blue silhouette.
      float latticeAlpha = clamp(lightIntensity * (light.x + .55 * light.y + filamentOpacity * light.z), 0.0, 1.0);
      float alpha = latticeAlpha + bodyOpacity * (1.0 - latticeAlpha);
      vec3 latticeColor = mix(vec3(.015, .20, 1.0), vec3(.62, .92, 1.0), light.x * light.x);
      outgoingLight = mix(vec3(.012, .065, .36), latticeColor, latticeAlpha / alpha);
      diffuseColor.a *= alpha;
      #include <opaque_fragment>
    `)
  }
  material.customProgramCacheKey = () => 'pedestrian-surface-lights'
  return material
}
