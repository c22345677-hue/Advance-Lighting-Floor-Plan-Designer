/**
 * Babylon's soft shadows first look for what's in the way at a few points spread evenly over an
 * area as wide as the light. That can be far wider than a head, so all of them can miss it and the
 * far side of a face comes out lit. Here the points reach only as far as the blur itself can (about
 * a tenth, for things a few metres apart) and crowd towards the middle, the first right on it.
 */
import { ShaderStore } from '@babylonjs/core/Engines/shaderStore';
import '@babylonjs/core/Shaders/ShadersInclude/shadowsFragmentFunctions';

const SEARCH = 'lightSizeUV*shadowMapSizeInverse*PoissonSamplers32[i].xy';

export function steadySoftShadows(): boolean {
  const store = ShaderStore.IncludesShadersStore;
  const src = store.shadowsFragmentFunctions ?? '';
  const crowded = `(0.12*float(i)/float(searchTapCount))*${SEARCH}`;
  if (src.includes(crowded)) return true;
  store.shadowsFragmentFunctions = src.split(SEARCH).join(crowded);
  return src.includes(SEARCH);
}
