// The camera's view in 3D (Babylon.js). Loaded on its own, only when a camera view is open, so
// the plan itself never carries the 3D engine.
//
// What it draws, from model/scene3d.ts: the floor, walls, set pieces, props and people as solid
// shapes; every light as a real spot or point light with its colour, cone and strength
// (candela), the strongest ones casting shadows (soft from big sources); the fixtures and stands
// themselves, their faces glowing. The picture is exposed for the light on the subject's face,
// like a DP metering the key.
//
// Haze: a ray-marched pass at reduced resolution. Each light's steps are packed close to where the
// ray passes it (evenly spaced in angle as the light sees them, which takes the inverse-square
// falloff out exactly), so its flare stays steady as the camera moves. Along each pixel's view ray it adds the light
// each beam scatters towards the camera through the haze (cone, inverse-square falloff, a
// forward-scattering phase so beams glow when you look into them), and each beam is cut where
// its own light is blocked (a depth map from the light), so a person in the beam throws a
// shadow through the haze. Distant things fade into it.
//
// Around the set is grey air, as bright as the exposure makes it; the floor, with the
// plan's grid on it, fades out into it.
import type { StandKind } from '../../model/stands';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Camera } from '@babylonjs/core/Cameras/camera';
import { FreeCamera } from '@babylonjs/core/Cameras/freeCamera';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Ray } from '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Rendering/outlineRenderer';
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
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder';
import { CreateGround } from '@babylonjs/core/Meshes/Builders/groundBuilder';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Effect } from '@babylonjs/core/Materials/effect';
import { FALSE_COLORS, FALSE_RGB, FALSE_STEPS } from './falseColor';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { PostProcess } from '@babylonjs/core/PostProcesses/postProcess';
import { PassPostProcess } from '@babylonjs/core/PostProcesses/passPostProcess';
import { backdropPicture, REPEAT_CM, ROLL_CM } from '../../model/backdrops';
import { rugPicture } from '../../model/rugs';
import { WALL_COLORS } from '../../model/walls';
import { FLOOR, type Backdrop3D, type Camera3D, type Gear3D, type Light3D, type Meter3D, type Person3D, type Rug3D, type Scene3D, type Solid } from '../../model/scene3d';
import { headAt, lookOf, onNeck, partKey, poseKey, type Look, type Part } from './human';
import { humanParts, sculptAhead, sculpted, whenSculpted } from './people';
import type { HairStyle } from './hair';
import { cutShine, lightSpread, SHADOW_FAR, SHADOW_NEAR, skipShadows, trueSoftShadows } from './softShadows';
import { isWaiting, leave, takeTurn, viewsRest } from './pace';
import { rigids, shift, type Stand } from './rigid';
import { hairMaterial } from './hairMaterial';
import type { Geometry } from './sculpt';
import type { Model, Stuff } from './kit';
import { Frustum } from '@babylonjs/core/Maths/math.frustum';
import { RenderingGroup } from '@babylonjs/core/Rendering/renderingGroup';
import { backdropFrame, boardStand, boomEnd, cStand, fixtureModel, dollyModel, flagStand, frameModel, goalPost, gripHead, lightMeter, pipeClamp, standModel } from './gear3d';
import { cameraModel } from './cameraGear';
import { CARD_TAIL, drawMeterCard, METER_CARD } from '../meterCard';
import { propModel } from './furniture3d';
import { openingModel } from './openings3d';
import { luxOf } from '../../model/cameraExposure';
import type { Vec2 } from '../../model/types';

export interface Quality {
  /** Render scale (1 = full resolution). */
  scale: number;
  shadowMap: number;
  /** How many lights cast shadows. */
  shadowLights: number;
  /** Finer soft shadows, and shadows from bulbs that shine all round. */
  softShadows: boolean;
  /** Every shadow with the same narrow edge, however big the light: the quickest. */
  crispShadows?: boolean;
  /** Most lights shaded at once. */
  maxLights: number;
  /** Edge smoothing: how many looks at each pixel (1: none). */
  samples: number;
  /** Haze: resolution share, steps per ray, beams traced, depth map size. */
  hazeRatio: number;
  hazeSteps: number;
  hazeLights: number;
  depthMap: number;
  /** Fewer, larger triangles in the sculpted shapes. */
  coarse: boolean;
}

const LOW: Quality = { scale: 0.75, shadowMap: 512, shadowLights: 2, softShadows: false, maxLights: 4, samples: 1, hazeRatio: 0.34, hazeSteps: 14, hazeLights: 3, depthMap: 128, coarse: true };
/** `plain`: no graphics chip, the processor draws it all, and soft shadows would take it too long. */
export const QUALITY: Record<'high' | 'low' | 'plain', Quality> = {
  high: { scale: 1, shadowMap: 1024, shadowLights: 4, softShadows: true, maxLights: 8, samples: 4, hazeRatio: 0.5, hazeSteps: 24, hazeLights: 4, depthMap: 256, coarse: false },
  low: LOW,
  plain: { ...LOW, crispShadows: true },
};

/** Exposure: a mid-grey surface lit by the key renders mid-grey. */
const EXPOSURE_K = 10;
/** How bright the haze's scattered light shows, against the exposure. */
const HAZE_GAIN = 0.06;
/** Haze slider (0–1) to scattering per metre. */
const HAZE_PER_M = 0.16;
const MAX_HAZE_LIGHTS = 4;
const FAR = 60;
/** The floor around the camera, m, and one repeat of the grid on it. */
const FLOOR_M = 100;
const GRID_M = 5;
/** How long auto exposure takes to follow a change, s (it's two thirds there). */
const METER_S = 0.35;
/** The air at the metered exposure: mid grey, as shown on screen. */
const AIR = [0.39, 0.395, 0.405];
/** The largest triangles people are sculpted with (see `Look.grain`). */
const ROUGH = 3;
/** The finest, and from how many pixels per cm on they're shown: early enough that nobody sees them change. */
const FINE = 1.25;
const GRAINS: [from: number, grain: number][] = [[3.2, FINE], [1.3, 1.7], [0, ROUGH]];
/** For how many people the finest shapes are made ahead of time, the nearest first. */
const AHEAD = 8;

/** How each material looks: colour, roughness, metal. */
const STUFF: Record<Stuff, [string, number, number?]> = {
  glow: ['#ffffff', 0.5],
  glowSoft: ['#ffffff', 0.5],
  glowDim: ['#ffffff', 0.5],
  gel: ['#ffffff', 0.2],
  shell: ['#2b2d31', 0.5],
  metal: ['#3d4046', 0.4, 0.6],
  steel: ['#a3a7ac', 0.36, 0.8],
  silver: ['#c4c7cb', 0.28, 0.9],
  black: ['#17181a', 0.5],
  fabric: ['#1b1c1e', 0.95],
  duvetyne: ['#08080a', 1],
  rubber: ['#141415', 0.85],
  glass: ['#1a222c', 0.06],
  screen: ['#0c1420', 0.12],
  pane: ['#c4d6d6', 0.05],
  plaster: ['#c9c5bd', 0.85],
  wood: ['#8a5f3c', 0.55],
  darkWood: ['#4b3222', 0.5],
  paleWood: ['#b89468', 0.5],
  white: ['#dddcd8', 0.6],
  cream: ['#d8c9a8', 0.8],
  upholstery: ['#66727a', 0.95],
  linen: ['#a9b2bb', 0.95],
  leaf: ['#3f6b35', 0.6],
  bark: ['#5a4636', 0.95],
  pot: ['#b06a4a', 0.75],
  paint: ['#46525f', 0.3],
  diffusion: ['#d9d9d6', 0.95],
  green: ['#35d868', 0.95],
  chroma: ['#2456d8', 0.95],
  blue: ['#2c3e5c', 0.9],
  red: ['#a8231e', 0.35],
  azure: ['#1f6fb0', 0.42],
  alu: ['#9da2a8', 0.42, 0.7],
  books1: ['#7a3a34', 0.8],
  books2: ['#35506a', 0.8],
  books3: ['#5c6b47', 0.8],
  net: ['#0b0b0c', 1],
  net2: ['#070708', 1],
  bindGreen: ['#1f9a3e', 0.8],
  bindRed: ['#c8241f', 0.8],
  bindYellow: ['#eda816', 0.8],
  orange: ['#f56a24', 0.4],
};

/** Props whose real height isn't the height they block light to. */
const PROP_TOP: Record<string, number> = { car: 150, chair: 92, 'car-seat': 120, stool: 65, bench: 45 };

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

/** Fine noise, -1 to 1 and mostly near 0: added before a picture is stored in 8 bits, it turns steps into smooth gradients. */
const NOISE = `float rand1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float grain(vec2 p) { return rand1(p) + rand1(p + 61.7) - 1.0; }`;

const hazeShader = () => {
  // Each light in turn, only along the stretch of the ray that's inside its beam. The steps are as
  // far apart as over the whole ray, so a narrow beam takes a few and one that's missed none.
  const per = Array.from({ length: MAX_HAZE_LIGHTS }, (_, k) => `
  if (${k} < count) {
    vec3 c = camPos - lp[${k}];
    float near = -dot(c, rd);
    // (Never quite nothing: a light has some size.)
    float gap = length(vec2(length(c + rd * near), 0.2));
    float whole = atan((dist - near) / gap) - atan(-near / gap);
    vec2 reach = lcone[${k}].x < -1.5 ? vec2(0.0, dist) : inBeam(c, rd, ldir[${k}], lcone[${k}].x, dist);
    if (reach.y > reach.x) {
      float from = atan((reach.x - near) / gap);
      float span = atan((reach.y - near) / gap) - from;
      float n = clamp(ceil(steps * span / whole), 4.0, steps);
      float sum = 0.0;
      // (Where a point of the ray is in the beam's depth map: a straight line.)
      vec4 qa = lvp[${k}] * vec4(camPos, 1.0);
      vec4 qb = lvp[${k}] * vec4(rd, 0.0);
      bool doors = any(lessThan(ldoor[${k}], vec4(8.0)));
      for (int s = 0; s < 64; s++) {
        if (float(s) >= n) break;
        float t = near + gap * tan(from + span * (float(s) + jitter) / n);
        vec3 L = c + rd * t;
        float d = length(L);
        vec3 l = L / max(d, 1e-3);
        float seen = lcone[${k}].x < -1.5 ? 1.0 : smoothstep(lcone[${k}].x, lcone[${k}].y, dot(l, ldir[${k}]));
        if (seen > 0.0) {
          if (lshadow[${k}] > 0.5) {
            vec4 q = qa + qb * t;
            if (q.w > 0.0) {
              vec2 uv = q.xy / q.w * 0.5 + 0.5;
              if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) {
                float sd = unpackDepth(texture2D(ld${k}, uv)) * lfar[${k}];
                seen *= d < sd + 0.06 ? 1.0 : 0.0;
              }
              // Barn doors: nothing gets past them.
              if (doors) {
                vec4 cut = smoothstep(vec4(-0.02), vec4(0.02), vec4(ldoor[${k}].x - q.y / q.w, ldoor[${k}].y - q.x / q.w, ldoor[${k}].z + q.y / q.w, ldoor[${k}].w + q.x / q.w));
                seen *= cut.x * cut.y * cut.z * cut.w;
              }
            }
          }
          float g = 1.0 + G * G + 2.0 * G * dot(l, rd);
          sum += seen * exp(-density * t) / (g * sqrt(g));
        }
      }
      acc += lcol[${k}] * (sum * span / (gap * n));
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
uniform vec4 ldoor[${MAX_HAZE_LIGHTS}];
uniform mat4 lvp[${MAX_HAZE_LIGHTS}];
uniform int count;
uniform float density;
uniform float steps;
uniform float exposure;
const float G = 0.35;
${PACK}
${NOISE}
/** Where a ray (from c, seen from the light, along rd) runs inside a beam round v whose edge is at cosine e. */
vec2 inBeam(vec3 c, vec3 rd, vec3 v, float e, float end) {
  float D = dot(rd, v);
  float C = dot(c, v);
  float a = D * D - e * e;
  if (abs(a) < 1e-5) a = a < 0.0 ? -1e-5 : 1e-5;
  float b = D * C - e * e * dot(rd, c);
  float h = b * b - a * (C * C - e * e * dot(c, c));
  if (h <= 0.0) return a < 0.0 ? vec2(0.0) : vec2(0.0, end);
  h = sqrt(h);
  float t0 = (-b - h) / a;
  float t1 = (-b + h) / a;
  if (a < 0.0) {
    // Crosses it (t1 first); behind the light it's the mirror image of the beam.
    if (C + D * 0.5 * (t0 + t1) <= 0.0) return vec2(0.0);
    return vec2(max(0.0, t1), min(end, t0));
  }
  return D > 0.0 ? vec2(max(0.0, t1), end) : vec2(0.0, min(end, t0));
}
void main(void) {
  vec4 f = invViewProj * vec4(vUV * 2.0 - 1.0, 1.0, 1.0);
  vec3 rd = normalize(f.xyz / f.w - camPos);
  float dist = min(unpackDepth(texture2D(camDepth, vUV)) * camFar, 40.0);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 acc = vec3(0.0);
  ${per}
  acc *= (1.0 - G * G) / 12.566;
  // Exposed, tone-mapped and gamma-encoded here: the pass is stored in 8 bits, and encoded
  // like this its dark gradients don't band.
  gl_FragColor = vec4(pow(1.0 - exp(-acc * density * exposure), vec3(1.0 / 2.2)) + grain(gl_FragCoord.xy) / 255.0, 1.0);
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
// False colour: on or off, where each colour starts, and the colours.
uniform float falseOn;
uniform float falseAt[${FALSE_STEPS.length}];
uniform vec3 falseRgb[${FALSE_COLORS.length}];
${PACK}
${NOISE}
void main(void) {
  vec3 scene = texture2D(sceneSampler, vUV).rgb;
  // A soft 9-tap blur over the low-resolution haze hides the stepping of its rays.
  vec3 v = vec3(0.0);
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      v += texture2D(textureSampler, vUV + vec2(float(i), float(j)) * texel * 1.5).rgb * (i == 0 && j == 0 ? 0.2 : 0.1);
  float dist = min(unpackDepth(texture2D(camDepth, vUV)) * camFar, 40.0);
  // What's close stays clear; the haze between only shows with distance.
  float T = exp(-density * 0.6 * max(0.0, dist - 3.0));
  vec3 haze = clamp(v, 0.0, 1.0);
  vec3 c = scene * T + hazeColor * (1.0 - T);
  vec3 seen = 1.0 - (1.0 - c) * (1.0 - haze);
  if (falseOn > 0.5) {
    float y = pow(dot(pow(seen, vec3(2.2)), vec3(0.2126, 0.7152, 0.0722)), 1.0 / 2.2);
    seen = falseRgb[0];
    for (int k = 0; k < ${FALSE_STEPS.length}; k++) if (y > falseAt[k]) seen = falseRgb[k + 1];
  }
  // Less than a step of noise, or a slow gradient on a wall would show as rings.
  gl_FragColor = vec4(seen + (falseOn > 0.5 ? 0.0 : grain(gl_FragCoord.xy + 17.0) / 255.0), 1.0);
}`;

// ---- The viewer -------------------------------------------------------------------------

/** One thing of the plan in the 3D scene, kept from one change to the next until it changes itself. */
interface Piece {
  key: string;
  /** What it looks like, wherever it stands; where it was made, and where it stands now. */
  look: string;
  made: Stand | null;
  now: Stand | null;
  /** People: how finely sculpted. */
  grain?: number;
  /** Lights: the tilt they were made with. */
  tilt?: number;
  root: TransformNode;
  /** What stops light, what's only seen, and people's skin and clothes. */
  solids: Mesh[];
  looks: Mesh[];
  skins: Mesh[];
  /** Names of the shared shapes it uses. */
  shapes: Set<string>;
  /** Materials of its own. */
  mats: PBRMaterial[];
  /** Sets what may change without it being made again: how bright its lamp looks. */
  tune?: () => void;
  /** Light meters: the meter in the air, and its readout, turned to the camera. */
  hover?: { node: TransformNode; card: TransformNode; say: (f: Meter3D['face']) => void };
}

/**
 * Sets a number the engine hands to its shaders with every picture. Its own setters also have every
 * material looked over again for a new shader, which these never need once in use: while the exposure
 * glides that took longer than drawing the picture. (1 or 0 can mean "off", so there it's done in full.)
 */
function setQuietly(of: object, name: 'exposure' | 'emissiveIntensity', v: number) {
  const o = of as Record<string, number>;
  const inner = `_${name}`;
  if (inner in o && ![0, 1].includes(o[inner]!) && ![0, 1].includes(v)) o[inner] = v;
  else o[name] = v;
}
const setGlow = (m: PBRMaterial, k: number) => setQuietly(m, 'emissiveIntensity', k);

interface LightEntry {
  /** What its shadow map was drawn from. */
  drawn?: string;
  light: SpotLight | PointLight;
  shadow?: ShadowGenerator;
  key: string;
  /** What its barn doors let through, thrown like a slide. */
  mask?: { key: string; texture: RawTexture };
}

/** The most lights whose doors cut their beam (each takes a texture on everything it lights). */
const MAX_DOOR_MASKS = 4;

/** Which way is up for a light, square to where it points (also straight down). */
function lightUp(dir: Vector3): Vector3 {
  const flat = Math.hypot(dir.x, dir.z);
  if (flat < 1e-4) return new Vector3(0, 0, 1);
  return new Vector3((-dir.x / flat) * dir.y, flat, (-dir.z / flat) * dir.y);
}

/** The colour of what's picked. */
const MARK = new Color3(1, 0.3, 0.02);
/** A meter's readout: how wide it is close by, m, and how small it gets on screen further off, page pixels. */
const CARD_M = 0.3;
const CARD_PX = 145;
/** Whose piece it is, from its name ("solid ID 3", "gear ID"). */
const idIn = (name: string) => name.replace(/^solid (.*) \d+$/, '$1').replace(/^(rug|backdrop|person|seat|gear|light|meter) /, '');

export class CameraViewer {
  /** How sharp the last view found this device can draw while moving: the next one starts there. */
  private static known = 1;
  private engine: Engine;
  private scene: Scene;
  private camera: FreeCamera;
  private lights = new Map<string, LightEntry>();
  private ambient: HemisphericLight;
  private mats = new Map<string, PBRMaterial>();
  private desc: Scene3D | null = null;
  private haze = 0.35;
  private dirty = true;
  private camDepth: RenderTargetTexture;
  private camDepthMat: ShaderMaterial;
  private beams: { rtt: RenderTargetTexture; mat: ShaderMaterial; vp: Matrix; light: Light3D; pos: Vector3; dir: Vector3; far: number; drawn: string }[] = [];
  private hazePass: PostProcess;
  private composite: PostProcess;
  private exposure = 1;

  private air = new Color3(0, 0, 0);
  private floor: PBRMaterial;
  private ground: Mesh;

  constructor(
    private canvas: HTMLCanvasElement,
    private q: Quality,
  ) {
    // (The page's own canvas only ever gets the finished picture, so it needs no edge smoothing, depth
    // or keeping of its own: `scene` below has those.)
    this.engine = new Engine(canvas, false, { preserveDrawingBuffer: false, stencil: false, depth: false, powerPreference: 'high-performance' }, false);
    this.engine.setHardwareScalingLevel(1 / this.sharpest());
    trueSoftShadows();
    cutShine();
    skipShadows();
    const scene = (this.scene = new Scene(this.engine));
    // Nearest first: what's behind something is then never coloured in.
    scene.setRenderingOrder(0, RenderingGroup.frontToBackSortCompare);
    scene.skipPointerMovePicking = true;
    scene.imageProcessingConfiguration.toneMappingEnabled = true;
    scene.imageProcessingConfiguration.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    scene.imageProcessingConfiguration.contrast = 1.1;
    // (Smooth gradients in 8 bits: see NOISE.)
    scene.imageProcessingConfiguration.ditheringEnabled = true;
    scene.imageProcessingConfiguration.ditheringIntensity = 1.5 / 255;
    this.camera = new FreeCamera('view', Vector3.Zero(), scene);
    this.camera.fovMode = Camera.FOVMODE_HORIZONTAL_FIXED;
    this.camera.minZ = 0.05;
    this.camera.maxZ = FAR;
    this.ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
    this.ambient.groundColor = new Color3(0.4, 0.4, 0.4);

    const ground = (this.ground = CreateGround('floor', { width: FLOOR_M, height: FLOOR_M }, scene));
    this.floor = this.floorMaterial();
    ground.material = this.floor;
    ground.receiveShadows = true;
    ground.isPickable = false;

    // Depth of the scene from the camera (for the haze), at the haze's resolution.
    this.camDepthMat = this.depthMaterial('camDepth');
    this.camDepth = this.depthTarget('camDepthRT', this.hazeSize());
    // Only what the camera can see. (This comes before the engine works out where things are now: what was
    // just made or moved would be looked for in the wrong place, and flash up grey without its haze.)
    this.camDepth.getCustomRenderList = (_, all) =>
      (all as Mesh[] | null)?.filter((m) => {
        if (!m.isEnabled()) return false;
        m.computeWorldMatrix();
        return m.isInFrustum(this.camSees);
      }) ?? null;
    const pass = new PassPostProcess('scene', 1, this.camera);
    pass.samples = Math.min(q.samples, this.engine.getCaps().maxMSAASamples ?? 1);
    Effect.ShadersStore.lfpdHazeFragmentShader = hazeShader();
    this.hazePass = new PostProcess('haze', 'lfpdHaze', ['invViewProj', 'camPos', 'camFar', 'lp', 'ldir', 'lcol', 'lcone', 'lfar', 'lshadow', 'ldoor', 'lvp', 'count', 'density', 'steps', 'exposure'], ['camDepth', ...Array.from({ length: MAX_HAZE_LIGHTS }, (_, k) => `ld${k}`)], q.hazeRatio, this.camera);
    this.hazePass.onApply = (e) => this.applyHaze(e);
    this.composite = new PostProcess('composite', 'lfpdComposite', ['camFar', 'density', 'exposure', 'hazeColor', 'texel', 'falseOn', 'falseAt', 'falseRgb'], ['sceneSampler', 'camDepth'], 1, this.camera);
    this.composite.onApply = (e) => {
      e.setTextureFromPostProcess('sceneSampler', pass);
      e.setTexture('camDepth', this.camDepth);
      e.setFloat('camFar', FAR);
      e.setFloat('density', this.haze * HAZE_PER_M);
      e.setFloat('exposure', this.exposure);
      e.setFloat('falseOn', this.falseColor ? 1 : 0);
      e.setFloatArray('falseAt', FALSE_STEPS);
      e.setArray3('falseRgb', FALSE_RGB);
      e.setColor3('hazeColor', this.air);
      e.setFloat2('texel', 1 / Math.max(1, this.hazePass.width), 1 / Math.max(1, this.hazePass.height));
    };

    if (typeof IntersectionObserver !== 'undefined') {
      this.sight = new IntersectionObserver((e) => (this.inSight = e[e.length - 1]!.isIntersecting));
      this.sight.observe(canvas);
    }
    // Kept shadow maps are gone after the graphics chip was reset: draw them again.
    this.engine.onContextRestoredObservable.add(() => {
      this.staleShadows(true);
      this.dirty = true;
    });
    this.engine.runRenderLoop(() => {
      if (viewsRest()) return;
      if (this.follow()) this.glided = true;
      this.pace();
      const since = performance.now() - this.drawn;
      // Exposure easing over needs no more than some 30 pictures a second, a view scrolled out of sight only a few.
      if (!this.dirty && (!this.glided || since < 28)) return;
      if (!this.inSight && since < 400) return;
      this.drawn = performance.now();
      this.glided = false;
      // Shadow maps drawn while something was still loading may lack it, even if it's there by the end.
      const whole = !this.stale || this.scene.isReady();
      this.scene.render();
      this.ready = this.scene.isReady();
      this.dirty = !this.ready || !whole;
      if (!this.dirty) this.staleShadows(false);
      if (this.gone.length && (this.ready || this.gone.length > 60)) this.clear();
    });
  }
  /** The exposure moved on since the last picture. */
  private glided = false;
  private drawn = -1e9;
  private inSight = true;
  private sight: IntersectionObserver | undefined;

  /** Pixels drawn per pixel of the page when nothing moves. */
  private sharpest = () => Math.min(2, window.devicePixelRatio || 1) * this.q.scale;

  // While the camera or something in the scene moves, a device that can't keep up draws a little less
  // sharply, and in full again as soon as it rests. The shapes stay as they are.
  private movedAt = -1e9;
  /** How sharp it's drawing now, and how sharp this device can while moving (1: in full). */
  private sharp = 1;
  private canDo = CameraViewer.known;
  private lastTick = 0;
  private ticks: number[] = [];
  /** Frame time before the last step down, to see whether it helped; false once it's known not to. */
  private before: number | false | null = null;
  private pace() {
    const now = performance.now();
    const took = now - this.lastTick;
    this.lastTick = now;
    if (now - this.movedAt > 250) {
      this.ticks.length = 0;
      this.rest();
      return;
    }
    this.moving = true;
    if (this.sharp !== this.canDo) this.sharpen(this.canDo);
    // (The frames right after a change of size don't count.)
    if (this.ticks.push(took) < 9) return;
    const ms = this.ticks.slice(2).sort((a, b) => a - b)[3]!;
    this.ticks.length = 0;
    if (this.before === false) return;
    if (this.before && ms > this.before * 0.93) {
      // Fewer pixels didn't help, so they aren't what's slow.
      this.canDo = Math.min(1, this.canDo / 0.8);
      this.before = false;
    } else if (ms > 24 && this.canDo * this.sharpest() > 0.8 && this.canDo > 0.45) {
      this.before = ms;
      this.canDo *= 0.8;
    } else this.before = null;
    CameraViewer.known = this.canDo;
  }
  /** Things are moving, so it may be drawing less finely. */
  private moving = false;
  /** Back to the full picture. */
  private rest() {
    if (this.moving) this.dirty = true;
    this.moving = false;
    if (this.sharp !== 1) this.sharpen(1);
  }
  private sharpen(k: number) {
    this.sharp = k;
    this.engine.setHardwareScalingLevel(1 / (this.sharpest() * k));
    this.camDepth.resize(this.hazeSize());
    if (this.desc) this.placeCamera(this.desc);
    this.dirty = true;
  }

  /** Which way a spot of the picture (0–1 across and down) lies: turn and tilt, degrees. */
  aim(x: number, y: number): { rotationDeg: number; pitchDeg: number } {
    const d = this.rayAt(x, y).direction;
    return { rotationDeg: (Math.atan2(d.x, d.z) * 180) / Math.PI, pitchDeg: (Math.asin(Math.max(-1, Math.min(1, d.y))) * 180) / Math.PI };
  }
  private rayAt(x: number, y: number): Ray {
    const inv = Matrix.Invert(this.camVP);
    const eye = this.camera.position.clone();
    const to = Vector3.TransformCoordinates(new Vector3(x * 2 - 1, 1 - y * 2, 0.5), inv);
    return new Ray(eye, to.subtract(eye).normalize(), FAR);
  }

  /** What's at a spot of the picture: the id it has in the scene, looking past `past`. Next to something thin counts too. */
  pick(x: number, y: number, past?: string): string | null {
    const aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
    const hit = (dx: number, dy: number) => {
      const ray = this.rayAt(x + dx, y + dy * aspect);
      let best: { id: string; far: number } | null = null;
      for (const [name, p] of this.pieces)
        if (idIn(name) !== past) for (const m of p.root.getChildMeshes()) {
          const far = ray.intersectsMesh(m as Mesh, false);
          if (far.hit && (!best || far.distance < best.far)) best = { id: idIn(name), far: far.distance };
        }
      return best?.id ?? null;
    };
    const straight = hit(0, 0);
    if (straight) return straight;
    for (const r of [0.006, 0.014])
      for (let k = 0; k < 8; k++) {
        const near = hit(Math.cos((k * Math.PI) / 4) * r, Math.sin((k * Math.PI) / 4) * r);
        if (near) return near;
      }
    return null;
  }

  /** What someone at `from` (plan, cm) points at: whose it is, and that spot. Meters in the air don't count. */
  reach(from: { pos: Vec2; heightCm: number }, to: { rotationDeg: number; pitchDeg: number }): { id: string | null; pos: Vec2; heightCm: number; farCm: number } | null {
    const [r, t] = [rad(to.rotationDeg), rad(to.pitchDeg)];
    const ray = new Ray(W(from.pos, from.heightCm), new Vector3(Math.sin(r) * Math.cos(t), Math.sin(t), Math.cos(r) * Math.cos(t)), FAR);
    let best: { id: string | null; far: number } | null = ray.direction.y < -0.001 ? { id: null, far: -ray.origin.y / ray.direction.y } : null;
    for (const [name, p] of this.pieces) {
      if (p.hover) continue;
      for (const m of p.root.getChildMeshes()) {
        const hit = ray.intersectsMesh(m as Mesh, false);
        if (hit.hit && (!best || hit.distance < best.far)) best = { id: idIn(name), far: hit.distance };
      }
    }
    if (!best) return null;
    const at = ray.origin.add(ray.direction.scale(best.far));
    return { id: best.id, pos: { x: at.x * 100, y: -at.z * 100 }, heightCm: at.y * 100, farCm: best.far * 100 };
  }

  /** Tints what's picked. `ids`: as in the scene. */
  mark(ids: (id: string) => boolean) {
    this.marked = ids;
    this.showMarks(true);
    this.dirty = true;
  }
  private marked: ((id: string) => boolean) | null = null;
  private showMarks(on: boolean) {
    if (!this.marked) return;
    for (const [name, p] of this.pieces) {
      const is = on && this.marked(idIn(name));
      for (const m of p.root.getChildMeshes()) {
        m.renderOverlay = is;
        m.overlayColor = MARK;
        m.overlayAlpha = 0.22;
      }
    }
  }

  /** Where the camera is being flown: ahead of the plan, which follows a few times a second. */
  private flown: Partial<Camera3D> | null = null;
  private landing: ReturnType<typeof setTimeout> | undefined;
  /** The scene as the plan last had it. */
  private planned: Scene3D | null = null;
  fly(at: Partial<Camera3D> | null) {
    clearTimeout(this.landing);
    this.flown = at;
    if (!at || !this.desc) return;
    // Once it rests and the plan has caught up, the plan says where it is again (undo, say).
    this.landing = setTimeout(() => {
      this.flown = null;
      if (this.planned) this.show(this.planned);
    }, 700);
    this.own = '';
    this.desc = { ...this.desc, camera: { ...this.desc.camera, ...at } };
    this.movedAt = performance.now();
    this.placeCamera(this.desc);
    this.dirty = true;
    // Coming closer to someone, whose finer shapes are there by now.
    if (this.desc.people.some((p) => this.finer(p))) takeTurn(this, () => this.desc && this.update(this.desc));
  }
  private finer(p: Person3D): boolean {
    const had = this.lastLook.get(p.id)?.look.grain;
    const best = this.grain(p);
    return !!had && best < had && !!sculpted(this.lookAt(p, best));
  }

  /** The last picture had everything in it. */
  private ready = false;

  /** Grey, with the plan's grid (50 cm, stronger every 1 m and 5 m), fading out far away. */
  private floorMaterial(): PBRMaterial {
    const m = new PBRMaterial('floor', this.scene);
    m.albedoColor = col(FLOOR).toLinearSpace();
    m.roughness = 0.92;
    m.metallic = 0;
    m.environmentIntensity = 0;
    m.maxSimultaneousLights = this.q.maxLights;
    m.useRadianceOverAlpha = false;
    m.useSpecularOverAlpha = false;
    m.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    const fade = new DynamicTexture('floorFade', 256, this.scene, true);
    const f = fade.getContext() as CanvasRenderingContext2D;
    const g = f.createRadialGradient(128, 128, 0, 128, 128, 126);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.2, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    f.clearRect(0, 0, 256, 256);
    f.fillStyle = g;
    f.fillRect(0, 0, 256, 256);
    fade.update();
    fade.hasAlpha = true;
    m.opacityTexture = fade;
    return m;
  }

  /** One repeat of the grid, m. */
  private gridM = GRID_M;

  private gridTexture(): DynamicTexture {
    const px = 1024;
    const t = new DynamicTexture('grid', px, this.scene, true);
    const g = t.getContext() as CanvasRenderingContext2D;
    g.fillStyle = FLOOR;
    g.fillRect(0, 0, px, px);
    const lines = (everyM: number, wide: number, color: string) => {
      g.fillStyle = color;
      for (let k = 0; k <= GRID_M / everyM; k++) {
        const at = (k * everyM * px) / GRID_M - wide / 2;
        g.fillRect(at, 0, wide, px);
        g.fillRect(0, at, px, wide);
      }
    };
    lines(0.5, 3, '#54565a');
    lines(1, 5, '#37393d');
    lines(5, 8, '#1d1f22');
    t.update();
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 16;
    t.uScale = t.vScale = FLOOR_M / this.gridM;
    return t;
  }

  /** The grid on the floor, on or off with the plan's; its squares half a metre or (`feet`) a foot. */
  setGrid(on: boolean, feet = false) {
    const gridM = feet ? GRID_M * 0.6096 : GRID_M;
    if (on === !!this.floor.albedoTexture && gridM === this.gridM) return;
    this.gridM = gridM;
    this.floor.albedoTexture?.dispose();
    this.floor.albedoTexture = on ? this.gridTexture() : null;
    this.floor.albedoColor = on ? new Color3(1, 1, 1) : col(FLOOR).toLinearSpace();
    this.placeFloor();
    this.dirty = true;
  }

  /** The floor goes along with the camera; its grid stays where it is on the plan. */
  private placeFloor() {
    const { x, z } = this.camera.position;
    this.ground.position.set(x, 0, z);
    const t = this.floor.albedoTexture as Texture | null;
    if (!t) return;
    t.uOffset = (x / this.gridM) % 1;
    t.vOffset = (z / this.gridM) % 1;
  }

  private hazeSize() {
    return { width: Math.max(16, Math.round(this.engine.getRenderWidth() * this.q.hazeRatio)), height: Math.max(9, Math.round(this.engine.getRenderHeight() * this.q.hazeRatio)) };
  }

  /** `shine`: how much of the usual sheen it has (skin far less than plastic). */
  private mat(hex: string, rough = 0.85, metal = 0, shine = 1): PBRMaterial {
    const key = `${hex}|${rough}|${metal}|${shine}`;
    let m = this.mats.get(key);
    if (!m) {
      m = new PBRMaterial(key, this.scene);
      m.albedoColor = col(hex).toLinearSpace();
      m.roughness = rough;
      m.metallic = metal;
      m.environmentIntensity = 0;
      m.metallicF0Factor = shine;
      // Skin is matt: without this it would still gleam at a slant, against the light.
      if (shine < 0.2) m.specularIntensity = 0.25;
      m.maxSimultaneousLights = this.q.maxLights;
      this.mats.set(key, m);
    }
    return m;
  }

  /** Wall paint. A picked colour is the piece's own and goes with it: dragging over the picker makes many. */
  private paint(hex: string): PBRMaterial {
    if (WALL_COLORS.some(([c]) => c === hex)) return this.mat(hex);
    const m = new PBRMaterial(`paint ${hex}`, this.scene);
    m.albedoColor = col(hex).toLinearSpace();
    m.roughness = 0.85;
    m.metallic = 0;
    m.environmentIntensity = 0;
    m.maxSimultaneousLights = this.q.maxLights;
    this.piece!.mats.push(m);
    return m;
  }

  private hair(style: HairStyle): PBRMaterial {
    const key = `hair ${style}`;
    let m = this.mats.get(key);
    if (!m) {
      m = hairMaterial(this.scene, style);
      m.maxSimultaneousLights = this.q.maxLights;
      this.mats.set(key, m);
    }
    return m;
  }

  /** Shared shapes (a person's head, a softbox…), sent to the GPU once and used by each scene. */
  private masters = new Map<string, Mesh>();
  /** A mesh with a shared shape. (Mesh.clone() would do, but copies every property, slowly.) */
  private copy(name: string, key: string, g: Geometry): Mesh {
    let master = this.masters.get(key);
    if (!master) {
      master = this.fromGeometry(key, g);
      // Never drawn itself, but the engine still checks that it could be.
      master.material = this.mat('#ffffff', 0.52);
      master.setEnabled(false);
      this.masters.set(key, master);
    }
    this.piece?.shapes.add(key);
    const m = new Mesh(name, this.scene);
    master.geometry!.applyToMesh(m);
    return m;
  }
  private pieces = new Map<string, Piece>();
  /** The one being made. */
  private piece: Piece | null = null;
  /** The piece called `name`: as it was if nothing about it (`key`) changed, else made anew. */
  private keep(name: string, key: string, make: (root: TransformNode) => void, at: Stand | null = null, look = key): Piece {
    const had = this.pieces.get(name);
    if (had?.key === key) {
      if (at) this.stand(had, at);
      return had;
    }
    if (had) this.drop(name, had);
    const root = new TransformNode(name, this.scene);
    const piece: Piece = (this.piece = { key, look, made: at, now: at, root, solids: [], looks: [], skins: [], shapes: new Set(), mats: [] });
    const pending = this.pending;
    this.pending = false;
    make(root);
    this.piece = null;
    // Still being sculpted: made again next time.
    if (this.pending) piece.key = '';
    this.pending ||= pending;
    this.pieces.set(name, piece);
    return piece;
  }
  /** Slides a piece to where it stands now. True if it wasn't there yet. */
  private stand(p: Piece, at: Stand): boolean {
    if (!p.made || !p.now || (p.now.pos.x === at.pos.x && p.now.pos.y === at.pos.y && p.now.deg === at.deg)) return false;
    p.now = at;
    const { by, deg } = shift(p.made, at);
    p.root.position = W(by);
    p.root.rotation.y = rad(deg);
    return true;
  }
  private drop(name: string, p: Piece) {
    // Out of sight now, but only gone once what takes its place has been drawn: if nothing used its
    // shaders for a moment the graphics chip would have to build them again, which takes long.
    p.root.setEnabled(false);
    this.gone.push(p);
    this.pieces.delete(name);
  }
  private gone: Piece[] = [];
  private clear() {
    for (const p of this.gone.splice(0)) {
      p.root.dispose(false, false);
      p.mats.forEach((m) => m.dispose());
    }
  }

  /** What only moved goes to its new place at once, ahead of its light and shadow (see `show`). */
  private slide(d: Scene3D) {
    for (const [name, r] of rigids(d)) {
      const p = this.pieces.get(name);
      if (p?.look === r.key) this.stand(p, r.at);
    }
    for (const p of d.props) this.standCamera(p);
    this.hang(d);
    this.faceCards();
    this.dirty = true;
  }
  private standCamera(p: Gear3D): boolean {
    const node = p.model === 'camera' ? this.cameraNodes.get(p.id) : undefined;
    if (!node) return false;
    const at = W(p.pos, p.h0);
    if (node.position.equalsWithEpsilon(at, 1e-6) && Math.abs(node.rotation.y - rad(p.rotationDeg)) < 1e-6) return false;
    node.position = at;
    node.rotation.y = rad(p.rotationDeg);
    return true;
  }

  private fromGeometry(name: string, g: Geometry): Mesh {
    const m = new Mesh(name, this.scene);
    const vd = new VertexData();
    vd.positions = g.positions;
    vd.normals = g.normals;
    vd.indices = g.indices;
    if (g.colors) vd.colors = g.colors;
    if (g.uvs) vd.uvs = g.uvs;
    vd.applyToMesh(m);
    return m;
  }

  /** Each person's shapes as last shown. */
  private lastLook = new Map<string, { look: Look; head: Part[]; body: Part[] }>();
  /** Some people are still being sculpted; the scene is rebuilt once they're done. */
  private pending = false;
  private stopWaiting: (() => void) | null = null;

  /** How finely to sculpt someone: by how many pixels they take up in the picture. */
  private grain(p: Person3D): number {
    // (As drawn at rest: moving never makes anyone coarser.)
    const pxPerCm = this.engine.getRenderWidth() / this.sharp / (2 * this.away(p) * Math.tan(rad(this.desc!.camera.hfovDeg) / 2));
    // Once fine they stay so until well further off, instead of changing to and fro at the limit.
    const had = this.lastLook.get(p.id)?.look.grain ?? ROUGH;
    return GRAINS.find(([from, grain]) => pxPerCm > (grain >= had ? from * 0.6 : from))?.[1] ?? ROUGH;
  }
  /** How far someone is from the camera, cm. */
  private away(p: Person3D): number {
    const c = this.desc!.camera;
    return Math.max(40, Math.hypot(p.pos.x - c.pos.x, p.pos.y - c.pos.y));
  }
  private lookAt = (p: Person3D, grain: number): Look => lookOf(p.id, !!p.female, { seatCm: p.seated?.seatCm, hang: p.seated?.hang, wheel: p.seated?.wheel, floorCm: p.seated?.floorCm, lie: p.lying }, grain);

  /** A person, sculpted (see human.ts): parts under one node, copied from shared shapes. */
  private person(p: Person3D, add: (m: Mesh, receive: boolean, solid: boolean) => void, root: TransformNode) {
    const look = this.lookAt(p, this.grain(p));
    // Still being sculpted: what they last looked like stands in, or a rough one (quick to make).
    const made = humanParts(look);
    const last = this.lastLook.get(p.id);
    let shown = made ? { look, ...made } : last && poseKey(last.look) === poseKey(look) ? last : undefined;
    const rough = this.lookAt(p, ROUGH);
    const parts = humanParts(rough);
    if (!shown && parts) shown = { look: rough, ...parts };
    if (!made || !parts) this.pending = true;
    if (made) this.lastLook.set(p.id, { look, ...made });
    if (!shown) return;
    const { head, body } = shown;
    const node = new TransformNode(p.id, this.scene);
    node.parent = root;
    node.position = W(p.pos, p.baseCm);
    node.rotation.y = rad(p.rotationDeg);
    const neck = headAt(shown.look);
    const [nx, ny, nz] = neck.axes.map((a) => new Vector3(a[0], a[1], a[2])) as [Vector3, Vector3, Vector3];
    const trousers = Color3.Lerp(col(p.color), col('#1c212c'), 0.86).toHexString();
    const mats: Record<Part['kind'], [string, number, number?]> = {
      skin: ['#ffffff', 0.95, 0.12],
      hair: ['#ffffff', 0.7],
      eye: ['#ffffff', 0.1, 0.4],
      top: [p.color, 0.88],
      trousers: [trousers, 0.82],
      shoes: ['#2a2422', 0.45],
      trim: ['#ffffff', 0.5],
    };
    const put = (parts: Part[], isHead: boolean) =>
      parts.forEach((part) => {
        const key = partKey(part);
        const m = this.copy(`${p.id}-${part.kind}`, key, part.geometry);
        const [hex, rough, shine] = mats[part.kind];
        m.material = part.kind === 'hair' ? this.hair(shown.look.hair) : this.mat(hex, rough, 0, shine);
        m.hasVertexAlpha = part.kind === 'hair';
        // The figure that casts the shadows is a simpler one, below.
        add(m, true, !parts);
        if (parts) this.piece!.skins.push(m);
        m.parent = node;
        if (isHead) {
          m.position = new Vector3(neck.at[0] / 100, neck.at[1] / 100, neck.at[2] / 100);
          if (shown.look.lie) m.rotationQuaternion = Quaternion.RotationQuaternionFromAxis(nx, ny, nz);
        }
      });
    put(body, false);
    put(head, true);
    if (parts) {
      // Shadows and haze are drawn from many sides, so they use one rough shape for the whole
      // person, slightly slimmer than what's seen (or it would shade its own skin).
      // The head is the finest there is, however far off they are: the light finds its way round the
      // features of a rougher one, and a face would change when that's replaced.
      const fine = this.q.coarse ? null : sculpted(this.lookAt(p, FINE));
      const key = `cast ${JSON.stringify([rough, !!fine])}`;
      const cast = this.copy(`${p.id}-cast`, key, this.model(key, () => caster([...parts.body, ...(fine ?? parts).head.map((q) => ({ ...q, geometry: onNeck(q.geometry, rough) }))])));
      cast.layerMask = 0;
      cast.material = this.mat('#ffffff', 0.9);
      add(cast, false, true);
      cast.parent = node;
    }
  }

  /** Copies of a model's pieces, one mesh per material, under `parent`. */
  private place(id: string, key: string, model: Model, parent: TransformNode, add: (m: Mesh) => void, own: Partial<Record<Stuff, PBRMaterial>> = {}) {
    for (const { stuff, geometry } of model) {
      const m = this.copy(`${id}-${stuff}`, `${key}|${stuff}`, geometry);
      m.material = own[stuff] ?? this.stuff(stuff);
      add(m);
      m.parent = parent;
    }
  }

  private stuff(s: Stuff): PBRMaterial {
    const [hex, rough, metal = 0] = STUFF[s];
    const m = this.mat(hex, rough, metal);
    if (metal) {
      // There's no room to reflect, so bare metal would read as black: treat part of it as paint.
      m.metallic = Math.min(metal, 0.45);
    }
    // Nets: how much of what's behind them they hide.
    if (s === 'net' || s === 'net2') m.alpha = s === 'net' ? 0.4 : 0.62;
    // Window glass: light and haze go through it, only a sheen of it shows.
    if (s === 'pane' && !m.opacityTexture) {
      m.alpha = 0.99;
      m.opacityTexture = this.sheen();
    }
    return m;
  }

  /** What shows on a pane of glass: a faint film all over, with soft slanting reflections. */
  private sheen(): RawTexture {
    const N = 256;
    const px = new Uint8Array(N * 4);
    const bump = (u: number, at: number, wide: number) => Math.exp(-(((u - at) / wide) ** 2));
    for (let x = 0; x < N; x++) {
      const u = x / N;
      px.fill(255, x * 4, x * 4 + 3);
      px[x * 4 + 3] = Math.round(255 * (0.07 + 0.17 * bump(u, 0.35, 0.09) + 0.12 * bump(u, 0.58, 0.035)));
    }
    const t = RawTexture.CreateRGBATexture(px, N, 1, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
    t.hasAlpha = true;
    t.wrapU = Texture.WRAP_ADDRESSMODE;
    t.wrapV = Texture.CLAMP_ADDRESSMODE;
    return t;
  }

  /** Models already made, by name (they don't depend on where things are). */
  private models = new Map<string, unknown>();
  private model<T>(key: string, make: () => T): T {
    let m = this.models.get(key) as T | undefined;
    if (m === undefined) {
      m = make();
      // Dragging a size makes many; only the latest matter.
      if (this.models.size > 120) this.models.delete(this.models.keys().next().value!);
      this.models.set(key, m);
    }
    return m;
  }

  private nodeAt(id: string, at: Vector3, yaw: number, root: TransformNode): TransformNode {
    const n = new TransformNode(id, this.scene);
    n.parent = root;
    n.position = at;
    n.rotation.y = yaw;
    return n;
  }

  private rod(id: string, a: Vector3, b: Vector3, diameter: number, stuff: Stuff, add: (m: Mesh) => void) {
    const d = b.subtract(a);
    if (d.length() < 0.002) return;
    const m = CreateCylinder(id, { height: d.length(), diameter, tessellation: 12 }, this.scene);
    m.position = a.add(b).scale(0.5);
    m.rotationQuaternion = Quaternion.FromUnitVectorsToRef(Vector3.Up(), d.normalize(), new Quaternion());
    m.material = this.stuff(stuff);
    add(m);
  }

  /** A light's fixture on its stand, or hung from an arm (see gear3d.ts). */
  private fixture(l: Light3D, body: NonNullable<Light3D['body']>, glow: () => { c: Color3; k: number }, root: TransformNode, add: (m: Mesh) => void) {
    const piece = this.piece!;
    const lamps: [PBRMaterial, number][] = [];
    piece.tune = () => {
      const g = glow();
      for (const [m, k] of lamps) setGlow(m, g.k * k);
    };
    const { c, k: bright } = glow();
    const lit = (name: string, k: number) => {
      const m = new PBRMaterial(`${l.id}-${name}`, this.scene);
      m.albedoColor = Color3.Black();
      m.emissiveColor = c;
      m.emissiveIntensity = bright * k;
      lamps.push([m, k]);
      piece.mats.push(m);
      m.environmentIntensity = 0;
      return m;
    };
    const { style, w, d, h, upright, mods, rig, doors, gel, poleCm, tone, make } = body;
    const key = JSON.stringify([style, w, d, h, !!upright, mods, doors, !!gel, tone, make]);
    const f = this.model(`fixture ${key}`, () => fixtureModel({ style, w, d, h, upright, mods, doors, gel: !!gel, tone, make }));
    const at = W(body.pos, l.heightCm);
    const yaw = Math.atan2(l.dir[0], -l.dir[1]);
    const round = style === 'lantern' || style === 'balloon' || style === 'bulb' || style === 'practical' || (style === 'tube' && upright);
    const pitch = round ? 0 : -Math.asin(Math.max(-1, Math.min(1, l.dir[2])));
    const head = this.nodeAt(`${l.id}-head`, at, yaw, root);
    head.rotation.x = pitch;
    this.place(l.id, key, f.head, head, add, { glow: lit('glow', 1), glowSoft: lit('glowSoft', 0.45), glowDim: lit('glowDim', 0.14) });
    if (f.gel && gel) {
      const tint = lit('gel', 0.25);
      tint.albedoColor = col(gel).toLinearSpace();
      tint.emissiveColor = col(gel).toLinearSpace();
      tint.alpha = 0.6;
      this.place(`${l.id}-gel`, `${key}|gel`, f.gel, head, add, { gel: tint });
    }
    // The tilting axis, wherever the tilt has put it.
    const flat = (z: number, y = 0) => new Vector3(Math.sin(yaw) * z, y, Math.cos(yaw) * z);
    const z = (f.pivot / 100) * Math.cos(pitch);
    const axis = at.add(flat(z, (-f.pivot / 100) * Math.sin(pitch)));
    if (f.yoke.length) {
      const yoke = this.nodeAt(`${l.id}-yoke`, axis, yaw, root);
      if (rig || poleCm) yoke.rotation.z = Math.PI;
      this.place(l.id, `${key}|yoke`, f.yoke, yoke, add);
    }
    let hold = axis;
    if (f.behind) {
      // Tilted, the back edge would run into the stand: a short arm keeps it clear.
      hold = axis.add(flat(-0.05 - (Math.abs(Math.sin(pitch)) * h) / 200));
      this.rod(`${l.id}-pin`, axis, hold, 0.022, 'silver', add);
    }
    if (poleCm) {
      // Under the goal post's pole: a drop up to the clamp round it.
      const pole = W(body.pos, poleCm);
      this.rod(`${l.id}-drop`, hold.add(new Vector3(0, f.behind ? 0 : f.drop / 100, 0)), pole.add(new Vector3(0, -0.05, 0)), 0.024, 'silver', add);
      this.place(l.id, 'pipe clamp', this.model('pipe clamp', pipeClamp), this.nodeAt(`${l.id}-clamp`, pole, rad(body.poleDeg ?? 0), root), add);
      return;
    }
    if (rig) return this.arm(l.id, rig, body.stand ?? 'combo', hold.add(new Vector3(0, f.behind ? 0 : f.drop / 100, 0)), f.behind ? (h / 200) * Math.cos(pitch) + 0.06 : 0.04, root, add);
    if (f.hung) return this.rod(`${l.id}-line`, hold.add(new Vector3(0, f.drop / 100, 0)), hold.add(new Vector3(0, f.drop / 100 + 4, 0)), 0.008, 'steel', add);
    const top = Math.max(5, Math.round(hold.y * 100 - (f.behind ? 0 : f.drop)));
    const kind = f.lamp ? 'lamp' : (body.stand ?? 'light');
    // An upright tube is clamped along its back to the stand, not balanced on it.
    const stand = this.nodeAt(`${l.id}-stand`, new Vector3(hold.x, 0, hold.z), yaw, root);
    this.place(l.id, `stand ${kind} ${top}`, this.model(`stand ${kind} ${top}`, () => standModel(top, kind)), stand, add);
  }

  /** An arm over a light: the stand off to one side, the grip head, the arm (with a counterweight
   *  near the far end of long ones) and the short drop the light hangs from. `at`: the top of the
   *  fixture's mount; `up`: how far above it the arm's end is, metres. */
  private arm(id: string, rig: NonNullable<NonNullable<Light3D['body']>['rig']>, kind: StandKind, at: Vector3, up: number, root: TransformNode, add: (m: Mesh) => void) {
    const tip = at.add(new Vector3(0, up, 0));
    const foot = W(rig.stand, 0);
    const out = new Vector3(foot.x - at.x, 0, foot.z - at.z);
    const reach = Math.max(0.01, out.length());
    out.normalize();
    const yaw = Math.atan2(out.x, out.z);
    // The arm climbs from the stand to the light; the stand never gets shorter than a metre.
    const drop = Math.max(0, Math.min(reach * rig.slope, tip.y - 1));
    // To the nearest 10 cm, so dragging the stand doesn't make a new one for every step.
    const pivot = new Vector3(foot.x, Math.max(1, Math.round((tip.y - drop) * 10) / 10), foot.z);
    const tail = pivot.add(out.scale(rig.tailCm / 100)).add(new Vector3(0, ((pivot.y - tip.y) / reach) * (rig.tailCm / 100), 0));
    this.rod(`${id}-arm`, tail, tip, rig.weight ? 0.042 : 0.018, rig.weight ? 'black' : 'silver', add);
    this.rod(`${id}-drop`, at, tip.add(new Vector3(0, 0.03, 0)), 0.024, 'silver', add);
    const top = Math.round(pivot.y * 100 - 4);
    this.place(id, `stand ${kind} ${top}`, this.model(`stand ${kind} ${top}`, () => standModel(top, kind)), this.nodeAt(`${id}-stand`, foot, yaw, root), add);
    const grip = this.model('grip head', gripHead);
    // The discs face sideways, the arm runs through between them.
    this.place(id, 'grip head', grip, this.nodeAt(`${id}-grip`, pivot, yaw + Math.PI / 2, root), add);
    this.place(id, 'grip head', grip, this.nodeAt(`${id}-knuckle`, tip, yaw + Math.PI / 2, root), add);
    if (rig.weight) {
      const fall = Math.round((Math.atan2(tip.y - pivot.y, reach) * 180) / Math.PI);
      this.place(id, `boom end ${fall}`, this.model(`boom end ${fall}`, () => boomEnd(fall)), this.nodeAt(`${id}-weight`, tail, yaw, root), add);
    }
  }

  /** A prop from the library as a model; false when it has none. */
  private prop(id: string, m: { id: string; pos: Vec2; rotationDeg: number; w: number; d: number }, h: number, root: TransformNode, add: (m: Mesh) => void, base = 0): boolean {
    const key = `prop ${m.id} ${Math.round(m.w)} ${Math.round(m.d)} ${Math.round(h)}`;
    const model = this.model(key, () => propModel({ id: m.id, w: Math.round(m.w), d: Math.round(m.d), h: Math.round(h), coarse: this.q.coarse }));
    if (!model) return false;
    this.place(id, key, model, this.nodeAt(id, W(m.pos, base), rad(m.rotationDeg), root), add);
    return true;
  }

  /** Matt stuff with a picture on it, the piece's own. */
  private pictured(name: string, pic: { width: number; height: number; data: Uint8ClampedArray }, wrap: number): PBRMaterial {
    const t = RawTexture.CreateRGBATexture(new Uint8Array(pic.data.buffer), pic.width, pic.height, this.scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = wrap;
    t.anisotropicFilteringLevel = 16;
    const m = new PBRMaterial(name, this.scene);
    m.albedoTexture = t;
    m.roughness = 1;
    m.metallic = 0;
    m.specularIntensity = 0.2;
    m.environmentIntensity = 0;
    m.maxSimultaneousLights = this.q.maxLights;
    this.piece!.mats.push(m);
    m.onDisposeObservable.addOnce(() => t.dispose());
    return m;
  }

  /** The paper of a backdrop: the roll, the drop and what lies on the floor. */
  private backdrop(b: Backdrop3D, root: TransformNode, solid: (m: Mesh) => void, loose: (m: Mesh) => void) {
    const { pattern, color, w, h, sweep } = b;
    const long = h + sweep;
    // A pattern repeats at its real size, a glow fills the whole paper.
    const [cw, ch] = pattern === 'glow' ? [w, long] : [REPEAT_CM, REPEAT_CM];
    const shape = paper(w, h, sweep, cw, ch);
    const mesh = this.fromGeometry(b.id, shape);
    if (pattern === 'plain') {
      mesh.material = this.paint(color);
    } else {
      const px = pattern === 'glow' ? 192 : this.q.coarse ? 512 : 1024;
      const pic = this.model(`backdrop ${pattern} ${color} ${px} ${pattern === 'glow' ? `${w} ${long}` : ''}`, () => backdropPicture({ pattern, color }, cw, ch, px));
      mesh.material = this.pictured(`${b.id}-paper`, pic, pattern === 'glow' ? Texture.CLAMP_ADDRESSMODE : Texture.WRAP_ADDRESSMODE);
    }
    loose(mesh);
    mesh.parent = this.nodeAt(b.id, W(b.pos, 0), rad(b.rotationDeg), root);
    // What casts its shadow has no normals: shadows are drawn from shapes shrunk along them, and on
    // something this thin that would bring its back in front of its front, all in its own shadow.
    const cast = new Mesh(`${b.id}-cast`, this.scene);
    const vd = new VertexData();
    vd.positions = shape.positions;
    vd.indices = shape.indices;
    vd.applyToMesh(cast);
    cast.layerMask = 0;
    cast.material = this.mat('#ffffff', 0.9);
    solid(cast);
    cast.parent = mesh.parent;
  }

  /** A rug lying on the floor, `h` cm thick. */
  private rug(r: Rug3D, w: number, d: number, h: number, root: TransformNode, add: (m: Mesh) => void) {
    const pic = rugPicture(r, w, d, this.q.coarse ? 384 : 768);
    const mesh = this.fromGeometry(r.id, slab(w / 100, h / 100, d / 100));
    mesh.material = this.pictured(`${r.id}-pile`, pic, Texture.CLAMP_ADDRESSMODE);
    add(mesh);
    mesh.parent = this.nodeAt(r.id, W(r.pos, 0), rad(r.rotationDeg), root);
  }

  /** Cameras, stands, frames. */
  private gear(p: Gear3D, root: TransformNode, solid: (m: Mesh) => void, loose: (m: Mesh) => void) {
    const [w, h0, h1] = [p.w, p.h0, p.h1].map(Math.round) as [number, number, number];
    const key = `${p.model} ${w} ${h0} ${h1} ${p.fabric ?? ''}${p.double ? 2 : ''} ${p.stands ?? ''}${p.armOut ? 'out' : ''}${p.prompter ? 'prompter' : ''}${p.mounted ? 'mounted' : ''} ${p.mount ? JSON.stringify(p.mount) : ''} ${p.cloth ? JSON.stringify(p.cloth) : ''} ${p.opening ? JSON.stringify(p.opening) : ''}`;
    const fabric: Stuff | null = p.fabric === 'diffusion' ? 'diffusion' : p.fabric === 'black' ? 'fabric' : p.fabric === 'bounce' ? 'white' : p.fabric === 'green' ? 'green' : p.fabric === 'blue' ? 'chroma' : p.fabric === 'net' ? (p.double ? 'net2' : 'net') : p.fabric === 'cookie' ? 'paleWood' : null;
    const make = {
      camera: () => cameraModel(h1 - h0, p.prompter, p.mounted),
      dolly: () => dollyModel(p.mount),
      'c-stand': () => cStand(h1, p.armOut),
      'combo-stand': () => standModel(h1, 'combo'),
      frame: () => frameModel(w, h1 - h0, h0, fabric, p.stands),
      'board-stand': () => boardStand(w, h0, h1),
      'goal-post': () => goalPost(w, h1),
      backdrop: () => backdropFrame(w, h1),
      'flag-stand': () => flagStand(p.cloth!, h0, h1),
      opening: () => openingModel(p.opening!, h0, h1),
    }[p.model];
    const node = this.nodeAt(p.id, W(p.pos, p.model === 'camera' ? p.h0 : 0), rad(p.rotationDeg), root);
    const piece = this.piece!;
    if (p.model === 'camera') this.cameraNodes.set(p.id, node);
    const own: Partial<Record<Stuff, PBRMaterial>> = {};
    if (p.color) own.plaster = this.paint(p.color);
    if (p.fabric === 'diffusion') {
      // With a light behind it the whole cloth lights up.
      const cloth = new PBRMaterial(`${p.id}-cloth`, this.scene);
      cloth.albedoColor = col('#d9d9d6').toLinearSpace();
      cloth.roughness = 0.95;
      cloth.metallic = 0;
      cloth.environmentIntensity = 0;
      cloth.maxSimultaneousLights = this.q.maxLights;
      piece.mats.push(cloth);
      const area = Math.max(0.2, (w * (h1 - h0)) / 10000);
      piece.tune = () => {
        const d = this.desc!;
        const at = (d.props.find((q) => q.id === p.id) ?? p).pos;
        let lit: Color3 | null = null;
        let k = 0;
        for (const l of d.lights)
          if (l.body && Math.hypot(l.pos.x - at.x, l.pos.y - at.y) < 2 && Math.hypot(l.pos.x - l.body.pos.x, l.pos.y - l.body.pos.y) > 4) {
            lit = new Color3(l.rgb[0] / 255, l.rgb[1] / 255, l.rgb[2] / 255);
            k = Math.max(0.0001, Math.min((1.5 * this.meter!.key) / EXPOSURE_K, l.candela / area));
          }
        lit ??= Color3.Black();
        if (!cloth.emissiveColor.equals(lit)) cloth.emissiveColor = lit;
        setGlow(cloth, k);
      };
      own.diffusion = cloth;
    }
    // Cloth that stops light and the camera itself are solid; pipes and stands aren't worth the shadow.
    this.place(p.id, key, this.model(key, make), node, (m) => (((p.model === 'camera' || p.opening) && (m.material?.alpha ?? 1) === 1) || (fabric && p.fabric !== 'diffusion' && p.fabric !== 'net') ? solid(m) : loose(m)), own);
  }

  /** A light meter in the air with its readout over it. */
  private lightMeter(m: Meter3D, root: TransformNode, add: (m: Mesh) => void) {
    const node = this.nodeAt(m.id, W(m.pos, m.heightCm), rad(m.rotationDeg), root);
    this.place(m.id, 'light-meter', this.model('light-meter', lightMeter), node, add);
    const card = this.nodeAt(`${m.id}-card`, Vector3.Zero(), 0, root);
    const [w, h] = [1, (METER_CARD.h + CARD_TAIL) / METER_CARD.w];
    const mesh = new Mesh(`${m.id}-readout`, this.scene);
    const vd = new VertexData();
    // (Seen from its −z side, as the camera looks along +z.)
    vd.positions = [-w / 2, 0, 0, w / 2, 0, 0, w / 2, h, 0, -w / 2, h, 0];
    vd.normals = [0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1];
    vd.uvs = [0, 0, 1, 0, 1, 1, 0, 1];
    vd.indices = [0, 1, 2, 0, 2, 3];
    vd.applyToMesh(mesh);
    const tex = new DynamicTexture(`${m.id}-face`, { width: 624, height: Math.round(624 * h) }, this.scene, true);
    tex.hasAlpha = true;
    tex.anisotropicFilteringLevel = 8;
    // A lit screen: it shows as drawn, however bright the scene or the exposure is.
    const mat = new PBRMaterial(`${m.id}-screen`, this.scene);
    mat.unlit = true;
    mat.albedoTexture = tex;
    mat.useAlphaFromAlbedoTexture = true;
    mat.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHABLEND;
    mat.backFaceCulling = false;
    mat.imageProcessingConfiguration = new ImageProcessingConfiguration();
    mat.onDisposeObservable.addOnce(() => tex.dispose());
    this.piece!.mats.push(mat);
    mesh.material = mat;
    add(mesh);
    mesh.parent = card;
    mesh.receiveShadows = false;
    let said = '';
    const say = (f: Meter3D['face']) => {
      const now = JSON.stringify(f);
      if (now === said) return;
      said = now;
      drawMeterCard(tex.getContext() as unknown as CanvasRenderingContext2D, f);
      tex.update(true);
    };
    this.piece!.hover = { node, card, say };
  }

  /** Meters at the height they're at now, with what they read now. */
  private hang(d: Scene3D) {
    for (const m of d.meters ?? []) {
      const h = this.pieces.get(`meter ${m.id}`)?.hover;
      if (!h) continue;
      h.node.position.y = m.heightCm / 100;
      h.say(m.face);
    }
  }

  /** Readouts turn to the camera, and stay large enough to read from afar. */
  private faceCards() {
    let first = true;
    for (const p of this.pieces.values()) {
      if (!p.hover) continue;
      const { node, card } = p.hover;
      if (first) this.camera.computeWorldMatrix();
      first = false;
      const over = (p.look ? Number(p.look) : 12) / 100;
      card.position.copyFrom(node.position);
      card.position.y += over;
      const at = p.root.position.add(Vector3.TransformCoordinates(card.position, Matrix.RotationY(p.root.rotation.y)));
      const { x, y } = this.camera.rotation;
      card.rotation.set(x, y - p.root.rotation.y, 0);
      const ahead = Math.max(0.1, Vector3.Dot(at.subtract(this.camera.position), this.camera.getForwardRay(1).direction));
      const page = this.engine.getRenderWidth() / (this.sharpest() * this.sharp);
      const wide = 2 * ahead * Math.tan(this.camera.fov / 2);
      card.scaling.setAll(Math.min(wide * 0.34, Math.max(CARD_M, (wide * CARD_PX) / Math.max(1, page))));
    }
  }

  private depthMaterial(name: string) {
    const m = new ShaderMaterial(name, this.scene, { vertex: 'lfpdDepth', fragment: 'lfpdDepth' }, { attributes: ['position'], uniforms: ['world', 'vp', 'eye', 'far'] });
    m.backFaceCulling = false;
    // Distance is packed into all four channels: never blend it, not even for hair.
    m.transparencyMode = PBRMaterial.PBRMATERIAL_OPAQUE;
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
    // The tint on what's picked is for the eye: in here it would count as distance, and a lamp's
    // glow would show through its own housing.
    rtt.enableOutlineRendering = false;
    return rtt;
  }

  /** Haze strength, 0–1. */
  setHaze(h: number) {
    this.haze = Math.max(0, Math.min(1, h));
    this.dirty = true;
  }

  private falseColor = false;
  /** Shows how far every tone is over or under middle grey instead of the picture. */
  setFalseColor(on: boolean) {
    if (on === this.falseColor) return;
    this.falseColor = on;
    this.dirty = true;
  }

  resize() {
    this.engine.resize();
    this.camDepth.resize(this.hazeSize());
    // A bigger picture may want its people finer.
    if (this.desc && this.regrain()) this.update(this.desc);
    this.dirty = true;
  }

  /** Shows the scene; when only the exposure changed, nothing is rebuilt. */
  show(d: Scene3D) {
    this.planned = d;
    if (this.flown) d = { ...d, camera: { ...d.camera, ...this.flown } };
    // Everything but the cameras: where they are and look is quick to change.
    const plan = JSON.stringify({ ...d, settings: undefined, keyLux: undefined, camera: undefined, props: d.props.map((p) => (p.model === 'camera' ? { ...p, pos: undefined, rotationDeg: undefined } : p)) });
    if (plan !== this.plan || !this.desc) {
      this.plan = plan;
      if (!this.desc) return this.update(d);
      this.movedAt = performance.now();
      this.slide(d);
      return takeTurn(this, () => this.update(d));
    }
    // Still waiting for its turn with an older plan that's now the newest again.
    if (isWaiting(this)) return takeTurn(this, () => this.update(d));
    this.desc = d;
    let moved = false;
    for (const p of d.props) if (this.standCamera(p)) moved = true;
    // Another camera in the picture casts a shadow; this one moving changes none.
    if (moved) this.staleShadows(true);
    this.expose(d);
    const own = JSON.stringify([d.camera, d.settings]);
    if (own === this.own && !moved) {
      // Nothing new to see.
    } else if (own !== this.own) {
      if (this.stood && JSON.stringify(d.camera) !== this.stood) this.movedAt = performance.now();
      this.stood = JSON.stringify(d.camera);
      this.own = own;
      this.placeCamera(d);
      this.dirty = true;
    } else {
      // Only another camera moved: ten pictures a second will do, so the one being flown stays smooth.
      this.soon ??= setTimeout(() => {
        this.soon = undefined;
        this.dirty = true;
      }, 100);
    }
    // How finely people are sculpted follows once the camera rests.
    clearTimeout(this.later);
    this.later = undefined;
    if (this.regrain())
      this.later = setTimeout(() => {
        this.later = undefined;
        if (this.desc) this.update(this.desc);
      }, 250);
  }
  private plan = '';
  /** The other cameras in the picture. */
  private cameraNodes = new Map<string, TransformNode>();
  private own = '';
  private stood = '';
  private soon: ReturnType<typeof setTimeout> | undefined;
  private later: ReturnType<typeof setTimeout> | undefined;

  /** Someone takes up more or less of the picture than they were sculpted for. */
  private regrain(): boolean {
    return !!this.desc?.people.some((p) => this.lastLook.get(p.id)?.look.grain !== this.grain(p));
  }

  /** Some of the shadow maps have to be drawn again. */
  private stale = true;
  /** All the lights' shadow maps have to be drawn again, or are up to date and kept as they are. */
  private staleShadows(stale: boolean) {
    this.stale = stale;
    for (const e of this.lights.values()) {
      const map = e.shadow?.getShadowMap();
      if (map) redraw(map, stale);
    }
    for (const b of this.beams) redraw(b.rtt, stale);
  }

  /** The light the picture is exposed for and the light metered, lux, as they show right now. */
  private meter: { lux: number; key: number } | null = null;
  private followed = 0;

  /**
   * Auto exposure glides to a new reading (someone comes into frame, a light swings past) instead
   * of jumping to it, as a camera's does. True while it's on its way.
   */
  private follow(): boolean {
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.followed) / 1000);
    this.followed = now;
    const [m, d] = [this.meter, this.desc];
    if (!m || !d || !this.gliding()) return false;
    const k = 1 - Math.exp(-dt / METER_S);
    const toward = (v: number, end: number) => (Math.abs(Math.log2(end / v)) < 0.01 ? end : v * (end / v) ** k);
    this.meter = { lux: toward(m.lux, luxOf(d.settings)), key: toward(m.key, d.keyLux) };
    this.showExposure(d);
    return true;
  }
  private gliding = () => !!this.meter && !!this.desc && (this.meter.lux !== luxOf(this.desc.settings) || this.meter.key !== this.desc.keyLux);

  /** Straight to the exposure it's gliding to, for a picture to keep. */
  private arrive() {
    if (!this.desc || !this.gliding()) return;
    this.meter = null;
    this.expose(this.desc);
  }

  /** The picture as bright as the camera's iris, ISO and shutter make it. */
  private expose(d: Scene3D) {
    // Set by hand, it's there at once.
    this.meter = { lux: this.meter && d.settings.auto ? this.meter.lux : luxOf(d.settings), key: this.meter?.key ?? d.keyLux };
    this.showExposure(d);
  }

  private showExposure(d: Scene3D) {
    const { lux, key } = this.meter!;
    this.exposure = EXPOSURE_K / lux;
    setQuietly(this.scene.imageProcessingConfiguration, 'exposure', this.exposure);
    // The air brightens and darkens with the exposure; with no light on at all it's nearly black.
    const open = (key / lux) * (d.lights.length ? 1 : 0.005);
    const [r, g, b] = AIR.map((v) => (1 - (1 - v ** 2.2) ** open) ** (1 / 2.2));
    this.air = new Color3(r, g, b);
    this.scene.clearColor = new Color4(r, g, b, 1);
    // With no lights on the frame is nearly black: just a faint light from above, so the set
    // can still be made out.
    this.ambient.intensity = key * (d.lights.length ? 0.02 : 0.022);
    // Lamps' faces look as bright as ever, and dark gear never goes quite black, or a light seen
    // from behind would be a hole in the picture.
    for (const p of this.pieces.values()) p.tune?.();
    for (const [s, k] of [['shell', 0.05], ['metal', 0.06], ['black', 0.032], ['rubber', 0.03]] as const) {
      const m = this.stuff(s);
      if (!m.emissiveColor.r) m.emissiveColor = new Color3(k, k * 1.02, k * 1.08);
      setGlow(m, key / EXPOSURE_K);
    }
  }

  update(d: Scene3D) {
    if (this.flown) d = { ...d, camera: { ...d.camera, ...this.flown } };
    clearTimeout(this.later);
    this.later = undefined;
    this.desc = d;
    this.own = '';
    this.expose(d);
    const scene = this.scene;
    this.pending = false;
    const used = new Set<string>();
    // Only what changed is made again: while one thing is dragged, the rest stays as it is.
    const all3d = rigids(d);
    const keep = (name: string, make: (root: TransformNode) => void, key?: string) => {
      used.add(name);
      const r = all3d.get(name);
      const p = this.keep(name, key ?? r!.key, make, r?.at, r?.key);
      p.tune?.();
      return p;
    };
    /** `solid`: blocks light (casts shadows, shows in the depth maps). Fixtures and stands
     *  don't: a light sits inside its own head. */
    const add = (m: Mesh, receive = true, solid = true) => {
      m.parent = this.piece!.root;
      m.receiveShadows = receive;
      m.isPickable = false;
      if (solid) this.piece!.solids.push(m);
      return m;
    };
    const solid = (m: Mesh) => void add(m);
    // Casts no shadow, but haze behind it is hidden by it like by anything else (bar a see-through gel).
    const loose = (m: Mesh) => {
      add(m, true, false);
      if ((m.material?.alpha ?? 1) === 1) this.piece!.looks.push(m);
    };
    d.solids.forEach((s, k) => {
      if (s.unseen) return;
      // (A wall is several solids with one name.)
      keep(`solid ${s.id} ${k}`, (root) => {
        if (s.model && this.prop(s.id, s.model, PROP_TOP[s.model.id] ?? s.h1 - s.h0, root, solid, s.h0)) return;
        const m = prism(s.id, s.points, s.h0, s.h1, scene, s.cuts);
        m.material = s.kind === 'mirror' ? this.mat('#dfe6ee', 0.08, 1) : s.kind === 'wall' ? this.paint(s.color) : this.mat(s.color, s.kind === 'board' ? 0.95 : 0.85);
        add(m);
      });
    });
    d.rugs.forEach((r, k) => {
      const w = Math.round(r.w);
      const l = Math.round(r.d);
      keep(`rug ${r.id}`, (root) => this.rug(r, w, l, 1.2 + k * 0.4, root, loose));
    });
    for (const b of d.backdrops) keep(`backdrop ${b.id}`, (root) => this.backdrop(b, root, solid, loose));
    // On the move, what would only look slightly different isn't made again: that follows at rest.
    const moving = performance.now() - this.movedAt < 250;
    let unfinished = false;
    for (const p of d.people) {
      const st = p.seated;
      const name = `person ${p.id}`;
      const look = all3d.get(name)!.key;
      const had = this.pieces.get(name);
      const best = this.grain(p);
      const there = !!sculpted(this.lookAt(p, best));
      const grain = had?.key && had.look === look && had.grain && moving && !(there && best < had.grain) ? had.grain : best;
      unfinished ||= grain !== best;
      const cast = !this.q.coarse && !!sculpted(this.lookAt(p, FINE));
      keep(name, (root) => this.person(p, add, root), `${look} ${grain} ${cast}`).grain = grain;
      if (st?.own)
        keep(`seat ${p.id}`, (root) => {
          // A chair of their own, set back so they sit on it.
          const r = p.rotationDeg;
          const pos = { x: p.pos.x - Math.sin(rad(r)) * 6, y: p.pos.y + Math.cos(rad(r)) * 6 };
          this.prop(`${p.id}-seat`, { id: st.model, pos, rotationDeg: r, w: 46, d: 46 }, PROP_TOP[st.model] ?? st.seatCm, root, solid);
        });
    }
    let camerasAt = '';
    for (const p of d.props) {
      // Cameras are moved, not made again (see `show`).
      const cam = p.model === 'camera';
      keep(`gear ${p.id}`, (root) => this.gear(p, root, solid, loose), cam ? JSON.stringify({ ...p, pos: 0, rotationDeg: 0 }) : undefined);
      const node = cam && this.cameraNodes.get(p.id);
      if (!node) continue;
      node.position = W(p.pos, p.h0);
      node.rotation.y = rad(p.rotationDeg);
      camerasAt += JSON.stringify([p.pos, p.rotationDeg]);
    }

    for (const m of d.meters ?? []) keep(`meter ${m.id}`, (root) => this.lightMeter(m, root, loose));
    this.hang(d);

    this.stopWaiting?.();
    const near = [...d.people].sort((a, b) => this.away(a) - this.away(b)).slice(0, AHEAD);
    const more = sculptAhead(near.map((p) => this.lookAt(p, FINE)));
    this.stopWaiting = this.pending || more ? whenSculpted(() => this.desc && this.update(this.desc)) : null;

    // Lights: the strongest ones (as seen from the subject's side) get shaded, the strongest of those cast shadows.
    const ranked = [...d.lights].sort((a, b) => b.candela - a.candela).slice(0, this.q.maxLights - 1);
    const lit = new Set(ranked.map((l) => l.id));
    for (const [id, e] of this.lights) if (!lit.has(id)) this.dropLight(id, e);
    ranked.forEach((l, k) => {
      const e = this.lightFor(l, k < this.q.shadowLights);
      const c = new Color3(l.rgb[0] / 255, l.rgb[1] / 255, l.rgb[2] / 255);
      // The fixture itself, its face bright, but not so bright that a coloured light burns to white.
      if (l.body) {
        const name = `light ${l.id}`;
        const { key, tilt } = all3d.get(name)!;
        const had = this.pieces.get(name);
        const as = moving && had?.look === key && Math.abs(had.tilt! - tilt!) < 40 ? had.tilt! : tilt!;
        unfinished ||= as !== tilt;
        keep(name, (root) => this.fixture(l, l.body!, () => ({ c, k: (1.8 * this.meter!.key) / EXPOSURE_K }), root, loose), `${key} ${as}`).tilt = as;
      }
      e.light.position = W(l.pos, l.heightCm);
      if (e.light instanceof SpotLight) e.light.direction = new Vector3(l.dir[0], l.dir[2], -l.dir[1]);
      e.light.diffuse = c;
      e.light.specular = c;
      e.light.intensity = l.candela;
      if (e.shadow?.useContactHardeningShadow && e.light instanceof SpotLight) e.shadow.contactHardeningLightSizeUVRatio = lightSpread(l.sizeCm, e.light.angle);
    });

    let masks = 0;
    ranked.forEach((l) => {
      const e = this.lights.get(l.id);
      if (e) this.maskFor(e, l, !!l.edges && masks++ < MAX_DOOR_MASKS);
    });

    // What's gone from the plan goes, and the shapes nothing uses any more.
    for (const [name, p] of this.pieces) if (!used.has(name)) this.drop(name, p);
    for (const id of this.cameraNodes.keys()) if (!used.has(`gear ${id}`)) this.cameraNodes.delete(id);
    const all = [...this.pieces.values()];
    const shapes = new Set(all.flatMap((p) => [...p.shapes]));
    for (const [key, m] of this.masters)
      if (!shapes.has(key)) {
        m.dispose();
        this.masters.delete(key);
      }

    // Everything solid casts shadows and shows in the depth maps. A light's map is only drawn
    // again when something solid or the light itself changed.
    const solids = all.flatMap((p) => p.solids);
    const casts = all.filter((p) => p.solids.length).map((p) => (p.key ? p.key + JSON.stringify(p.now) : Math.random())).join('|') + camerasAt;
    for (const l of ranked) {
      const e = this.lights.get(l.id)!;
      const map = e.shadow?.getShadowMap();
      if (!map) continue;
      const now = `${casts}|${JSON.stringify([l.pos, l.heightCm, l.dir, l.coneDeg])}`;
      if (e.drawn !== now) map.renderList = [...solids];
      if (e.drawn !== now || !this.ready) this.stale = redraw(map, true);
      e.drawn = now;
    }
    // From the camera people have to be exactly as seen, or the haze would leave an outline.
    const seen: Mesh[] = [this.ground, ...solids.filter((m) => m.layerMask), ...all.flatMap((p) => [...p.skins, ...p.looks])];
    this.camDepth.renderList = seen;
    for (const m of seen) this.camDepth.setMaterialForRendering(m, this.camDepthMat);

    this.buildBeams(ranked.slice(0, Math.min(this.q.hazeLights, MAX_HAZE_LIGHTS)), solids, casts);
    this.showMarks(true);
    this.placeCamera(d);
    this.dirty = true;
    if (unfinished)
      this.later = setTimeout(() => {
        this.later = undefined;
        if (this.desc) this.update(this.desc);
      }, 300);
  }

  /** Cuts a light's beam where its barn doors are. */
  private maskFor(e: LightEntry, l: Light3D, allowed: boolean) {
    if (!(e.light instanceof SpotLight)) return;
    const s = e.light;
    const key = l.edges && allowed ? JSON.stringify([l.edges, l.coneDeg]) : '';
    if ((e.mask?.key ?? '') !== key) {
      e.mask?.texture.dispose();
      e.mask = undefined;
      if (key) {
        const N = 128;
        const wide = Math.tan(s.angle / 2);
        const at = (deg: number) => (deg >= l.coneDeg / 2 - 0.01 ? 9 : Math.tan(rad(deg)) / wide);
        const [up, right, down, left] = [at(l.edges!.up), at(l.edges!.right), at(l.edges!.down), at(l.edges!.left)];
        // Softer edges from a bigger face.
        const soft = 0.02 + 0.12 * softness(l);
        const past = (edge: number, x: number) => Math.min(1, Math.max(0, (edge - x) / soft + 0.5));
        const shut = l.edges!.up + l.edges!.down < 1 || l.edges!.left + l.edges!.right < 1;
        const px = new Uint8Array(N * N * 4);
        for (let j = 0; j < N; j++)
          for (let i = 0; i < N; i++) {
            const x = ((i + 0.5) / N) * 2 - 1;
            const y = ((j + 0.5) / N) * 2 - 1;
            const v = shut ? 0 : past(up, y) * past(down, -y) * past(right, x) * past(left, -x);
            px.fill(Math.round(255 * v ** (1 / 2.2)), (j * N + i) * 4, (j * N + i) * 4 + 3);
            px[(j * N + i) * 4 + 3] = 255;
          }
        const texture = RawTexture.CreateRGBATexture(px, N, N, this.scene, false, false, Texture.BILINEAR_SAMPLINGMODE);
        texture.wrapU = texture.wrapV = Texture.CLAMP_ADDRESSMODE;
        e.mask = { key, texture };
      }
      s.projectionTexture = e.mask?.texture ?? null;
    }
    if (e.mask) {
      s.projectionTextureUpDirection = lightUp(s.direction);
      s.projectionTextureProjectionLightMatrix = Matrix.PerspectiveFovLH(s.angle, 1, 0.01, 100);
    }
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
    // Nearer than this and the slack at a few metres is wide enough for light to leak through a nose.
    light.shadowMinZ = SHADOW_NEAR;
    light.shadowMaxZ = SHADOW_FAR;
    let shadow: ShadowGenerator | undefined;
    if (shadows && (spot || this.q.softShadows)) {
      shadow = new ShadowGenerator(this.q.shadowMap, light);
      // (No tint on what's picked in here either: see depthTarget.)
      shadow.getShadowMap()!.enableOutlineRendering = false;
      shadow.bias = 0.002;
      // Small: this shrinks what casts the shadow, and light would leak round a nose or an eyelid.
      shadow.normalBias = 0.03;
      if (grade === 'hard' || (spot && this.q.crispShadows)) {
        // Hard light: crisp shadow edges.
        shadow.usePercentageCloserFiltering = true;
        shadow.filteringQuality = ShadowGenerator.QUALITY_HIGH;
      } else if (spot) {
        // Big sources: the shadow is sharp where it touches and softens with distance (PCSS),
        // more so the bigger the source.
        shadow.useContactHardeningShadow = true;
        shadow.filteringQuality = this.q.softShadows ? ShadowGenerator.QUALITY_MEDIUM : ShadowGenerator.QUALITY_LOW;
      } else {
        // All round (a bulb): a blurred shadow map, wider for softer light.
        shadow.useBlurCloseExponentialShadowMap = true;
        shadow.blurKernel = Math.round(5 + soft * 17);
        shadow.depthScale = 300;
      }
    }
    const e = { light, shadow, key };
    this.lights.set(l.id, e);
    return e;
  }

  private dropLight(id: string, e: LightEntry) {
    e.shadow?.dispose();
    e.mask?.texture.dispose();
    e.light.dispose();
    this.lights.delete(id);
  }

  /** Depth maps from the brightest beams, for their shadows in the haze. */
  private buildBeams(lights: Light3D[], solids: Mesh[], casts: string) {
    for (const b of this.beams.splice(lights.length)) {
      this.scene.customRenderTargets.splice(this.scene.customRenderTargets.indexOf(b.rtt), 1);
      b.rtt.dispose();
      b.mat.dispose();
    }
    lights.forEach((l, k) => {
      const pos = W(l.pos, l.heightCm);
      const spot = l.coneDeg < 300;
      const dir = spot ? new Vector3(l.dir[0], l.dir[2], -l.dir[1]).normalize() : new Vector3(0, -1, 0);
      const fov = rad(Math.min(170, l.coneDeg * 1.4));
      const vp = Matrix.LookAtLH(pos, pos.add(dir), lightUp(dir)).multiply(Matrix.PerspectiveFovLH(fov, 1, 0.05, 40));
      const b = (this.beams[k] ??= { rtt: this.depthTarget(`beamDepthRT${k}`, this.q.depthMap), mat: this.depthMaterial(`beamDepth${k}`), vp, light: l, pos, dir, far: 40, drawn: '' });
      const now = `${casts}|${JSON.stringify([l.pos, l.heightCm, l.dir, l.coneDeg])}`;
      if (b.drawn !== now) {
        b.mat.setMatrix('vp', vp);
        b.mat.setVector3('eye', pos);
        b.mat.setFloat('far', 40);
        b.rtt.renderList = [...solids];
        for (const m of solids) b.rtt.setMaterialForRendering(m, b.mat);
      }
      if (b.drawn !== now || !this.ready) this.stale = redraw(b.rtt, true);
      Object.assign(b, { vp, light: l, pos, dir, drawn: now });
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
    this.placeFloor();
    this.camera.fov = rad(c.hfovDeg);
    const aspect = this.engine.getRenderWidth() / Math.max(1, this.engine.getRenderHeight());
    const vfov = 2 * Math.atan(Math.tan(rad(c.hfovDeg) / 2) / aspect);
    const vp = Matrix.LookAtLH(pos, pos.add(fwd), Vector3.Up()).multiply(Matrix.PerspectiveFovLH(vfov, aspect, 0.05, FAR));
    this.camDepthMat.setMatrix('vp', vp);
    this.camDepthMat.setVector3('eye', pos);
    this.camDepthMat.setFloat('far', FAR);
    this.camVP = vp;
    this.faceCards();
    this.camSees = Frustum.GetPlanes(vp);
  }

  private camVP = Matrix.Identity();
  /** The edges of what's in the picture. */
  private camSees = Frustum.GetPlanes(Matrix.Identity());

  private applyHaze(e: Effect) {
    const d = this.desc;
    const beams = this.haze > 0 && d ? this.beams : [];
    e.setTexture('camDepth', this.camDepth);
    e.setMatrix('invViewProj', Matrix.Invert(this.camVP));
    e.setVector3('camPos', this.camera.position);
    e.setFloat('camFar', FAR);
    e.setInt('count', beams.length);
    e.setFloat('density', this.haze * HAZE_PER_M);
    // (A few less while things move: the eye can't tell then.)
    e.setFloat('steps', this.moving ? this.q.hazeSteps * 0.6 : this.q.hazeSteps);
    e.setFloat('exposure', this.exposure * HAZE_GAIN);
    const lp: number[] = [];
    const ldir: number[] = [];
    const lcol: number[] = [];
    const lcone: number[] = [];
    const lfar: number[] = [];
    const lsh: number[] = [];
    const ldoor: number[] = [];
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
      // Where the doors cut the beam, in its depth map's picture (which reaches a bit past the beam).
      const wide = l ? Math.tan(rad(Math.min(170, l.coneDeg * 1.4)) / 2) : 1;
      const edge = (deg: number | undefined) => (deg == null || deg >= l!.coneDeg / 2 - 0.01 ? 9 : Math.tan(rad(deg)) / wide);
      ldoor.push(edge(l?.edges?.up), edge(l?.edges?.right), edge(l?.edges?.down), edge(l?.edges?.left));
      (b?.vp ?? Matrix.Identity()).copyToArray(lvp, k * 16);
      e.setTexture(`ld${k}`, (b ?? this.beams[0])?.rtt ?? this.camDepth);
    }
    e.setArray3('lp', lp);
    e.setArray3('ldir', ldir);
    e.setArray3('lcol', lcol);
    e.setArray2('lcone', lcone);
    e.setFloatArray('lfar', lfar);
    e.setFloatArray('lshadow', lsh);
    e.setArray4('ldoor', ldoor);
    e.setMatrices('lvp', lvp);
  }

  /** The picture as a PNG data URL (for saving the camera's view). */
  snapshot(): string {
    this.arrive();
    this.rest();
    this.showMarks(false);
    this.scene.render();
    const url = this.canvas.toDataURL('image/png');
    this.showMarks(true);
    this.dirty = true;
    return url;
  }

  /** The scene is loaded and what's shown is up to date. */
  get settled(): boolean {
    return !!this.desc && !isWaiting(this) && !this.later && !this.soon && !this.pending && !this.dirty && !this.glided && !this.gliding() && this.sharp === 1 && !this.moving && this.scene.isReady();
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
    this.arrive();
    this.rest();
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
    leave(this);
    this.sight?.disconnect();
    clearTimeout(this.later);
    clearTimeout(this.soon);
    clearTimeout(this.landing);
    this.stopWaiting?.();
    this.engine.stopRenderLoop();
    this.scene.dispose();
    this.engine.dispose();
  }
}

const stale = new WeakMap<RenderTargetTexture, boolean>();
/** Draws a map anew with every picture, or keeps it. (Babylon's own way to keep one draws it once more first.) */
function redraw(map: RenderTargetTexture, again: boolean): boolean {
  if (!stale.has(map)) map._shouldRender = () => stale.get(map)!;
  stale.set(map, again);
  return again;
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

/** An upright prism over a convex footprint (plan cm), from h0 to h1 cm, with flat faces. */
/** Several parts as one shape for casting shadows, drawn in by a few millimetres. */
/** A flat box on the floor: a picture over its top, the sides taking on the colour of its rim. */
function slab(w: number, h: number, d: number): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const quad = (pts: [number, number, number][], n: [number, number, number]) => {
    const at = positions.length / 3;
    for (const [x, y, z] of pts) {
      positions.push(x, y, z);
      normals.push(...n);
      uvs.push(x / w + 0.5, 0.5 - z / d);
    }
    indices.push(at, at + 2, at + 1, at, at + 3, at + 2);
  };
  const [x, z] = [w / 2, d / 2];
  quad([[-x, h, -z], [-x, h, z], [x, h, z], [x, h, -z]], [0, 1, 0]);
  quad([[-x, 0, -z], [-x, h, -z], [x, h, -z], [x, 0, -z]], [0, 0, -1]);
  quad([[x, 0, z], [x, h, z], [-x, h, z], [-x, 0, z]], [0, 0, 1]);
  quad([[x, 0, -z], [x, h, -z], [x, h, z], [x, 0, z]], [1, 0, 0]);
  quad([[-x, 0, z], [-x, h, z], [-x, h, -z], [-x, 0, -z]], [-1, 0, 0]);
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}

/**
 * A backdrop's paper, cm in, metres out: round the roll on the bar, down behind it, and in a curve out
 * over the floor (towards -z). Its picture repeats every `cw` × `ch` cm from the top left as seen.
 */
function paper(w: number, h: number, sweep: number, cw: number, ch: number): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const R = ROLL_CM;
  /** A strip across the width through points [y, z, normal y, normal z, how far along the paper]. */
  const strip = (pts: [number, number, number, number, number][], back: boolean) => {
    const from = positions.length / 3;
    for (const [y, z, ny, nz, s] of pts)
      for (const x of [-w / 2, w / 2]) {
        const out = back ? -0.15 : 0;
        positions.push(x / 100, (y + ny * out) / 100, (z + nz * out) / 100);
        normals.push(0, back ? -ny : ny, back ? -nz : nz);
        uvs.push((x + w / 2) / cw, s / ch);
      }
    for (let k = 0; k + 1 < pts.length; k++) {
      const a = from + k * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const roll: [number, number, number, number, number][] = [];
  for (let k = 0; k <= 32; k++) {
    const a = (k / 32) * 2 * Math.PI;
    roll.push([h + R * Math.cos(a), -R * Math.sin(a), Math.cos(a), -Math.sin(a), (a * R) % ch]);
  }
  strip(roll, false);
  // Its ends.
  for (const side of [-1, 1]) {
    const c = positions.length / 3;
    positions.push((side * w) / 200, h / 100, 0);
    normals.push(side, 0, 0);
    uvs.push(0, 0);
    for (let k = 0; k <= 32; k++) {
      const a = (k / 32) * 2 * Math.PI;
      positions.push((side * w) / 200, (h + R * Math.cos(a)) / 100, (-R * Math.sin(a)) / 100);
      normals.push(side, 0, 0);
      uvs.push(0, 0);
      if (k) indices.push(c, c + k, c + k + 1);
    }
  }
  const low = 0.5;
  const r = Math.min(45, sweep);
  const sheet: [number, number, number, number, number][] = [[h, R, 0, -1, 0]];
  if (r < 1) sheet.push([low, R, 0, -1, h]);
  else {
    for (let k = 0; k <= 14; k++) {
      const a = ((k / 14) * Math.PI) / 2;
      sheet.push([low + r - r * Math.sin(a), R - r + r * Math.cos(a), Math.sin(a), -Math.cos(a), h - r + r * a]);
    }
    if (sweep > r) sheet.push([low, R - sweep, 1, 0, h - r + (r * Math.PI) / 2 + sweep - r]);
  }
  strip(sheet, false);
  strip(sheet, true);
  outward(positions, normals, indices);
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) };
}

function caster(parts: Part[]): Geometry {
  const use = parts.filter((q) => q.kind !== 'eye');
  const count = use.reduce((a, q) => a + q.geometry.positions.length, 0);
  const positions = new Float32Array(count);
  const normals = new Float32Array(count);
  const indices = new Uint32Array(use.reduce((a, q) => a + q.geometry.indices.length, 0));
  let v = 0;
  let t = 0;
  for (const { geometry: g, kind } of use) {
    const base = v / 3;
    // Light gets some way into hair.
    const inset = kind === 'hair' ? 0.006 : 0.003;
    for (let k = 0; k < g.positions.length; k++) positions[v + k] = g.positions[k]! - g.normals[k]! * inset;
    normals.set(g.normals, v);
    for (let k = 0; k < g.indices.length; k++) indices[t + k] = base + g.indices[k]!;
    v += g.positions.length;
    t += g.indices.length;
  }
  return { positions, normals, indices };
}

/** The engine draws a triangle from the side it runs clockwise on: that has to be the outside. */
function outward(positions: number[], normals: number[], indices: number[]) {
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => Vector3.FromArray(positions, indices[t + k]! * 3)) as [Vector3, Vector3, Vector3];
    if (Vector3.Dot(Vector3.Cross(b.subtract(a), c.subtract(a)), Vector3.FromArray(normals, indices[t]! * 3)) > 0) [indices[t + 1], indices[t + 2]] = [indices[t + 2]!, indices[t + 1]!];
  }
}

function prism(name: string, pts: Vec2[], h0: number, h1: number, scene: Scene, cuts: Solid['cuts'] = []): Mesh {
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
    const cut = cuts.find((c) => c.side === k);
    const [lo, hi] = cut ? [cut.h0 / 100, cut.h1 / 100] : [y0, y1];
    quad(new Vector3(a.x, lo, a.z), new Vector3(b.x, lo, b.z), new Vector3(b.x, hi, b.z), new Vector3(a.x, hi, a.z), n);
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
  outward(positions, normals, indices);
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
