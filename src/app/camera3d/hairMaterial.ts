// Hair as a material: strands in shade and relief, a sheen that runs across them, and a hairline
// where single strands end instead of an edge.
import type { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Material } from '@babylonjs/core/Materials/material';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { HairGlow } from './hairGlow';
import { hairPicture, type HairPicture, type HairStyle } from './hair';

const pictures = new Map<boolean, HairPicture>();

export function hairMaterial(scene: Scene, style: HairStyle): PBRMaterial {
  const curls = style === 'curly' || style === 'buzz';
  let pic = pictures.get(curls);
  if (!pic) pictures.set(curls, (pic = hairPicture(curls)));
  const scale = style === 'buzz' ? 3 : 1;
  const picture = (data: Uint8Array) => {
    const t = RawTexture.CreateRGBATexture(data, pic.size, pic.size, scene, true, false, Texture.TRILINEAR_SAMPLINGMODE);
    t.wrapU = t.wrapV = Texture.WRAP_ADDRESSMODE;
    t.anisotropicFilteringLevel = 8;
    t.uScale = scale;
    // Curls are as wide as they are long.
    t.vScale = curls ? scale * 2 : 1;
    return t;
  };
  const m = new PBRMaterial(`hair-${style}`, scene);
  m.albedoTexture = picture(pic.shade);
  m.albedoTexture.hasAlpha = true;
  m.bumpTexture = picture(pic.relief);
  m.bumpTexture.level = curls ? 0.8 : 0.6;
  m.transparencyMode = Material.MATERIAL_ALPHATEST;
  m.alphaCutOff = 0.4;
  m.metallic = 0;
  m.roughness = curls ? 0.8 : 0.56;
  m.metallicF0Factor = curls ? 0.3 : 0.6;
  m.enableSpecularAntiAliasing = true;
  m.environmentIntensity = 0;
  m.subSurface.isTranslucencyEnabled = true;
  m.subSurface.translucencyIntensity = 0.25;
  // What shines through is taken from what's reflected; this makes up for it.
  m.albedoColor = new Color3(1.3, 1.3, 1.3);
  m.subSurface.translucencyColor = new Color3(4, 3.6, 3.2);
  m.subSurface.minimumThickness = m.subSurface.maximumThickness = 0.5;
  new HairGlow(m);
  if (!curls) {
    m.anisotropy.isEnabled = true;
    m.anisotropy.intensity = 0.6;
    m.anisotropy.direction.set(0, 1);
  }
  return m;
}
