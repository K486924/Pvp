// impostor-three.js, made with the3dai.com/impostor-generator.
// Free for personal and commercial use, no attribution needed.
// Usage:
//   import { loadImpostor } from './impostor-three.js';
//   const tree = await loadImpostor('./');   // folder with impostor.json, albedo.png, normal_depth.png
//   scene.add(tree);                         // one draw call, two triangles
//   tree.position.set(4, 0, -2);             // move, rotate or scale it (uniform scale) like any mesh
// Lighting: pass { light: { dir: [x, y, z], intensity, ambient } } in three.js light units.
// For a forest, clone() the mesh (it shares the material and textures).
import * as THREE from 'three';

export const IMPOSTOR_VERTEX = `
uniform vec3 uCenter;
uniform float uRadius;
uniform vec3 uLightDir;
uniform float uWindTime;
uniform float uWindStrength;
uniform float uWindSpeed;
varying vec3 vOrigin;
varying vec3 vRay;
varying vec3 vView;
varying vec3 vLight;
void main() {
  mat4 toObj = inverse(modelMatrix);
  bool ortho = projectionMatrix[2][3] == 0.0;
  vec3 camPos = (toObj * vec4(cameraPosition, 1.0)).xyz - uCenter;
  vec3 back = normalize((toObj * vec4(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2], 0.0)).xyz);
  vec3 d = ortho ? back : normalize(camPos);
  float D = max(length(camPos), uRadius * 1.01);
  float s = ortho ? uRadius : uRadius * D / sqrt(D * D - uRadius * uRadius);
  vec3 upRef = abs(d.y) > 0.999 ? vec3(0.0, 0.0, d.y > 0.0 ? -1.0 : 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 r = normalize(cross(upRef, d));
  vec3 u = cross(d, r);
  vec3 p = (r * position.x + u * position.y) * s;
  float windHeight = clamp(position.y * 0.5 + 0.5, 0.0, 1.0);
  float windPhase = modelMatrix[3].x * 0.13 + modelMatrix[3].z * 0.17;
  float windWave = sin(uWindTime * uWindSpeed + windPhase);
  p += r * windWave * windHeight * windHeight * uWindStrength;
  vOrigin = p;
  vRay = ortho ? -d : p - camPos;
  vView = d;
  vLight = normalize((toObj * vec4(uLightDir, 0.0)).xyz);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(uCenter + p, 1.0);
}
`;

export const IMPOSTOR_FRAGMENT = `
uniform sampler2D uAlbedo;
uniform sampler2D uNormalDepth;
uniform float uFrames;
uniform float uHemi;
uniform float uRadius;
uniform float uCellUV;
uniform float uPadUV;
uniform float uParallax;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform float uOutput;
varying vec3 vOrigin;
varying vec3 vRay;
varying vec3 vView;
varying vec3 vLight;

vec2 signs(vec2 v) { return vec2(v.x < 0.0 ? -1.0 : 1.0, v.y < 0.0 ? -1.0 : 1.0); }

vec3 frameDir(vec2 g) {
  vec2 o = g / (uFrames - 1.0) * 2.0 - 1.0;
  vec3 v;
  if (uHemi > 0.5) {
    vec2 p = vec2(o.x - o.y, o.x + o.y) * 0.5;
    v = vec3(p.x, 1.0 - abs(p.x) - abs(p.y), p.y);
  } else {
    v = vec3(o.x, 1.0 - abs(o.x) - abs(o.y), o.y);
    if (v.y < 0.0) v.xz = (1.0 - abs(v.zx)) * signs(v.xz);
  }
  return normalize(v);
}

vec2 encodeDir(vec3 d) {
  if (uHemi > 0.5) d.y = max(d.y, 0.0);
  d /= abs(d.x) + abs(d.y) + abs(d.z) + 1e-6;
  if (uHemi > 0.5) return vec2(d.x + d.z, d.z - d.x);
  if (d.y >= 0.0) return d.xz;
  return (1.0 - abs(d.zx)) * signs(d.xz);
}

void sampleFrame(vec2 g, float w, vec3 ro, vec3 rd, inout vec4 acc, inout vec3 nacc) {
  if (w <= 0.0) return;
  vec3 d = frameDir(g);
  vec3 upRef = abs(d.y) > 0.999 ? vec3(0.0, 0.0, d.y > 0.0 ? -1.0 : 1.0) : vec3(0.0, 1.0, 0.0);
  vec3 r = normalize(cross(upRef, d));
  vec3 u = cross(d, r);
  float den = dot(rd, d);
  if (abs(den) < 1e-4) return;
  float t = -dot(ro, d) / den;
  vec2 base = g * uCellUV + uPadUV;
  float span = uCellUV - 2.0 * uPadUV;
  vec3 hit = ro + rd * t;
  vec2 uv = vec2(dot(hit, r), dot(hit, u)) / uRadius * 0.5 + 0.5;
  if (uParallax > 0.5) {
    float h = (texture2D(uNormalDepth, base + clamp(uv, 0.0, 1.0) * span).a * 2.0 - 1.0) * uRadius;
    hit = ro + rd * (t + h / den);
    uv = vec2(dot(hit, r), dot(hit, u)) / uRadius * 0.5 + 0.5;
  }
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return;
  vec2 st = base + uv * span;
  vec4 c = texture2D(uAlbedo, st);
  vec3 n = texture2D(uNormalDepth, st).rgb * 2.0 - 1.0;
  acc += vec4(c.rgb * c.a, c.a) * w;
  nacc += n * (c.a * w);
}

void main() {
  vec3 d = normalize(vView);
  vec2 g = (encodeDir(d) * 0.5 + 0.5) * (uFrames - 1.0);
  vec2 b = clamp(floor(g), vec2(0.0), vec2(uFrames - 2.0));
  vec2 f = g - b;
  vec3 ro = vOrigin;
  vec3 rd = normalize(vRay);
  vec4 acc = vec4(0.0);
  vec3 nacc = vec3(0.0);
  if (f.x + f.y <= 1.0) {
    sampleFrame(b, 1.0 - f.x - f.y, ro, rd, acc, nacc);
    sampleFrame(b + vec2(1.0, 0.0), f.x, ro, rd, acc, nacc);
    sampleFrame(b + vec2(0.0, 1.0), f.y, ro, rd, acc, nacc);
  } else {
    sampleFrame(b + vec2(1.0, 1.0), f.x + f.y - 1.0, ro, rd, acc, nacc);
    sampleFrame(b + vec2(1.0, 0.0), 1.0 - f.y, ro, rd, acc, nacc);
    sampleFrame(b + vec2(0.0, 1.0), 1.0 - f.x, ro, rd, acc, nacc);
  }
  if (acc.a < 0.5) discard;
  vec3 albedo = acc.rgb / acc.a;
  vec3 n = normalize(nacc + vec3(0.0, 1e-5, 0.0));
  if (uOutput > 1.5) {
    gl_FragColor = vec4(n * 0.5 + 0.5, 1.0);
    return;
  }
  vec3 lit = albedo * (uAmbient + uLightColor * max(dot(n, normalize(vLight)), 0.0));
  gl_FragColor = vec4(uOutput > 0.5 ? albedo : lit, 1.0);
  #include <colorspace_fragment>
}
`;

export function createImpostor(meta, albedo, normalDepth, opts = {}) {
  const light = opts.light || {};
  const k = 1 / Math.PI;
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uAlbedo: { value: albedo },
      uNormalDepth: { value: normalDepth },
      uFrames: { value: meta.frames },
      uHemi: { value: meta.mode === 'hemi' ? 1 : 0 },
      uRadius: { value: meta.radius },
      uCenter: { value: new THREE.Vector3().fromArray(meta.center) },
      uWindTime: { value: 0 },
      uWindStrength: { value: 0 },
      uWindSpeed: { value: 1.25 },
      uCellUV: { value: meta.cellSize / meta.atlasSize },
      uPadUV: { value: meta.padding / meta.atlasSize },
      uParallax: { value: opts.parallax === false ? 0 : 1 },
      uLightDir: { value: new THREE.Vector3().fromArray(light.dir || [0.5, 1, 0.8]).normalize() },
      uLightColor: { value: new THREE.Color(1, 1, 1).multiplyScalar((light.intensity ?? 2) * k) },
      uAmbient: { value: new THREE.Color(1, 1, 1).multiplyScalar((light.ambient ?? 0.8) * k) },
      uOutput: { value: 0 },
    },
    vertexShader: IMPOSTOR_VERTEX,
    fragmentShader: IMPOSTOR_FRAGMENT,
    side: THREE.DoubleSide,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3().fromArray(meta.center), meta.radius * 1.01);
  return new THREE.Mesh(geometry, material);
}

export async function loadImpostor(baseUrl = './', opts = {}) {
  const meta = await (await fetch(baseUrl + 'impostor.json')).json();
  const loader = new THREE.TextureLoader();
  const [albedo, normalDepth] = await Promise.all([
    loader.loadAsync(baseUrl + 'albedo.png'),
    loader.loadAsync(baseUrl + 'normal_depth.png'),
  ]);
  albedo.colorSpace = THREE.SRGBColorSpace;
  for (const t of [albedo, normalDepth]) {
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
  }
  return createImpostor(meta, albedo, normalDepth, opts);
}
