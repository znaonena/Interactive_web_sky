import * as THREE from 'three'
import { HOVER_GLOW_COLOR } from './hover-glow.ts'

/** Light tubes show as softened bands through the printed acrylic diffuser. */
export function createFrostedSignMaterial(graphic: THREE.Texture | undefined, verticalTube: boolean, color: THREE.Color) {
  const material = new THREE.MeshPhysicalMaterial({
    color,
    map: graphic ?? null,
    roughness: .54,
    clearcoat: .2,
    clearcoatRoughness: .45,
    specularIntensity: .4,
    emissive: HOVER_GLOW_COLOR,
    emissiveIntensity: 0,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -4,
  })
  material.onBeforeCompile = shader => {
    shader.uniforms.signTubeAxis = { value: verticalTube ? 1 : 0 }
    shader.vertexShader = `varying vec2 vSignUv;\n${shader.vertexShader}`.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vSignUv = uv;
    `)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float signTubeAxis;
        varying vec2 vSignUv;

        float blueInk( vec3 rgb ) {
          return smoothstep( .12, .50, rgb.b - max( rgb.r, rgb.g ) );
        }
      `)
      .replace('#include <map_fragment>', `#include <map_fragment>
        #ifdef USE_MAP
          if ( signTubeAxis > .5 && vMapUv.y < .30 ) {
            vec2 offset = 3.0 / vec2( textureSize( map, 0 ) );
            float horizontal = max( blueInk( texture2D( map, vMapUv + vec2( offset.x, 0.0 ) ).rgb ),
                                    blueInk( texture2D( map, vMapUv - vec2( offset.x, 0.0 ) ).rgb ) );
            float vertical = max( blueInk( texture2D( map, vMapUv + vec2( 0.0, offset.y ) ).rgb ),
                                  blueInk( texture2D( map, vMapUv - vec2( 0.0, offset.y ) ).rgb ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .001, .001, .56 ) * diffuse, max( horizontal, vertical ) );
          }
        #endif
      `)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float tubeAlong = mix( vSignUv.x, vSignUv.y, signTubeAxis );
        float tubeAcross = mix( vSignUv.y, vSignUv.x, signTubeAxis );
        float tubeDistance = signTubeAxis > .5 ? abs( tubeAcross - .51 ) : min( abs( tubeAcross - .31 ), abs( tubeAcross - .71 ) );
        float centerFalloff = tubeDistance / mix( .040, .068, signTubeAxis );
        float diffuseFalloff = tubeDistance / mix( .125, .20, signTubeAxis );
        float ends = smoothstep( .055, .13, tubeAlong ) * ( 1.0 - smoothstep( .87, .945, tubeAlong ) );
        float core = exp( -centerFalloff * centerFalloff );
        float haze = exp( -diffuseFalloff * diffuseFalloff );
        vec3 inkTransmission = diffuseColor.rgb / max( diffuse, vec3( .001 ) );
        totalEmissiveRadiance *= inkTransmission * ( .10 + ends * ( .45 * haze + 2.45 * core ) );
      `)
  }
  return material
}
