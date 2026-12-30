import type { PhysicsShotRequest } from '../../shared/types';
import { FIXED_SHOT_PRESETS, type FixedShotPreset } from '../../table/presets/shotPresets';

// P03 uses the shared rack format locally. Its requestId identifies the layout
// without adding private ids to the team registry.
export function trumpRack(request:PhysicsShotRequest):FixedShotPreset | undefined {
  const n=request.attemptIndex;
  if (!n || request.stageIndex!==3 || request.mode!=='finisher_shot' ||
      request.presetId || !request.requestId.endsWith('/p03_fin_'+n)) return;
  const [x,y,rx,ry,pocketAssist]=[
    [.58,.64,.84,.84,1.34],
    [.37,.727,.72,.70,1.10],
    [.25,.50,.78,.72,.92],
  ][n-1];
  return {
    ...FIXED_SHOT_PRESETS.stage1_fin_1,stageIndex:3,label:request.title,hintText:request.hintText,
    difficultyLabel:['近台','斜切','远台'][n-1],pocketAssist,
    cueBallNorm:{x,y},redsNorm:[{id:'red_1',x:rx,y:ry}],
    colorOverrides:n===3?{pink:{x:.61,y:.605},black:{x:.61,y:.685}}:undefined,
  };
}
