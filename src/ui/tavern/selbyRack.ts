import { OFFICIAL_COLOR_SPOTS } from '../../table/physics/constants';
import { FIXED_SHOT_PRESETS, type FixedShotPreset } from '../../table/presets/shotPresets';

// Each column is one difficulty. Keep the original racks and add two sets
// with the same pockets and blockers. Pick once, before a new match starts.
const sets = [
  [[.49,.36,.73,.25], [.325,.75,.69,.675], [.14,.83,.71,.72]],
  [[.60,.48,.83,.30],  [.43,.62,.81,.76],   [.18,.72,.82,.79]],
] as const;

export const rackCount = sets.length + 1;
export function chooseRack(previous?:number) {
  if (previous===undefined) return Math.floor(Math.random()*rackCount);
  return (previous+1+Math.floor(Math.random()*(rackCount-1)))%rackCount;
}

export function selbyRack(base:FixedShotPreset, attempt:number, variant:number) {
  if (!variant && (base.mode!=='selby_escape' || attempt<3)) return base;
  // The third miss shares the yellow blocker with the second, but must
  // keep the third red in place even when using the original set.
  const layout=sets[variant-1]?.[attempt-1];
  const {x,y}=layout ? {x:layout[2],y:layout[3]} : FIXED_SHOT_PRESETS.selby_fin_3.redsNorm[0];
  const blocker=attempt===1?OFFICIAL_COLOR_SPOTS.brown:OFFICIAL_COLOR_SPOTS.yellow;
  // Extend the red-to-blocker line past the colour. This keeps the direct
  // path closed and leaves the intended single-cushion escape available.
  const cueBallNorm=base.mode==='selby_escape' ? {
    x:blocker.x+(blocker.x-x)*.082,
    y:blocker.y+(blocker.y-y)*.082,
  } : {x:layout[0],y:layout[1]};
  return {...base,cueBallNorm,redsNorm:[{...base.redsNorm[0],x,y}]};
}
