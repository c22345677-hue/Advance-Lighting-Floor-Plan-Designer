/**
 * Light from behind, through hair. Only the outer edge is thin enough to let it through, so that's
 * where it shows: a rim in the colour of the strands, while the hair in front stays dark.
 */
import { MaterialPluginBase } from '@babylonjs/core/Materials/materialPluginBase';
import type { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';

const ALL = String.raw`finalDiffuse\+=diffuseTransmissionBase;`;

export class HairGlow extends MaterialPluginBase {
  constructor(m: PBRMaterial) {
    super(m, 'HairGlow', 210);
    this._enable(true);
  }
  override getClassName() {
    return 'HairGlow';
  }
  override getCustomCode(shaderType: string) {
    if (shaderType !== 'fragment') return null;
    return { [`!${ALL}`]: 'float hairEdge=1.0-min(1.0,NdotV);finalDiffuse+=diffuseTransmissionBase*surfaceAlbedo.rgb*hairEdge*hairEdge*hairEdge;' };
  }
}
