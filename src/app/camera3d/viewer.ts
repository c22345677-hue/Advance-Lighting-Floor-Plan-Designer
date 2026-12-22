// The camera's view in 3D (Babylon.js). Loaded on its own, only when a camera view is open, so
// the plan itself never carries the 3D engine.
//
// What it draws, from model/scene3d.ts: the floor, walls, set pieces, props and people as solid
// shapes; every light as a real spot or point light with its colour, cone and strength
// (candela), the strongest ones casting shadows (soft from big sources); the fixtures and stands
// themselves, their faces glowing. The picture is exposed for the light on the subject's face,
// like a DP metering the key.
//
// Haze: a ray-marched pass at reduced resolution. Along each pixel's view ray it adds the light
// each beam scatters towards the camera through the haze (cone, inverse-square falloff, a
// forward-scattering phase so beams glow when you look into them), and each beam is cut where
// its own light is blocked (a depth map from the light), so a person in the beam throws a
// shadow through the haze. Distant things fade into it.
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import type { Light } from '@babylonjs/core/Lights/light';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Materials/multiMaterial';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { CreateCapsule } from '@babylonjs/core/Meshes/Builders/capsuleBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { PassPostProcess } from '@babylonjs/core/PostProcesses/passPostProcess';
import type { Light3D, Scene3D } from '../../model/scene3d';
import type { Vec2 } from '../../model/types';

export interface Quality {
  /** Render scale (1 = full resolution). */
  scale: number;
  shadowMap: number;
  /** How many lights cast shadows. */
  shadowLights: number;
  /** Soft (contact-hardening) shadows from big sources. */
  softShadows: boolean;
  /** Most lights shaded at once. */
  maxLights: number;
  /** Haze: resolution share, steps per ray, beams traced, depth map size. */
  hazeRatio: number;
  hazeSteps: number;
  hazeLights: number;
  depthMap: number;
}

export const QUALITY: Record<'high' | 'low', Quality> = {
  high: { scale: 1, shadowMap: 1024, shadowLights: 4, softShadows: true, maxLights: 8, hazeRatio: 0.5, hazeSteps: 40, hazeLights: 4, depthMap: 256 },
  low: { scale: 0.75, shadowMap: 512, shadowLights: 2, softShadows: false, maxLights: 4, hazeRatio: 0.34, hazeSteps: 20, hazeLights: 3, depthMap: 128 },
};

/** Exposure: a mid-grey surface lit by the key renders mid-grey. */
const EXPOSURE_K = 8.8;
/** How bright the haze's scattered light shows, against the exposure. */
const HAZE_GAIN = 0.06;
/** Haze slider (0–1) to scattering per metre. */
const HAZE_PER_M = 0.16;
const MAX_HAZE_LIGHTS = 4;
const FAR = 60;

const W = (p: Vec2, hCm = 0) => new Vector3(p.x / 100, hCm / 100, -p.y / 100);
const rad = (d: number) => (d * Math.PI) / 180;
const col = (hex: string) => Color3.FromHexString(hex.length === 7 ? hex : '#808080');

// ---- Shaders ------------------------------------------------------------------------------

const PACK = `
vec4 packDepth(float v) { vec4 e = fract(vec4(1.0, 255.0, 65025.0, 16581375.0) * v); e -= e.yzww * vec4(1.0 / 255.0, 1.0 / 255.0, 1.0 / 255.0, 0.0); return e; }
float unpackDepth(vec4 c) { return dot(c, vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 1.0 / 16581375.0)); }`;

Effect.ShadersStore.lfpdDepthVertexShader = `precision highp float;
attribute vec3 position;
uniform mat4 world;
uniform mat4 vp;
varying vec3 vW;
void main(void) { vec4 w = world * vec4(position, 1.0); vW = w.xyz; gl_Position = vp * w; }`;
Effect.ShadersStore.lfpdDepthFragmentShader = `precision highp float;
uniform vec3 eye;
uniform float far;
varying vec3 vW;
${PACK}
void main(void) { gl_FragColor = packDepth(clamp(distance(vW, eye) / far, 0.0, 0.9999)); }`;

const hazeShader = () => {
  const per = Array.from({ length: MAX_HAZE_LIGHTS }, (_, k) => `
    if (${k} < count) {
      vec3 L = p - lp[${k}];
      float d = length(L);
      vec3 l = L / max(d, 1e-3);
      float cone = lcone[${k}].x < -1.5 ? 1.0 : smoothstep(lcone[${k}].x, lcone[${k}].y, dot(l, ldir[${k}]));
      if (cone > 0.0) {
        float vis = 1.0;
        if (lshadow[${k}] > 0.5) {
          vec4 q = lvp[${k}] * vec4(p, 1.0);
          if (q.w > 0.0) {
            vec2 uv = q.xy / q.w * 0.5 + 0.5;
            if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
              float sd = unpackDepth(texture2D(ld${k}, uv)) * lfar[${k}];
              vis = d < sd + 0.06 ? 1.0 : 0.0;
            }
          }
        }
        float ct = dot(l, -rd);
        float hg = (1.0 - G * G) / (12.566 * pow(1.0 + G * G - 2.0 * G * ct, 1.5));
        acc += lcol[${k}] * (cone * vis * hg / max(d * d, 0.05)) * T;
      }
    }`).join('');
  return `precision highp float;
varying vec2 vUV;
uniform sampler2D camDepth;
${Array.from({ length: MAX_HAZE_LIGHTS }, (_, k) => `uniform sampler2D ld${k};`).join('\n')}
uniform mat4 invViewProj;
uniform vec3 camPos;
uniform float camFar;
uniform vec3 lp[${MAX_HAZE_LIGHTS}];
uniform vec3 ldir[${MAX_HAZE_LIGHTS}];
uniform vec3 lcol[${MAX_HAZE_LIGHTS}];
uniform vec2 lcone[${MAX_HAZE_LIGHTS}];
uniform float lfar[${MAX_HAZE_LIGHTS}];
uniform float lshadow[${MAX_HAZE_LIGHTS}];
uniform mat4 lvp[${MAX_HAZE_LIGHTS}];
uniform int count;
uniform float density;
uniform float steps;
uniform float exposure;
const float G = 0.35;
${PACK}
void main(void) {
  vec4 f = invViewProj * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(f.xyz / f.w - camPos);
  float dist = min(unpackDepth(texture2D(camDepth, vUV)) * camFar, 40.0);
  float dt = dist / steps;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  for (int s = 0; s < 64; s++) {
    if (float(s) >= steps) break;
    float t = (float(s) + jitter) * dt;
    vec3 p = camPos + rd * t;
    float T = exp(-density * t);
    ${per}
  }
  // Exposed, tone-mapped and gamma-encoded here: the pass is stored in 8 bits, and encoded
  // like this its dark gradients don't band.
  gl_FragColor = vec4(pow(1.0 - exp(-acc * dt * density * exposure), vec3(1.0 / 2.2)), 1.0);
}`;
};

Effect.ShadersStore.lfpdCompositeFragmentShader = `precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform sampler2D sceneSampler;
uniform sampler2D camDepth;
uniform float camFar;
uniform float density;
uniform float exposure;
uniform vec3 hazeColor;
uniform vec2 texel;
${PACK}
void main(void) {
  vec3 scene = texture2D(sceneSampler, vUV).rgb;
  // A soft 9-tap blur over the low-resolution haze hides the stepping of its rays.
  vec3 v = vec3(0.0);
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      v += texture2D(textureSampler, vUV + vec2(float(i), float(j)) * texel * 1.5).rgb * (i == 0 && j == 0 ? 0.2 : 0.1);
  float dist = min(unpackDepth(texture2D(camDepth, vUV)) * camFar, 40.0);
  float T = exp(-density * 0.6 * dist);
  // A touch of noise breaks up any remaining steps.
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 haze = clamp(v + n / 255.0, 0.0, 1.0);
  vec3 c = scene * T + hazeColor * (1.0 - T);
  gl_FragColor = vec4(1.0 - (1.0 - c) * (1.0 - haze), 1.0);
}`;

// ---- The viewer -------------------------------------------------------------------------

interface LightEntry {
  light: SpotLight | PointLight;
  shadow?: ShadowGenerator;
  key: string;
}

export class CameraViewer {
  private engine: Engine;
  private scene: Scene;
  private camera: FreeCamera;
  private root: TransformNode | null = null;
  private lights = new Map<string, LightEntry>();
  private ambient: HemisphericLight;
  private mats = new Map<string, PBRMaterial>();
  private solids: Mesh[] = [];
  private desc: Scene3D | null = null;
  private haze = 0.35;
  private dirty = true;
  private camDepth: RenderTargetTexture;
  private camDepthMat: ShaderMaterial;
  private beams: { rtt: RenderTargetTexture; mat: ShaderMaterial; vp: Matrix; light: Light3D; pos: Vector3; dir: Vector3; far: number }[] = [];
  private hazePass: PostProcess;
  private composite: PostProcess;
  private exposure = 1;

  private hazeColor = new Color3(0, 0, 0);

  constructor(
    private canvas: HTMLCanvasElement,
    private q: Quality,
  ) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: true, stencil: false, powerPreference: 'high-performance' }, false);
    this.engine.setHardwareScalingLevel(1 / (Math.min(2, window.devicePixelRatio || 1) * q.scale));
    const scene = (this.scene = new Scene(this.engine));
    scene.clearColor = new Color4(0.035, 0.037, 0.042, 1);
    scene.skipPointerMovePicking = true;
    scene.imageProcessingConfiguration.toneMappingEnabled = true;
    scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    scene.imageProcessingConfiguration.contrast = 1.1;
    this.camera = new FreeCamera('view', Vector3.Zero(), scene);
    this.camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
    this.camera.minZ = 0.05;
    this.camera.maxZ = FAR;
    this.ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
    this.ambient.groundColor = new Color3(0.4, 0.4, 0.4);

    const ground = CreateGround('floor', { width: 120, height: 120 }, scene);
    ground.material = this.mat('#6e6a64', 0.92);
    ground.receiveShadows = true;
    ground.isPickable = false;
    this.solids.push(ground);

    // Depth of the scene from the camera (for the haze), at the haze's resolution.
    this.camDepthMat = this.depthMaterial('camDepth');
    this.camDepth = this.depthTarget('camDepthRT', this.hazeSize());
    const pass = new PassPostProcess('scene', 1, this.camera);
    Effect.ShadersStore.lfpdHazeFragmentShader = hazeShader();
    this.hazePass = new PostProcess('haze', 'lfpdHaze', ['invViewProj', 'camPos', 'camFar', 'lp', 'ldir', 'lcol', 'lcone', 'lfar', 'lshadow', 'lvp', 'count', 'density', 'steps', 'exposure'], ['camDepth', ...Array.from({ length: MAX_HAZE_LIGHTS }, (_, k) => `ld${k}`)], q.hazeRatio, this.camera);
    this.hazePass.onApply = (e) => this.applyHaze(e);
    this.composite = new PostProcess('composite', 'lfpdComposite', ['camFar', 'density', 'exposure', 'hazeColor', 'texel'], ['sceneSampler', 'camDepth'], 1, this.camera);
    this.composite.onApply = (e) => {
      e.setTextureFromPostProcess('sceneSampler', pass);
      e.setTexture('camDepth', this.camDepth);
      e.setFloat('camFar', FAR);
      e.setFloat('density', this.haze * HAZE_PER_M);
      e.setFloat('exposure', this.exposure);
      e.setColor3('hazeColor', this.hazeColor);
      e.setFloat2('texel', 1 / Math.max(1, this.hazePass.width), 1 / Math.max(1, this.hazePass.height));
    };

    this.engine.runRenderLoop(() => {
      if (!this.dirty && this.scene.isReady()) return;
      this.scene.render();
      this.dirty = !this.scene.isReady();
    });
  }

  private hazeSize() {
    return { width: Math.max(16, Math.round(this.engine.getRenderWidth() * this.q.hazeRatio)), height: Math.max(9, Math.round(this.engine.getRenderHeight() * this.q.hazeRatio)) };
  }

  private mat(hex: string, rough = 0.85, metal = 0): PBRMaterial {
    const key = `${hex}|${rough}|${metal}`;
    let m = this.mats.get(key);
    if (!m) {
      m = new PBRMaterial(key, this.scene);
      m.albedoColor = col(hex).toLinearSpace();
      m.roughness = rough;
      m.metallic = metal;
      m.environmentIntensity = 0;
      m.maxSimultaneousLights = this.q.maxLights;
      this.mats.set(key, m);
    }
    return m;
  }

  /**
   * A person about 1.75 m tall, built from shaped parts: shoes, legs and hips in trousers, a
   * torso and sleeves in their colour, hands, neck and head in a skin tone, hair, and a nose so
   * it's clear which way they face. Merged into one mesh (one draw) per person.
   */
  private person(id: string, clothing: string, seatM?: number): Mesh {
    const scene = this.scene;
    const h = [...id].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7);
    const skin = SKIN[h % SKIN.length]!;
    const hairCol = HAIR[(h >>> 3) % HAIR.length]!;
    const trousers = Color3.Lerp(col(clothing), col('#1d2230'), 0.6).toHexString();
    const parts: Mesh[] = [];
    const part = (m: Mesh, hex: string, rough = 0.85) => {
      m.material = this.mat(hex, rough);
      parts.push(m);
      return m;
    };
    // Seated, everything above the hips comes down to sit on the seat, the thighs run forward
    // and the shins down to the floor, the hands rest on the thighs.
    const hipY = seatM !== undefined ? seatM + 0.07 : 0.94;
    const up = hipY - 0.94;
    for (const s of [-1, 1]) {
      if (seatM === undefined) {
        const shoe = part(CreateBox(`${id}-shoe`, { width: 0.1, height: 0.07, depth: 0.27 }, scene), '#26272a', 0.6);
        shoe.position = new Vector3(s * 0.1, 0.035, 0.04);
        const leg = part(CreateCapsule(`${id}-leg`, { height: 0.9, radiusTop: 0.078, radiusBottom: 0.052, tessellation: 10, subdivisions: 1 }, scene), trousers);
        leg.position = new Vector3(s * 0.098, 0.5, 0);
      } else {
        const thigh = part(CreateCapsule(`${id}-thigh`, { height: 0.5, radiusTop: 0.08, radiusBottom: 0.062, tessellation: 10, subdivisions: 1 }, scene), trousers);
        thigh.rotation.x = Math.PI / 2;
        thigh.position = new Vector3(s * 0.1, hipY - 0.01, 0.2);
        const shin = part(CreateCapsule(`${id}-shin`, { height: hipY + 0.02, radiusTop: 0.06, radiusBottom: 0.05, tessellation: 10, subdivisions: 1 }, scene), trousers);
        shin.position = new Vector3(s * 0.1, (hipY + 0.02) / 2, 0.43);
        const shoe = part(CreateBox(`${id}-shoe`, { width: 0.1, height: 0.07, depth: 0.27 }, scene), '#26272a', 0.6);
        shoe.position = new Vector3(s * 0.1, 0.035, 0.49);
      }
      const arm = part(CreateCapsule(`${id}-arm`, { height: 0.64, radiusTop: 0.052, radiusBottom: 0.04, tessellation: 10, subdivisions: 1 }, scene), clothing);
      arm.position = new Vector3(s * 0.205, 1.17 + up, seatM !== undefined ? 0.1 : 0);
      arm.rotation.z = s * 0.06;
      if (seatM !== undefined) arm.rotation.x = -0.55;
      const hand = part(CreateSphere(`${id}-hand`, { diameter: 0.09, segments: 8 }, scene), skin, 0.6);
      hand.position = seatM !== undefined ? new Vector3(s * 0.17, hipY + 0.08, 0.3) : new Vector3(s * 0.228, 0.83, 0.01);
      hand.scaling = new Vector3(0.7, 1.2, 1);
    }
    // Shoulders and pelvis: rounded bars across, joining arms and legs to the body.
    const shoulders = part(CreateCapsule(`${id}-shoulders`, { height: 0.46, radius: 0.068, tessellation: 12, subdivisions: 1 }, scene), clothing);
    shoulders.rotation.z = Math.PI / 2;
    shoulders.scaling = new Vector3(1, 1, 0.8);
    shoulders.position = new Vector3(0, 1.455 + up, 0);
    const hips = part(CreateCapsule(`${id}-hips`, { height: 0.3, radius: 0.092, tessellation: 12, subdivisions: 1 }, scene), trousers);
    hips.rotation.z = Math.PI / 2;
    hips.scaling = new Vector3(1, 1, 0.9);
    hips.position = new Vector3(0, 0.94 + up, 0);
    const torso = part(CreateCapsule(`${id}-torso`, { height: 0.62, radiusTop: 0.175, radiusBottom: 0.145, tessellation: 14, subdivisions: 2 }, scene), clothing);
    torso.scaling = new Vector3(1.05, 1, 0.62);
    torso.position = new Vector3(0, 1.23 + up, 0);
    const neck = part(CreateCylinder(`${id}-neck`, { height: 0.1, diameter: 0.1, tessellation: 10 }, scene), skin, 0.6);
    neck.position = new Vector3(0, 1.56 + up, 0);
    const head = part(CreateSphere(`${id}-head`, { diameter: 0.21, segments: 20 }, scene), skin, 0.6);
    head.scaling = new Vector3(0.82, 1.08, 0.95);
    head.position = new Vector3(0, 1.67 + up, 0.005);
    // Hair over the top and back of the head; set back so its line across the forehead is clean.
    const hair = part(CreateSphere(`${id}-hair`, { diameter: 0.22, segments: 20 }, scene), hairCol, 0.95);
    hair.scaling = new Vector3(0.9, 0.9, 0.96);
    hair.position = new Vector3(0, 1.715 + up, -0.034);
    const nose = part(CreateSphere(`${id}-nose`, { diameter: 0.03, segments: 6 }, scene), skin, 0.6);
    nose.scaling = new Vector3(0.75, 1.1, 1);
    nose.position = new Vector3(0, 1.655 + up, 0.094);
    const merged = Mesh.MergeMeshes(parts, true, true, undefined, false, true);
    return merged ?? parts[0]!;
  }

  /** An arm over a light: the stand off to one side with its legs, the arm (with a counterweight
   *  on the far end of long ones) and the short drop the light hangs from. `half`: the fixture's
   *  half height, metres. */
  private arm(id: string, rig: NonNullable<NonNullable<Light3D['body']>['rig']>, at: Vector3, half: number, add: (m: Mesh) => void) {
    const steel = this.mat('#4a4d53', 0.45, 0.7);
    const rod = (a: Vector3, b: Vector3, diameter: number, material = steel) => {
      const d = b.subtract(a);
      const m = CreateCylinder(`${id}-rig`, { height: d.length(), diameter, tessellation: 8 }, this.scene);
      m.position = a.add(b).scale(0.5);
      m.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), d.normalize(), new Quaternion());
      m.material = material;
      add(m);
    };
    const tip = at.add(new Vector3(0, half + 0.1, 0));
    const foot = W(rig.stand, 0);
    const out = new Vector3(foot.x - at.x, 0, foot.z - at.z);
    const reach = out.length();
    out.normalize();
    // The arm climbs from the stand to the light; the stand never gets shorter than a metre.
    const drop = Math.max(0, Math.min(reach * rig.slope, tip.y - 1));
    const pivot = new Vector3(foot.x, tip.y - drop, foot.z);
    const tail = pivot.add(out.scale(rig.tailCm / 100)).add(new Vector3(0, (-drop / reach) * (rig.tailCm / 100), 0));
    rod(tail, tip, rig.weight ? 0.042 : 0.018);
    rod(at.add(new Vector3(0, half, 0)), tip, 0.022);
    rod(new Vector3(foot.x, 0.05, foot.z), pivot.add(new Vector3(0, 0.05, 0)), 0.035);
    for (const a of [30, 150, 270]) rod(new Vector3(foot.x, 0.3, foot.z), new Vector3(foot.x + Math.cos(rad(a)) * 0.45, 0.02, foot.z + Math.sin(rad(a)) * 0.45), 0.022);
    if (rig.weight) {
      const bag = CreateBox(`${id}-weight`, { width: 0.16, height: 0.24, depth: 0.16 }, this.scene);
      bag.position = tail.add(new Vector3(0, -0.14, 0));
      bag.material = this.mat('#2b2d31', 0.9);
      add(bag);
    }
  }

  /** A chair (seat, four legs, back), a sofa or armchair (cushions, back, arms) or a stool. */
  private seat(id: string, kind: 'chair' | 'sofa' | 'stool', seatM: number, w: number, d: number): Mesh {
    const scene = this.scene;
    const parts: Mesh[] = [];
    const box = (wx: number, hy: number, dz: number, x: number, y: number, z: number, hex: string) => {
      const b = CreateBox(`${id}-seat`, { width: wx, height: hy, depth: dz }, scene);
      b.position = new Vector3(x, y, z);
      b.material = this.mat(hex, 0.8);
      parts.push(b);
    };
    if (kind === 'sofa') {
      const ww = Math.max(w, 0.8);
      const dd = Math.max(d, 0.75);
      box(ww, seatM, dd, 0, seatM / 2, 0, '#5c5550');
      box(ww, 0.45, 0.18, 0, seatM + 0.22, -dd / 2 + 0.09, '#5c5550');
      for (const s of [-1, 1]) box(0.16, 0.22, dd, s * (ww / 2 - 0.08), seatM + 0.11, 0, '#544d48');
    } else if (kind === 'stool') {
      box(0.36, 0.05, 0.36, 0, seatM - 0.025, 0, '#4a3f36');
      box(0.05, seatM - 0.05, 0.05, 0, (seatM - 0.05) / 2, 0, '#2a2c30');
    } else {
      const ww = Math.min(Math.max(w, 0.42), 0.6);
      const dd = Math.min(Math.max(d, 0.42), 0.6);
      box(ww, 0.05, dd, 0, seatM - 0.025, 0, '#4a3f36');
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.035, seatM - 0.05, 0.035, sx * (ww / 2 - 0.03), (seatM - 0.05) / 2, sz * (dd / 2 - 0.03), '#2a2c30');
      box(ww, 0.42, 0.035, 0, seatM + 0.24, -dd / 2 + 0.02, '#4a3f36');
    }
    return Mesh.MergeMeshes(parts, true, true, undefined, false, true) ?? parts[0]!;
  }

  private depthMaterial(name: string) {
    const m = new ShaderMaterial(name, this.scene, { vertex: 'lfpdDepth', fragment: 'lfpdDepth' }, { attributes: ['position'], uniforms: ['world', 'vp', 'eye', 'far'] });
    m.backFaceCulling = false;
    return m;
  }

  private depthTarget(name: string, size: number | { width: number; height: number }) {
    // Nearest sampling: packed depth mustn't be blended between pixels (and square maps would
    // otherwise expect mipmaps they don't have, and read as black).
    const rtt = new RenderTargetTexture(name, size, this.scene, false, true, undefined, false, Texture.NEAREST_SAMPLINGMODE);
    rtt.clearColor = new Color4(1, 1, 1, 1);
    rtt.renderParticles = false;
    rtt.renderSprites = false;
    this.scene.customRenderTargets.push(rtt);
    return rtt;
  }

  /** Haze strength, 0–1. */
  setHaze(h: number) {
    this.haze = Math.max(0, Math.min(1, h));
    this.dirty = true;
  }

  resize() {
    this.engine.resize();
    this.camDepth.resize(this.hazeSize());
    this.dirty = true;
  }

  /** Builds (or rebuilds) the scene from the plan. */
  update(d: Scene3D) {
    this.desc = d;
    const scene = this.scene;
    this.root?.dispose(false, false);
    const root = (this.root = new TransformNode('plan', scene));
    this.solids = this.solids.slice(0, 1); // keep the floor
    /** `solid`: blocks light (casts shadows, shows in the depth maps). Fixtures and stands
     *  don't: a light sits inside its own head. */
    const add = (m: Mesh, receive = true, solid = true) => {
      m.parent = root;
      m.receiveShadows = receive;
      m.isPickable = false;
      m.alwaysSelectAsActiveMesh = true;
      if (solid) this.solids.push(m);
      return m;
    };

    for (const s of d.solids) {
      const m = prism(s.id, s.points, s.h0, s.h1, scene);
      m.material = s.kind === 'mirror' ? this.mat('#dfe6ee', 0.08, 1) : this.mat(s.color, s.kind === 'board' ? 0.95 : 0.85);
      add(m);
    }
    for (const p of d.people) {
      const st = p.seated;
      const person = this.person(p.id, p.color, st ? st.seatCm / 100 : undefined);
      person.position = W(p.pos, 0);
      person.rotation.y = rad(p.rotationDeg);
      add(person);
      if (st) {
        // The seat: their own chair (set back so they sit on it), or the one from the plan.
        const seat = this.seat(p.id, st.kind, st.seatCm / 100, st.w / 100, st.d / 100);
        const r = rad(st.own ? p.rotationDeg : st.rotationDeg);
        const back = st.own ? 0.06 : 0;
        seat.position = W(st.pos, 0).add(new Vector3(-Math.sin(r) * back, 0, -Math.cos(r) * back));
        seat.rotation.y = r;
        add(seat);
      }
    }
    for (const p of d.props) {
      const b = CreateBox(p.id, { width: p.w / 100, depth: p.d / 100, height: p.h / 100 }, scene);
      b.position = W(p.pos, p.h / 2);
      b.rotation.y = rad(p.rotationDeg);
      b.material = this.mat(p.color, 0.7);
      add(b);
    }

    // Exposure for the key light on the subject's face.
    this.exposure = EXPOSURE_K / d.keyLux;
    scene.imageProcessingConfiguration.exposure = this.exposure;
    // With no lights on the frame is nearly black: just a faint light from above, so the set
    // can still be made out.
    this.ambient.intensity = d.lights.length ? d.keyLux * 0.012 : d.keyLux * 0.022;

    // Lights: the strongest ones (as seen from the subject's side) get shaded, the strongest of those cast shadows.
    const ranked = [...d.lights].sort((a, b) => b.candela - a.candela).slice(0, this.q.maxLights - 1);
    const keep = new Set(ranked.map((l) => l.id));
    for (const [id, e] of this.lights) if (!keep.has(id)) this.dropLight(id, e);
    let tint = new Color3(0, 0, 0);
    let tintW = 0;
    ranked.forEach((l, k) => {
      const e = this.lightFor(l, k < this.q.shadowLights);
      const c = new Color3(l.rgb[0] / 255, l.rgb[1] / 255, l.rgb[2] / 255);
      tint = tint.add(c.scale(l.candela));
      tintW += l.candela;
      // The fixture: its body facing where it points, the face glowing, on a stand.
      if (l.body) {
        const fm = new PBRMaterial(`${l.id}-glow`, scene);
        fm.albedoColor = Color3.Black();
        fm.emissiveColor = c;
        // Bright, but not so bright that a coloured light burns to white.
        fm.emissiveIntensity = (1.8 * d.keyLux) / EXPOSURE_K;
        fm.environmentIntensity = 0;
        const w = Math.max(l.body.w, 6) / 100;
        const dd = Math.max(l.body.d, 4) / 100;
        const yaw = Math.atan2(l.dir[0], -l.dir[1]);
        const pitch = -Math.asin(Math.max(-1, Math.min(1, l.dir[2])));
        const at = W(l.pos, l.heightCm);
        if (l.body.form === 'ball') {
          const ball = CreateSphere(`${l.id}-ball`, { diameter: Math.min(w, 1.5), segments: 16 }, scene);
          ball.position = at;
          ball.material = fm;
          add(ball, false, false);
        } else if (l.body.form === 'tube') {
          const tube = CreateCylinder(`${l.id}-tube`, { height: w, diameter: Math.max(dd, 0.03), tessellation: 12 }, scene);
          tube.position = at;
          // Standing upright on its stand (the usual way), or lying along the plan.
          tube.rotation = l.body.upright ? new Vector3(0, yaw, 0) : new Vector3(0, yaw, Math.PI / 2);
          tube.material = fm;
          add(tube, false, false);
        } else {
          // Panels and mats are flat slabs (about as tall as wide, up to 60 cm); heads are boxes.
          const h = l.body.form === 'slab' ? Math.min(w, 0.6) : Math.min(w * 0.8, 0.5);
          const head = CreateBox(`${l.id}-head`, { width: w, depth: dd, height: h }, scene);
          head.position = at;
          head.rotation = new Vector3(pitch, yaw, 0);
          head.material = this.mat('#1d1f22', 0.5);
          add(head, false, false);
          const face = CreateBox(`${l.id}-face`, { width: w * 0.94, depth: 0.01, height: h * 0.9 }, scene);
          face.parent = head;
          face.position = new Vector3(0, 0, dd / 2 + 0.006);
          face.material = fm;
          face.isPickable = false;
        }
        // Hung from an arm: the arm goes over the light, from a stand off to one side.
        if (l.body.rig) {
          const half = l.body.form === 'ball' ? Math.min(w, 1.5) / 2 : l.body.form === 'tube' ? (l.body.upright ? w / 2 : dd / 2) : l.body.form === 'slab' ? Math.min(w, 0.6) / 2 : Math.min(w * 0.8, 0.5) / 2;
          this.arm(l.id, l.body.rig, at, half, (m) => add(m, false, false));
        } else {
        // The stand reaches the fixture (an upright tube: its bottom end).
        const top = l.body.form === 'tube' && l.body.upright ? Math.max(0.05, l.heightCm / 100 - w / 2) : l.heightCm / 100;
        const stand = CreateCylinder(`${l.id}-stand`, { height: top, diameter: 0.03, tessellation: 8 }, scene);
        stand.position = W(l.pos, top * 50);
        stand.material = this.mat('#2a2c30', 0.5, 0.6);
        add(stand, false, false);
        }
      }
      e.light.position = W(l.pos, l.heightCm);
      if (e.light instanceof SpotLight) e.light.direction = new Vector3(l.dir[0], l.dir[2], -l.dir[1]);
      e.light.diffuse = c;
      e.light.specular = c;
      e.light.intensity = l.candela;
    });
    this.hazeColor = tintW > 0 ? tint.scale(1 / tintW).scale(0.035 * Math.min(1, this.haze * 2)) : new Color3(0, 0, 0);

    // Everything solid casts shadows and shows in the depth maps.
    for (const e of this.lights.values()) {
      const map = e.shadow?.getShadowMap();
      if (map) map.renderList = this.solids.filter((m) => m.name !== 'floor');
    }
    this.camDepth.renderList = this.solids;
    for (const m of this.solids) this.camDepth.setMaterialForRendering(m, this.camDepthMat);

    this.buildBeams(ranked.slice(0, Math.min(this.q.hazeLights, MAX_HAZE_LIGHTS)));
    this.placeCamera(d);
    this.dirty = true;
  }

  private lightFor(l: Light3D, shadows: boolean): LightEntry {
    const spot = l.coneDeg < 300;
    const soft = softness(l);
    // Hard, medium or soft decides the kind of shadow, so a change between them rebuilds it.
    const grade = soft < 0.15 ? 'hard' : soft < 0.5 ? 'medium' : 'soft';
    const key = `${spot ? 's' : 'p'}|${shadows}|${grade}`;
    const have = this.lights.get(l.id);
    if (have && have.key === key) {
      if (spot) shapeCone(have.light as SpotLight, l);
      return have;
    }
    if (have) this.dropLight(l.id, have);
    let light: SpotLight | PointLight;
    if (spot) {
      const s = new SpotLight(l.id, Vector3.Zero(), new Vector3(0, 0, 1), 1, 2, this.scene);
      shapeCone(s, l);
      light = s;
    } else light = new PointLight(l.id, Vector3.Zero(), this.scene);
    light.range = 60;
    light.shadowMinZ = 0.1;
    light.shadowMaxZ = 40;
    let shadow: ShadowGenerator | undefined;
    if (shadows && (spot || this.q.softShadows)) {
      shadow = new ShadowGenerator(this.q.shadowMap, light);
      shadow.bias = 0.0008;
      shadow.normalBias = 0.02;
      if (grade === 'hard') {
        // Hard light: crisp shadow edges.
        shadow.usePercentageCloserFiltering = true;
        shadow.filteringQuality = ShadowGenerator.QUALITY_HIGH;
      } else if (spot && this.q.softShadows) {
        // Big sources: the shadow is sharp where it touches and softens with distance (PCSS),
        // more so the bigger the source.
        shadow.useContactHardeningShadow = true;
        shadow.contactHardeningLightSizeUVRatio = 0.03 + soft * 0.3;
        shadow.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
      } else {
        // Phones: a blurred shadow map, wider for softer light.
        shadow.useBlurExponentialShadowMap = true;
        shadow.blurKernel = Math.round(8 + soft * 28);
        shadow.depthScale = 50;
      }
    }
    const e = { light, shadow, key };
    this.lights.set(l.id, e);
    return e;
  }

  private dropLight(id: string, e: LightEntry) {
    e.shadow?.dispose();
    e.light.dispose();
    this.lights.delete(id);
  }

  /** Depth maps from the brightest beams, for their shadows in the haze. */
  private buildBeams(lights: Light3D[]) {
    for (const b of this.beams) {
      this.scene.customRenderTargets.splice(this.scene.customRenderTargets.indexOf(b.rtt), 1);
      b.rtt.dispose();
      b.mat.dispose();
    }
    this.beams = lights.map((l, k) => {
      const pos = W(l.pos, l.heightCm);
      const spot = l.coneDeg < 300;
      const dir = spot ? new Vector3(l.dir[0], l.dir[2], -l.dir[1]).normalize() : new Vector3(0, -1, 0);
      const fov = rad(Math.min(170, l.coneDeg * 1.4));
      const up = Math.abs(dir.y) > 0.95 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
      const vp = Matrix.LookAtLH(pos, pos.add(dir), up).multiply(Matrix.PerspectiveFovLH(fov, 1, 0.05, 40));
      const mat = this.depthMaterial(`beamDepth${k}`);
      mat.setMatrix('vp', vp);
      mat.setVector3('eye', pos);
      mat.setFloat('far', 40);
      const rtt = this.depthTarget(`beamDepthRT${k}`, this.q.depthMap);
      rtt.renderList = this.solids.filter((m) => m.name !== 'floor');
      for (const m of rtt.renderList) rtt.setMaterialForRendering(m as Mesh, mat);
      return { rtt, mat, vp, light: l, pos, dir, far: 40 };
    });
  }

  private placeCamera(d: Scene3D) {
    const c = d.camera;
    const r = rad(c.rotationDeg);
    const pos = W(c.pos, c.heightCm);
    const t = rad(c.pitchDeg);
    const fwd = new Vector3(Math.sin(r) * Math.cos(t), Math.sin(t), Math.cos(r) * Math.cos(t));
    this.camera.position = pos;
    this.camera.setTarget(pos.add(fwd));
    this.camera.fov = rad(c.hfovDeg);
    const aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
    const vfov = 2 * Math.atan(Math.tan(rad(c.hfovDeg) / 2) / aspect);
    const vp = Matrix.LookAtLH(pos, pos.add(fwd), Vector3.Up()).multiply(Matrix.PerspectiveFovLH(vfov, aspect, 0.05, FAR));
    this.camDepthMat.setMatrix('vp', vp);
    this.camDepthMat.setVector3('eye', pos);
    this.camDepthMat.setFloat('far', FAR);
    this.camVP = vp;
  }

  private camVP = Matrix.Identity();

  private applyHaze(e: Effect) {
    const d = this.desc;
    const beams = this.haze > 0 && d ? this.beams : [];
    e.setTexture('camDepth', this.camDepth);
    e.setMatrix('invViewProj', Matrix.Invert(this.camVP));
    e.setVector3('camPos', this.camera.position);
    e.setFloat('camFar', FAR);
    e.setInt('count', beams.length);
    e.setFloat('density', this.haze * HAZE_PER_M);
    e.setFloat('steps', this.q.hazeSteps);
    e.setFloat('exposure', this.exposure * HAZE_GAIN);
    const lp: number[] = [];
    const ldir: number[] = [];
    const lcol: number[] = [];
    const lcone: number[] = [];
    const lfar: number[] = [];
    const lsh: number[] = [];
    const lvp = new Float32Array(16 * MAX_HAZE_LIGHTS);
    for (let k = 0; k < MAX_HAZE_LIGHTS; k++) {
      const b = beams[k];
      const l = b?.light;
      lp.push(...(b ? [b.pos.x, b.pos.y, b.pos.z] : [0, 0, 0]));
      ldir.push(...(b ? [b.dir.x, b.dir.y, b.dir.z] : [0, -1, 0]));
      lcol.push(...(l ? [((l.rgb[0] / 255) * l.candela) as number, (l.rgb[1] / 255) * l.candela, (l.rgb[2] / 255) * l.candela] : [0, 0, 0]));
      const spot = !!l && l.coneDeg < 300;
      // The beam's edge in the haze: crisp for hard light, a long fade for soft.
      const inner = l ? 0.85 - 0.6 * softness(l) : 0.5;
      lcone.push(spot ? Math.cos(rad(Math.min(170, l!.coneDeg * 1.25)) / 2) : -2, spot ? Math.cos(rad(Math.min(150, l!.coneDeg * inner)) / 2) : -1);
      lfar.push(b?.far ?? 40);
      lsh.push(spot ? 1 : 0);
      (b?.vp ?? Matrix.Identity()).copyToArray(lvp, k * 16);
      e.setTexture(`ld${k}`, (b ?? this.beams[0])?.rtt ?? this.camDepth);
    }
    e.setArray3('lp', lp);
    e.setArray3('ldir', ldir);
    e.setArray3('lcol', lcol);
    e.setArray2('lcone', lcone);
    e.setFloatArray('lfar', lfar);
    e.setFloatArray('lshadow', lsh);
    e.setMatrices('lvp', lvp);
  }

  /** The picture as a PNG data URL (for saving the camera's view). */
  snapshot(): string {
    this.scene.render();
    return this.canvas.toDataURL('image/png');
  }

  /** The scene is loaded and what's shown is up to date. */
  get settled(): boolean {
    return !!this.desc && !this.dirty && this.scene.isReady();
  }

  /** The picture at any size (16:9), whatever size the view is on screen. */
  picture(width: number): HTMLCanvasElement {
    const out = document.createElement('canvas');
    out.width = Math.round(width);
    out.height = Math.round((width * 9) / 16);
    const fit = () => {
      this.camDepth.resize(this.hazeSize());
      if (this.desc) this.placeCamera(this.desc);
    };
    try {
      this.engine.setSize(out.width, out.height);
      fit();
      this.scene.render();
      out.getContext('2d')!.drawImage(this.canvas, 0, 0, out.width, out.height);
    } finally {
      this.engine.resize();
      fit();
      this.scene.render();
    }
    return out;
  }

  dispose() {
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}

/** How soft a light is, 0 (a bare bulb, a fresnel) to 1 (a big softbox, a bounce off a 4×4). */
function softness(l: Light3D): number {
  return Math.max(0, Math.min(1, (l.sizeCm - 15) / 150));
}

/** A spot's cone: the beam angle, its edge crisp for hard light and a long fade for soft. */
function shapeCone(s: SpotLight, l: Light3D) {
  s.angle = rad(Math.min(170, l.coneDeg * 1.35));
  s.innerAngle = rad(Math.min(150, l.coneDeg * (0.85 - 0.6 * softness(l))));
}

/** Skin tones and hair colours, picked per person so a cast isn't all alike. */
const SKIN = ['#c69c7d', '#8d5f45', '#e2b899', '#6b4532', '#b07d5b', '#f0c9aa'];
const HAIR = ['#2b211b', '#4a3222', '#141414', '#7a5a35', '#3b2a20', '#a7855a'];

/** An upright prism over a convex footprint (plan cm), from h0 to h1 cm, with flat faces. */
function prism(name: string, pts: Vec2[], h0: number, h1: number, scene: Scene): Mesh {
  const P = pts.map((p) => W(p));
  const cx = P.reduce((a, p) => a + p.x, 0) / P.length;
  const cz = P.reduce((a, p) => a + p.z, 0) / P.length;
  const y0 = h0 / 100;
  const y1 = h1 / 100;
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  const quad = (a: Vector3, b: Vector3, c: Vector3, d: Vector3, n: Vector3) => {
    const i = positions.length / 3;
    for (const v of [a, b, c, d]) positions.push(v.x, v.y, v.z), normals.push(n.x, n.y, n.z);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  for (let k = 0; k < P.length; k++) {
    const a = P[k]!;
    const b = P[(k + 1) % P.length]!;
    let n = new Vector3(b.z - a.z, 0, -(b.x - a.x)).normalize();
    const mid = new Vector3((a.x + b.x) / 2 - cx, 0, (a.z + b.z) / 2 - cz);
    if (Vector3.Dot(n, mid) < 0) n = n.scale(-1);
    quad(new Vector3(a.x, y0, a.z), new Vector3(b.x, y0, b.z), new Vector3(b.x, y1, b.z), new Vector3(a.x, y1, a.z), n);
  }
  // Top and bottom as fans.
  for (const [y, ny] of [
    [y1, 1],
    [y0, -1],
  ] as const) {
    const i = positions.length / 3;
    for (const p of P) positions.push(p.x, y, p.z), normals.push(0, ny, 0);
    for (let k = 1; k + 1 < P.length; k++) indices.push(i, i + k, i + k + 1);
  }
  const m = new Mesh(name, scene);
  const vd = new VertexData();
  vd.positions = positions;
  vd.normals = normals;
  vd.indices = indices;
  vd.applyToMesh(m);
  return m;
}

/** Whether this device can show the 3D view at all. */
export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

export type { Light };
