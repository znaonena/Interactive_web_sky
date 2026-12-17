import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js'
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js'
import { HOVER_GLOW_COLOR, HOVER_GLOW_OPACITY, HOVER_GLOW_REACH } from './hover-glow.ts'

export class SilhouetteHoverGlow {
  private readonly subject: THREE.Group
  private readonly glowScale?: number
  private readonly mask = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private readonly scratch = this.mask.clone()
  private readonly blurred = this.mask.clone()
  private readonly maskScene = new THREE.Scene()
  private readonly maskMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })
  private readonly silhouette = new THREE.Group()
  private readonly center: THREE.Vector3
  private readonly viewCenter = new THREE.Vector3()
  private readonly size = new THREE.Vector2()
  private readonly scale = new THREE.Vector3()
  private readonly view = new THREE.Matrix4()
  private readonly projection = new THREE.Matrix4()
  private readonly horizontal = new THREE.ShaderMaterial({
    ...HorizontalBlurShader, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: this.mask.texture }, h: { value: 0 } },
  })
  private readonly vertical = new THREE.ShaderMaterial({
    ...VerticalBlurShader, depthTest: false, depthWrite: false,
    uniforms: { tDiffuse: { value: this.scratch.texture }, v: { value: 0 } },
  })
  private readonly quad = new FullScreenQuad()
  private readonly blend = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false,
    uniforms: {
      silhouette: { value: this.mask.texture },
      blurredSilhouette: { value: this.blurred.texture },
      glowColor: { value: new THREE.Color(HOVER_GLOW_COLOR) },
      glowStrength: { value: 2 * HOVER_GLOW_OPACITY },
      glowDepth: { value: 0 },
    },
    vertexShader: `
      uniform float glowDepth;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, glowDepth, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D silhouette;
      uniform sampler2D blurredSilhouette;
      uniform vec3 glowColor;
      uniform float glowStrength;
      varying vec2 vUv;
      void main() {
        float halo = texture2D(blurredSilhouette, vUv).r;
        float outside = 1.0 - texture2D(silhouette, vUv).r;
        gl_FragColor = vec4(glowColor, glowStrength * halo * outside);
        #include <colorspace_fragment>
      }`,
  })
  readonly mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blend)

  constructor(subject: THREE.Group, parts: readonly THREE.Mesh[], name: string, glowScale?: number) {
    this.subject = subject
    this.glowScale = glowScale
    this.maskScene.background = new THREE.Color(0)
    this.silhouette.matrixAutoUpdate = false
    this.subject.updateWorldMatrix(true, true)
    const toSubjectSpace = this.subject.matrixWorld.clone().invert()
    for (const part of parts) {
      const copy = new THREE.Mesh(part.geometry, this.maskMaterial)
      copy.matrixAutoUpdate = false
      copy.matrix.multiplyMatrices(toSubjectSpace, part.matrixWorld)
      this.silhouette.add(copy)
    }
    this.maskScene.add(this.silhouette)
    this.center = new THREE.Box3().setFromObject(this.silhouette).getCenter(new THREE.Vector3())
    this.mesh.name = name
    this.mesh.visible = false
    this.mesh.frustumCulled = false
    this.subject.add(this.mesh)
  }

  update(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera) {
    if (!this.mesh.visible) return
    renderer.getDrawingBufferSize(this.size).multiplyScalar(.5).floor()
    const width = Math.max(1, this.size.x), height = Math.max(1, this.size.y)
    this.subject.updateWorldMatrix(true, false)
    // Reuse the blurred silhouette while the subject and camera stay in place.
    if (this.mask.width === width && this.mask.height === height &&
        this.view.equals(camera.matrixWorldInverse) && this.projection.equals(camera.projectionMatrix) &&
        this.silhouette.matrix.equals(this.subject.matrixWorld)) return

    this.view.copy(camera.matrixWorldInverse)
    this.projection.copy(camera.projectionMatrix)
    this.silhouette.matrix.copy(this.subject.matrixWorld)
    this.silhouette.matrixWorldNeedsUpdate = true
    this.viewCenter.copy(this.center).applyMatrix4(this.silhouette.matrix).applyMatrix4(this.view)
    const scale = this.glowScale ?? this.scale.setFromMatrixScale(this.silhouette.matrix).x
    const depth = -this.viewCenter.z
    const reach = HOVER_GLOW_REACH * scale / depth
    // Each blur kernel extends four samples in both directions, in texture coordinates.
    this.horizontal.uniforms.h.value = reach * this.projection.elements[0] / 8
    this.vertical.uniforms.v.value = reach * this.projection.elements[5] / 8
    this.blend.uniforms.glowDepth.value = this.viewCenter.applyMatrix4(this.projection).z
    for (const target of [this.mask, this.scratch, this.blurred]) target.setSize(width, height)

    const previousTarget = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(this.mask)
      renderer.render(this.maskScene, camera)
      this.quad.material = this.horizontal
      renderer.setRenderTarget(this.scratch)
      this.quad.render(renderer)
      this.quad.material = this.vertical
      renderer.setRenderTarget(this.blurred)
      this.quad.render(renderer)
    } finally {
      renderer.setRenderTarget(previousTarget)
    }
  }

  dispose() {
    for (const target of [this.mask, this.scratch, this.blurred]) target.dispose()
    this.maskMaterial.dispose()
    this.horizontal.dispose()
    this.vertical.dispose()
    this.quad.dispose()
  }
}
