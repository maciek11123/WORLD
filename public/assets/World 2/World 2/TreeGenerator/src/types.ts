export interface TreeParams {
  species?: 'default' | 'pine' | 'windswept_pine' | 'birch' | 'bush';
  seed: number;
  height: number;
  treeHeight?: number;
  tipHeight?: number;
  totalHeight?: number;
  radius: number;
  gnarliness: number;
  rootFlare: number;
  branchSplits: number;
  branchLength: number;
  branchAngle: number;
  puffballCount: number;
  puffballSize: number;
  foliageFlattening: number;
  twistIntensity: number;
  jointFlaring: number;
  leafJitter: number;
  skyHolesDensity: number;
  highlightSaturation: number;
  shadowDepth: number;
  enableWind: boolean;
  polygonWeight: number;
  lodMultiplier: number;
  tierSpacing?: number;
}
