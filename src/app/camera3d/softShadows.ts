/**
 * Soft shadows as wide as they'd really be. Babylon's own look for what's in the way at a few points
 * spread evenly over an area that can be far wider than a head, so all of them can miss it and the
 * far side of a face comes out lit; and their edges don't soften with the light's real size. Here
 * the edge comes from the size of the light and the distances to what's in the way and what's
 * shaded, and the points crowd towards the middle, the first right on it.
 */
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import '@babylonjs/core/Shaders/ShadersInclude/shadowsFragmentFunctions';
import '@babylonjs/core/Shaders/ShadersInclude/lightFragment';

/** The stretch shadows are drawn over, metres from the light. */
export const SHADOW_NEAR = 0.2;
export const SHADOW_FAR = 40;

/** What the engine is told is the light's size: half its width across a picture 1 m from it. */
export const lightSpread = (sizeCm: number, coneRad: number) => sizeCm / 100 / (4 * Math.tan(coneRad / 2));

const SEARCH = 'lightSizeUV*shadowMapSizeInverse*PoissonSamplers32[i].xy';
const RADIUS = 'float filterRadius=penumbraRatio*lightSizeUV*shadowMapSizeInverse;';
const metres = (depth: string) => `(${depth}*${(SHADOW_NEAR + SHADOW_FAR).toFixed(2)}+${SHADOW_NEAR.toFixed(2)})`;
const NEW_SEARCH = `(float(i)/float(searchTapCount))*min(0.06,lightSizeUV*shadowMapSizeInverse/${metres('depthMetric')})*PoissonSamplers32[i].xy`;
const NEW_RADIUS = `float filterRadius=clamp(lightSizeUV*shadowMapSizeInverse*(1.0/${metres('avgBlockerDepth')}-1.0/${metres('depthMetric')}),1.2*shadowMapSizeInverse,0.04);`;

export function trueSoftShadows(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const src = store.shadowsFragmentFunctions ?? '';
  if (src.includes(NEW_SEARCH) && src.includes(NEW_RADIUS)) return true;
  store.shadowsFragmentFunctions = src.replace(SEARCH, NEW_SEARCH).replace(RADIUS, NEW_RADIUS);
  return src.includes(SEARCH) && src.includes(RADIUS);
}

const SLIDE = 'info.diffuse*=computeProjectionTextureDiffuseLighting(projectionLightTexture{X},textureProjectionMatrix{X},vPositionW);';
const NEW_SLIDE = `vec3 slide{X}=computeProjectionTextureDiffuseLighting(projectionLightTexture{X},textureProjectionMatrix{X},vPositionW);
info.diffuse*=slide{X};
#ifdef SPECULARTERM
info.specular*=slide{X};
#endif`;

/** What barn doors cut out of a beam is dark all through: Babylon would still show its shine there. */
export function cutShine(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const src = store.lightFragment ?? '';
  if (src.includes(NEW_SLIDE)) return true;
  store.lightFragment = src.replace(SLIDE, NEW_SLIDE);
  return src.includes(SLIDE);
}

const SHADED = /^shadow=computeShadowWith(?:PCSS|PCF)\w+\(.*\);$/gm;
const FULL = /if \(numBlocker<1\.0\) \{return 1\.0;\}/g;
const CORE = 'if (numBlocker>=float(searchTapCount)) {return computeFallOff(darkness,clipSpace.xy,frustumEdgeFalloff);}';

/**
 * No shadow is worked out where it can't be seen: where the light doesn't reach anyway (surfaces
 * turned away from it, or outside its beam), and once it's plain that all of the light is blocked.
 */
export function skipShadows(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const light = store.lightFragment ?? '';
  const fns = store.shadowsFragmentFunctions ?? '';
  if (light.includes('reach{X}')) return true;
  const calls = light.match(SHADED)?.length ?? 0;
  store.lightFragment = light.replace(SHADED, (call) => `vec3 reach{X}=info.diffuse;
#ifdef SS_TRANSLUCENCY
reach{X}+=info.diffuseTransmission;
#endif
if (dot(reach{X},vec3(1.))<=1e-5*dot(diffuse{X}.rgb,vec3(1.))) {shadow=1.0;}
else {
${call}
}`);
  // The plain version, not the one for cascades (which has no such soft edges).
  const at = fns.indexOf('float computeShadowWithPCSS(');
  store.shadowsFragmentFunctions = fns.slice(0, at) + fns.slice(at).replace(FULL, (m) => `${m}\n${CORE}`);
  return calls >= 6 && at > 0 && store.shadowsFragmentFunctions.includes(CORE);
}
