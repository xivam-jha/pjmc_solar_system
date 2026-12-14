/** Textured photosphere and a shallow, animated layer of solar plasma. */
import * as THREE from 'three';
import { getSphereGeometry } from './Planet.js';

const VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vUv = uv;
    vNormalV = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;

const FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec3 vNormalV;
  varying vec3 vViewV;
  #include <common>
  #include <logdepthbuf_pars_fragment>
  void main() {
    #include <logdepthbuf_fragment>
    float t = uTime;
    vec2 uv1 = vUv + vec2(t * 0.0025, t * 0.0008);
    vec2 uv2 = vUv * 1.4 - vec2(t * 0.0016, -t * 0.0007);
    vec4 s1 = texture2D(uMap, uv1);
    vec4 s2 = texture2D(uMap, uv2);
    vec3 photoColor = mix(s1.rgb, s2.rgb, 0.35);

    // Keep the surface granulation below the scene bloom threshold.
    float lum = dot(photoColor, vec3(0.299, 0.587, 0.114));
    vec3 fiery = mix(vec3(1.0, 0.38, 0.02), vec3(1.0, 0.95, 0.72), smoothstep(0.18, 0.88, lum));
    vec3 col = mix(photoColor, fiery, 0.35);

    // Limb darkening for spherical depth
    float ndv = clamp(dot(normalize(vNormalV), normalize(vViewV)), 0.0, 1.0);
    col *= mix(0.45, 1.1, pow(ndv, 0.55));
    gl_FragColor = vec4(col * 0.68, 1.0);
  }
`;

const PLASMA_RADIUS = 1.08;

const PROMINENCE_VERTEX = /* glsl */ `
  varying vec3 vSurface;
  varying vec3 vRay;
  #include <common>
  #include <logdepthbuf_pars_vertex>
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    // Uniform solar scale: multiplying the row vector by the model-view
    // rotation puts the ray back in the spinning Sun's local coordinates.
    vRay = mv.xyz * mat3(modelViewMatrix);
    vSurface = position;
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }
`;

const PROMINENCE_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uIntensity;
  varying vec3 vSurface;
  varying vec3 vRay;
  #include <common>
  #include <logdepthbuf_pars_fragment>

  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + 1.0 * C.xxx;
    vec3 x2 = x0 - i2 + 2.0 * C.xxx;
    vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(
               i.z + vec4(0.0, i1.z, i2.z, 1.0))
             + i.y + vec4(0.0, i1.y, i2.y, 1.0))
             + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  void main() {
    #include <logdepthbuf_fragment>
    // Closest point on this viewing ray to the solar centre. Measure
    // height in solar radii, not screen pixels or distance from the camera.
    const float outerRadius = ${PLASMA_RADIUS};
    vec3 ray = normalize(vRay);
    vec3 limb = vSurface - ray * dot(vSurface, ray);
    float radius = length(limb) * outerRadius;
    float height = (radius - 1.0) / (outerRadius - 1.0);
    float pixel = fwidth(height);
    if (height < -0.025 || height >= 1.0) discard;

    vec3 foot = normalize(limb);
    float h = max(height, 0.0);
    float t = uTime * 0.20;

    // Long-lived active regions and quiet gaps. The footpoints follow
    // the body's rotation while higher plasma bends and drifts outward.
    float field = snoise(foot * 5.8 + vec3(0.0, 0.36 * t, 0.0));
    float activity = smoothstep(-0.36, 0.62, field);
    float roll = snoise(foot * 13.0 + vec3(h * 1.8 - t, 0.0, t * 0.3));
    vec3 across = cross(foot, vec3(0.35, 0.86, -0.37));
    vec3 bend = across * (0.065 * roll + 0.035 * field)
              + cross(foot, across) * (0.035 * sin(t + 5.0 * h + field));
    vec3 flow = normalize(foot + h * bend);
    float plume = snoise(flow * 24.0 + vec3(0.0, h * 0.8 - t, t * 0.32));
    float fibre = snoise(flow * 68.0 + vec3(t * 0.5, h * 2.5 - 1.6 * t, 0.0));

    // Small, unresolved filaments fade instead of sparkling at long range.
    float detail = 1.0 - smoothstep(0.18, 0.9, pixel);
    float strands = smoothstep(-0.48, 0.68, plume + 0.34 * detail * fibre);
    float reach = (0.18 + 0.78 * activity) * (0.18 + 0.82 * strands);
    float taper = 1.0 - smoothstep(0.32 * reach, reach + 0.035, h);
    float density = taper * (0.18 + 0.82 * activity) * (0.40 + 0.60 * strands);
    density *= 1.0 - smoothstep(0.82, 0.99, h);
    density *= 1.0 - smoothstep(0.7, 2.4, pixel);
    if (density < 0.015) discard;

    // Warm, denser roots grade into translucent red-orange tips.
    float heat = clamp((1.0 - h) * (0.70 + 0.22 * strands + 0.08 * fibre * detail), 0.0, 1.0);
    vec3 plasma = mix(vec3(0.72, 0.025, 0.004), vec3(1.0, 0.42, 0.046), heat * heat);
    gl_FragColor = vec4(plasma, 0.68 * density * uIntensity);
  }
`;

export class Sun {
  constructor(data, textures) {
    this.data = data;
    this.isMoon = false;
    this.parent = null;
    this.moons = [];
    this._radius = 1;

    this.bodyGroup = new THREE.Group(); // stays at origin
    this.spinGroup = new THREE.Group();
    this.bodyGroup.add(this.spinGroup);

    // The opaque photosphere also occludes the far side of the plasma.
    const time = { value: 0 };
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: time,
        uMap: { value: textures.sun },
      },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.surfaceMesh = new THREE.Mesh(getSphereGeometry(64), this.material);
    this.surfaceMesh.userData.bodyId = data.id;
    this.spinGroup.add(this.surfaceMesh);

    // One back-facing shell. No camera-facing sprites, additive halos
    // or line bursts. Opaque foreground bodies still win the depth test.
    this.prominenceMaterial = new THREE.ShaderMaterial({
      uniforms: { uTime: time, uIntensity: { value: 1 } },
      vertexShader: PROMINENCE_VERTEX,
      fragmentShader: PROMINENCE_FRAGMENT,
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
    });
    this.prominenceMesh = new THREE.Mesh(this.surfaceMesh.geometry, this.prominenceMaterial);
    this.prominenceMesh.scale.setScalar(PLASMA_RADIUS);
    this.spinGroup.add(this.prominenceMesh);
  }

  get radiusWorld() {
    return this._radius;
  }

  getWorldPosition(target) {
    return this.bodyGroup.getWorldPosition(target);
  }

  /** dt is real seconds (flames and surface turbulence keep moving continuously). */
  update(daysSinceJ2000, scale, dt) {
    const r = scale.bodyRadius(this);
    this._radius = r;
    this.spinGroup.scale.setScalar(r);
    this.spinGroup.rotation.y = (2 * Math.PI * daysSinceJ2000 * 24) / this.data.rotationPeriodHours;

    this.material.uniforms.uTime.value += dt;
  }
}
