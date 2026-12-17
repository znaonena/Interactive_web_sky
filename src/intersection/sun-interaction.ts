import * as THREE from 'three'

type Palette = {
  background: THREE.Color
  sky: THREE.Color
  ground: THREE.Color
  sun: THREE.Color
  rim: THREE.Color
  exposure: number
  skyIntensity: number
  sunIntensity: number
  rimIntensity: number
  environmentIntensity: number
  shadowOpacity: number
  penumbra: number
}

const palette = (background: string, sky: string, ground: string, sun: string, rim: string,
  exposure: number, skyIntensity: number, sunIntensity: number, rimIntensity: number,
  environmentIntensity: number, shadowOpacity: number, penumbra: number): Palette => ({
  background: new THREE.Color(background), sky: new THREE.Color(sky), ground: new THREE.Color(ground),
  sun: new THREE.Color(sun), rim: new THREE.Color(rim), exposure, skyIntensity, sunIntensity,
  rimIntensity, environmentIntensity, shadowOpacity, penumbra,
})

const NOON = palette('#aba99c', '#f2f0e6', '#948e7b', '#fff3dc', '#e2e3db', 1.29, 1.38, 2.4, .26, .92, .46, 1.55)
const MORNING = palette('#a8a99e', '#efefe5', '#928c7d', '#fbe7ca', '#d5dedb', 1.24, 1.26, 2.24, .28, .90, .51, 1.85)
const AFTERNOON = palette('#b0a99b', '#f1ecdf', '#8f8878', '#fce4c3', '#dfded3', 1.23, 1.24, 2.22, .27, .88, .53, 1.95)
const SUNRISE = palette('#b49c99', '#eeded4', '#817775', '#f7c39e', '#bec9ca', 1.10, .9, 1.94, .24, .75, .59, 2.7)
const SUNSET = palette('#ad8d7c', '#ecd0b8', '#796c61', '#efaa80', '#b8c0c0', 1.06, .84, 1.88, .23, .70, .61, 3)
const NIGHT = palette('#192a42', '#6882ae', '#242b3a', '#7f9bc7', '#7f9bc7', .66, .25, .04, .3, .28, 0, 3.5)

const clamp01 = (value: number) => Math.max(0, Math.min(1, value))
const smoothstep = (a: number, b: number, value: number) => {
  const t = clamp01((value - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

function blend(a: Palette, b: Palette, t: number): Palette {
  return {
    background: a.background.clone().lerp(b.background, t),
    sky: a.sky.clone().lerp(b.sky, t),
    ground: a.ground.clone().lerp(b.ground, t),
    sun: a.sun.clone().lerp(b.sun, t),
    rim: a.rim.clone().lerp(b.rim, t),
    exposure: lerp(a.exposure, b.exposure, t),
    skyIntensity: lerp(a.skyIntensity, b.skyIntensity, t),
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity, t),
    rimIntensity: lerp(a.rimIntensity, b.rimIntensity, t),
    environmentIntensity: lerp(a.environmentIntensity, b.environmentIntensity, t),
    shadowOpacity: lerp(a.shadowOpacity, b.shadowOpacity, t),
    penumbra: lerp(a.penumbra, b.penumbra, t),
  }
}

/** Pointer coordinates are -1..1 from the screen center. The corners become night. */
export function sampleDaylight(pointerX: number, pointerY: number) {
  const radius = clamp01(Math.hypot(pointerX, pointerY) / 1.2)
  const afternoon = smoothstep(-.55, .55, pointerX)
  const daytime = blend(MORNING, AFTERNOON, afternoon)
  const horizon = blend(SUNRISE, SUNSET, afternoon)
  const palette = blend(
    blend(blend(NOON, daytime, smoothstep(.08, .42, radius)), horizon, smoothstep(.4, .72, radius)),
    NIGHT, smoothstep(.72, .98, radius),
  )
  return { ...palette, radius }
}

/** Project a logo vertex from the sun through the ground plane. Ground contact stays fixed. */
export function projectSunRay(point: THREE.Vector3, sun: THREE.Vector3, groundY: number) {
  const t = (sun.y - groundY) / (sun.y - point.y)
  return new THREE.Vector3(sun.x + (point.x - sun.x) * t, groundY, sun.z + (point.z - sun.z) * t)
}

/** Place the light on the line through the logo's top and the cursor's point on the projection plane. */
export function placeSunForShadowTip(tip: THREE.Vector3, cursorGround: THREE.Vector3, target = new THREE.Vector3()) {
  const reach = 8
  return target.set(
    tip.x + (tip.x - cursorGround.x) * reach,
    tip.y + (tip.y - cursorGround.y) * reach,
    tip.z + (tip.z - cursorGround.z) * reach,
  )
}

const SHADOW_LIGHT_COUNT = 9
const shadowCoordinates = /* glsl */ `
  #include <project_vertex>
  vec4 receiver = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    receiver = instanceMatrix * receiver;
  #endif
  vLogoShadowWorldPosition = (modelMatrix * receiver).xyz;
`

const shadowSampling = /* glsl */ `
  uniform sampler2D logoShadowMask;
  uniform mat4 logoShadowFromWorld;
  uniform vec3 logoShadowCursor;
  uniform vec3 logoShadowLights[${SHADOW_LIGHT_COUNT}];
  uniform vec2 logoShadowOpacity;
  varying vec3 vLogoShadowWorldPosition;

  vec3 logoShadowReceiver() {
    vec3 viewRay = vLogoShadowWorldPosition - cameraPosition;
    float groundScale = (cameraPosition.y - logoShadowCursor.y) / max(-viewRay.y, 0.001);
    vec3 ground = cameraPosition + viewRay * groundScale;
    // Retain some relief away from the tip. At the cursor, every receiver maps to the same ground point.
    float bend = 0.14 * smoothstep(0.0, 12.0, distance(ground.xz, logoShadowCursor.xz));
    return (logoShadowFromWorld * vec4(mix(ground, vLogoShadowWorldPosition, bend), 1.0)).xyz;
  }

  float logoShadowAt(vec3 receiver, vec3 light) {
    // The surface must be on the far side of the logo plane from the light.
    if (light.z * receiver.z >= 0.0) return 0.0;
    float t = light.z / (light.z - receiver.z);
    vec2 uv = mix(light.xy, receiver.xy, t);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return 0.0;
    return texture2D(logoShadowMask, uv).a;
  }
`

const applyShadow = /* glsl */ `
  #include <colorspace_fragment>
  if (logoShadowOpacity.x > 0.0) {
    vec3 receiver = logoShadowReceiver();
    float coverage = logoShadowAt(receiver, logoShadowLights[0]);
    float transmission = 1.0 - coverage * logoShadowOpacity.x;
    for (int i = 1; i < ${SHADOW_LIGHT_COUNT}; i++) {
      transmission *= 1.0 - logoShadowAt(receiver, logoShadowLights[i]) * logoShadowOpacity.y;
    }
    gl_FragColor.rgb *= transmission;
  }
`

/** Project the logo's contour onto the scene surfaces along rays from the sun. */
export class ProjectedLogoShadow {
  readonly apex = new THREE.Vector3()
  private readonly localApex = new THREE.Vector3()
  private readonly maskFromLocal = new THREE.Matrix4()
  private readonly mask: THREE.CanvasTexture
  private readonly fromWorld = new THREE.Matrix4()
  private readonly cursor = new THREE.Vector3()
  private readonly lights = Array.from({ length: SHADOW_LIGHT_COUNT }, () => new THREE.Vector3())
  private readonly opacity = new THREE.Vector2()

  constructor(shape: THREE.Shape, logo: THREE.Object3D) {
    const { shape: outline, holes } = shape.extractPoints(24)
    const bounds = new THREE.Box2().setFromPoints(outline).expandByScalar(.01)
    const size = bounds.getSize(new THREE.Vector2())
    const canvas = document.createElement('canvas')
    const scale = 1024 / Math.max(size.x, size.y)
    canvas.width = Math.ceil(size.x * scale)
    canvas.height = Math.ceil(size.y * scale)
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(canvas.width / size.x, 0, 0, -canvas.height / size.y,
      -bounds.min.x * canvas.width / size.x, bounds.max.y * canvas.height / size.y)
    ctx.beginPath()
    for (const [first, ...rest] of [outline, ...holes]) {
      ctx.moveTo(first.x, first.y)
      for (const point of rest) ctx.lineTo(point.x, point.y)
      ctx.closePath()
    }
    ctx.fill('evenodd')
    this.mask = new THREE.CanvasTexture(canvas)
    this.mask.minFilter = THREE.LinearFilter
    this.mask.generateMipmaps = false

    logo.updateWorldMatrix(true, false)
    const point = new THREE.Vector3()
    let highest = -Infinity
    for (const vertex of outline) {
      point.set(vertex.x, vertex.y, 0).applyMatrix4(logo.matrixWorld)
      if (point.y > highest) {
        highest = point.y
        this.localApex.set(vertex.x, vertex.y, 0)
      }
    }
    this.maskFromLocal.makeScale(1 / size.x, 1 / size.y, 1)
    this.maskFromLocal.setPosition(-bounds.min.x / size.x, -bounds.min.y / size.y, 0)
    this.syncPose(logo)
  }

  syncPose(logo: THREE.Object3D) {
    logo.updateWorldMatrix(true, false)
    this.apex.copy(this.localApex).applyMatrix4(logo.matrixWorld)
    this.fromWorld.copy(logo.matrixWorld).invert().premultiply(this.maskFromLocal)
  }

  receiveOn(root: THREE.Object3D) {
    const materials = new Set<THREE.Material>()
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof THREE.MeshBasicMaterial || material instanceof THREE.MeshStandardMaterial) materials.add(material)
      }
    })
    for (const material of materials) {
      const compile = material.onBeforeCompile
      const cacheKey = material.customProgramCacheKey()
      material.customProgramCacheKey = () => `${cacheKey}|logo-shadow`
      material.onBeforeCompile = (shader, renderer) => {
        compile.call(material, shader, renderer)
        shader.uniforms.logoShadowMask = { value: this.mask }
        shader.uniforms.logoShadowFromWorld = { value: this.fromWorld }
        shader.uniforms.logoShadowCursor = { value: this.cursor }
        shader.uniforms.logoShadowLights = { value: this.lights }
        shader.uniforms.logoShadowOpacity = { value: this.opacity }
        shader.vertexShader = `varying vec3 vLogoShadowWorldPosition;\n${shader.vertexShader}`
          .replace('#include <project_vertex>', shadowCoordinates)
        shader.fragmentShader = `${shadowSampling}\n${shader.fragmentShader}`
          .replace('#include <colorspace_fragment>', applyShadow)
      }
      material.needsUpdate = true
    }
  }

  hide() {
    this.opacity.set(0, 0)
  }

  update(sun: THREE.Vector3, cursorGround: THREE.Vector3, opacity: number, penumbra: number) {
    this.cursor.copy(cursorGround)
    this.opacity.set(1 - Math.pow(1 - opacity, .76), 1 - Math.pow(1 - opacity, .03))
    this.lights[0].copy(sun).applyMatrix4(this.fromWorld)
    for (let i = 1; i < this.lights.length; i++) {
      const angle = (i - 1) * Math.PI / 4
      const light = this.lights[i].copy(sun)
      light.x += Math.cos(angle) * penumbra
      light.z += Math.sin(angle) * penumbra
      light.applyMatrix4(this.fromWorld)
    }
  }

  dispose() {
    this.mask.dispose()
  }
}
