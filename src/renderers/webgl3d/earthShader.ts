import { ShaderMaterial, type Texture, Vector3 } from 'three';
import type { Vec3 } from './cameraMath';

export interface SatelliteEarthMaterial {
  material: ShaderMaterial;
  setSunDirection(dir: Vec3): void;
  setTextures(dayTex: Texture, nightTex: Texture): void;
  dispose(): void;
}

const VERTEX_SHADER = `
  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRAGMENT_SHADER = `
  uniform sampler2D uDayMap;
  uniform sampler2D uNightMap;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying vec3 vWorldNormal;
  varying vec3 vWorldPos;

  void main() {
    vec3 n = normalize(vWorldNormal);
    vec3 l = normalize(uSunDir);
    vec3 v = normalize(cameraPosition - vWorldPos);
    float ndotl = dot(n, l);
    float dayFactor = smoothstep(-0.08, 0.14, ndotl);

    vec3 daySample = texture2D(uDayMap, vUv).rgb;
    vec3 nightSample = texture2D(uNightMap, vUv).rgb;

    float sunIncidence = max(ndotl, 0.0);
    float dayShade = sunIncidence > 0.0 ? pow(sunIncidence, 0.78) : 0.0;
    vec3 dayLit = daySample * (0.14 + 1.18 * dayShade);

    vec3 cityMask = max(nightSample - vec3(0.025, 0.035, 0.055), vec3(0.0));
    vec3 cityBoost = vec3(
      cityMask.r > 0.0 ? pow(cityMask.r, 0.85) : 0.0,
      cityMask.g > 0.0 ? pow(cityMask.g, 0.85) : 0.0,
      cityMask.b > 0.0 ? pow(cityMask.b, 0.85) : 0.0
    );
    vec3 nightLit = nightSample * 0.58 + cityBoost * vec3(2.8, 2.15, 1.3);

    float twilightDist = (ndotl - 0.01) / 0.048;
    float twilight = exp(-(twilightDist * twilightDist));
    vec3 twilightGlow = twilight * vec3(0.055, 0.020, 0.004);

    float fresnelBase = clamp(1.0 - max(dot(n, v), 0.0), 0.0, 1.0);
    float fresnel = fresnelBase * fresnelBase * fresnelBase;
    vec3 sunlitLimb =
      fresnel *
      smoothstep(-0.1, 0.35, ndotl) *
      vec3(0.16, 0.32, 0.56);

    vec3 color = mix(nightLit, dayLit, dayFactor) + twilightGlow + sunlitLimb;
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createSatelliteEarthMaterial(): SatelliteEarthMaterial {
  const sunDirUniform = new Vector3(-1, 0, 0);

  const material = new ShaderMaterial({
    uniforms: {
      uDayMap: { value: null as Texture | null },
      uNightMap: { value: null as Texture | null },
      uSunDir: { value: sunDirUniform },
    },
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
  });

  return {
    material,
    setSunDirection(dir: Vec3): void {
      const len = Math.hypot(dir.x, dir.y, dir.z);
      if (len > 1e-6) {
        sunDirUniform.set(dir.x / len, dir.y / len, dir.z / len);
      }
    },
    setTextures(dayTex: Texture, nightTex: Texture): void {
      material.uniforms.uDayMap.value = dayTex;
      material.uniforms.uNightMap.value = nightTex;
      material.needsUpdate = true;
    },
    dispose(): void {
      material.dispose();
    },
  };
}
