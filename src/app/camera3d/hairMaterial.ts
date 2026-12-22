// Hair as a material: strands in shade and relief, a sheen that runs across them, and a hairline
// where single strands end instead of an edge.
import type { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { hairPicture, type HairPicture, type HairStyle } from './hair';

const pictures = new Map<boolean, HairPicture>();
/** The pictures on the graphics card, shared by every hair colour of a cut. */
const sent = new WeakMap<Scene, Map<string, RawTexture>>();

/** `color` (linear) is what light from behind turns into; the hair itself is coloured by its vertices. */
export function hairMaterial(scene: Scene, style: HairStyle, color: readonly [number, number, number]): PBRMaterial {
  const curls = style === 'curly' || style === 'buzz';
  let pic = pictures.get(curls);
  if (!pic) pictures.set(curls, (pic = hairPicture(curls)));
  const scale = style === 'buzz' ? 3 : 1;
  const all = sent.get(scene) ?? new Map<string, RawTexture>();
  sent.set(scene, all);
  const picture = (data: Uint8Array, name: string) => {
    const key = `${style} ${name}`;
    const had = all.get(key);
    if (had) return had;
    const t = RawTexture.CreateRGBATexture(data, pic.size, pic.size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    t.uScale = scale;
    // Curls are as wide as they are long.
    t.vScale = curls ? scale * 2 : 1;
    all.set(key, t);
    return t;
  };
  const m = new PBRMaterial(`hair-${style}`, scene);
  // What shines through is taken from what's reflected; this makes up for it.
  m.albedoColor = new Color3(1.35, 1.35, 1.35);
  m.albedoTexture = picture(pic.shade, 'shade');
  m.albedoTexture.hasAlpha = true;
  m.bumpTexture = picture(pic.relief, 'relief');
  m.bumpTexture.level = curls ? 0.8 : 0.6;
  m.transparencyMode = Material.MATERIAL_ALPHATEST;
  m.alphaCutOff = 0.4;
  m.metallic = 0;
  m.roughness = curls ? 0.8 : 0.56;
  m.metallicF0Factor = curls ? 0.3 : 0.6;
  m.enableSpecularAntiAliasing = true;
  m.environmentIntensity = 0;
  // Light from behind shines through the outer hair, warmer than the hair itself.
  m.subSurface.isTranslucencyEnabled = true;
  m.subSurface.translucencyIntensity = 0.3;
  m.subSurface.translucencyColor = new Color3(color[0] * 0.8 + 0.004, color[1] * 0.75 + 0.003, color[2] * 0.7 + 0.002);
  m.subSurface.minimumThickness = m.subSurface.maximumThickness = 0.5;
  if (!curls) {
    m.anisotropy.isEnabled = true;
    m.anisotropy.intensity = 0.6;
    m.anisotropy.direction.set(0, 1);
  }
  return m;
}
