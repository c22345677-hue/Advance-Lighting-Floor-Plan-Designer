/**
 * Soft shadows as wide as they'd really be. Babylon's own look for what's in the way at a few points
 * spread evenly over an area that can be far wider than a head, so all of them can miss it and the
 * far side of a face comes out lit; and their edges don't soften with the light's real size. Here
 * the edge comes from the size of the light and the distances to what's in the way and what's
 * shaded, and the points searched crowd towards the middle, the first right on it.
 */
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import '@babylonjs/core/Shaders/ShadersInclude/shadowsFragmentFunctions';
import '@babylonjs/core/Shaders/ShadersInclude/lightFragment';

/** The stretch shadows are drawn over, metres from the light. */
export const SHADOW_NEAR = 0.2;
export const SHADOW_FAR = 40;

/** What the engine is told is the light's size: half its width across a picture 1 m from it. */
export const lightSpread = (sizeCm: number, coneRad: number) => sizeCm / 100 / (4 * Math.tan(coneRad / 2));

const metres = (depth: string) => `(${depth}*${(SHADOW_NEAR + SHADOW_FAR).toFixed(2)}+${SHADOW_NEAR.toFixed(2)})`;
const HEAD = /^float computeShadowWithPCSS\([^{]*\)\s*(?=\{)/;
/**
 * The search and the blur both look at points on a spiral, each a golden angle on from the last:
 * spread so evenly that they need no random turn from pixel to pixel, which would show as grain.
 * Everything found counts by how much of it is there (the comparison is blended between the map's
 * dots), and one or two finds fade in, so thin things don't flicker in and out as blocks. The blur
 * never goes wider than was searched: there the shadow would end in a hard, jagged step.
 */
const BODY = `{
vec3 clipSpace=vPositionFromLight.xyz/vPositionFromLight.w;
vec3 uvDepth=vec3(0.5*clipSpace.xyz+vec3(0.5));
uvDepth.z=ZINCLIP;
if (depthMetric<0.0 || depthMetric>1.0 || uvDepth.x<0. || uvDepth.x>1.0 || uvDepth.y<0. || uvDepth.y>1.0) {return 1.0;}
const mat2 golden=mat2(-0.7373688,0.6754903,-0.6754903,-0.7373688);
float here=1.0/${metres('depthMetric')};
float size=lightSizeUV*shadowMapSizeInverse;
float reach=clamp(size*here,3.0*shadowMapSizeInverse,0.05);
vec2 spiral=vec2(1.0,0.0);
float found=0.0;
float sum=0.0;
float sure=0.0;
for (int i=0; i<searchTapCount; i ++) {
vec2 at=uvDepth.xy+(float(i)/float(searchTapCount))*reach*spiral;
float hides=1.0-TEXTUREFUNC(shadowSampler,vec3(at,uvDepth.z),0.);
if (hides>0.0) {
found+=hides;
float depth=TEXTUREFUNC(depthSampler,at,0.).r;
if (depth<depthMetric) {sum+=hides*depth;sure+=hides;}
}
spiral=golden*spiral;
}
if (found<=0.0) {return 1.0;}
if (found>=float(searchTapCount)-0.01) {return computeFallOff(darkness,clipSpace.xy,frustumEdgeFalloff);}
float wide=2.5*shadowMapSizeInverse;
if (sure>0.0) {wide=clamp(size*(1.0/${metres('(sum/sure)')}-here),wide,reach);}
float shadow=0.0;
spiral=vec2(1.0,0.0);
for (int i=0; i<pcfTapCount; i++) {
shadow+=TEXTUREFUNC(shadowSampler,vec3(uvDepth.xy+sqrt((float(i)+0.5)/float(pcfTapCount))*wide*spiral,uvDepth.z),0.);
spiral=golden*spiral;
}
shadow=mix(1.0,shadow/float(pcfTapCount),min(1.0,found*0.5));
return computeFallOff(mix(darkness,1.0,shadow),clipSpace.xy,frustumEdgeFalloff);
}
`;
/** How many points to search and to blur with: [the engine's, ours], for phones and for the rest. */
const PHONE = [',16,16,PoissonSamplers32', ',16,32,PoissonSamplers32'] as const;
const USUAL = [',16,32,PoissonSamplers32', ',32,48,PoissonSamplers32'] as const;

export function trueSoftShadows(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const src = store.shadowsFragmentFunctions ?? '';
  if (src.includes(BODY)) return true;
  // The plain version, not the one for cascades.
  const at = src.indexOf('float computeShadowWithPCSS(');
  const its = src.slice(Math.max(0, at));
  const head = its.match(HEAD)?.[0];
  const end = its.indexOf('#define inline');
  if (at < 0 || !head || end < 0 || !its.includes(PHONE[0]) || !its.includes(USUAL[0])) return false;
  store.shadowsFragmentFunctions = src.slice(0, at) + head + BODY + its.slice(end).replace(USUAL[0], USUAL[1]).replace(PHONE[0], PHONE[1]);
  return true;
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

/**
 * No shadow is worked out where it can't be seen: where the light doesn't reach anyway (surfaces
 * turned away from it, or outside its beam).
 */
export function skipShadows(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const light = store.lightFragment ?? '';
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
  return calls >= 6;
}
