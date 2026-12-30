import { starLayouts } from '../../data/ding';
import { fireLayouts } from '../../data/osullivan.ts';
import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import { BALL_RADIUS, normToWorld, PLAY_AREA, POCKETS, worldToNorm } from '../../table/physics/constants';
import { computeAimGuide, SnookerPhysicsWorld, type PhysicsCallbacks } from '../../table/physics/engine';
import { createBallsFromPreset, FIXED_SHOT_PRESETS } from '../../table/presets/shotPresets';

import { corridorShots } from '../../data/higgins';
import { dawnLayouts } from '../../data/wuyize';
import { trumpRack } from './trumpRack';

type Point = {x:number; y:number};
const bearing = (from:Point,to:Point)=>Math.atan2(to.y-from.y,to.x-from.x);
const stepMs = 2;
const tableLength = Math.hypot(PLAY_AREA.width,PLAY_AREA.height);

// Line up the introductory shot at the cue-ball centre at impact. The other
// two layouts start on the red's centre and leave the cut to the player.
function openingAngle(cue:Point,red:Point,first:boolean,bottom=false) {
  if (!first) return bearing(cue,red);
  const pocket = POCKETS.find(p=>p.id===(bottom?'BR':'TR'))!;
  const exit = bearing(red,pocket);
  return bearing(cue,{
    x:red.x-2*BALL_RADIUS*Math.cos(exit),
    y:red.y-2*BALL_RADIUS*Math.sin(exit),
  });
}

// The renderer draws the supplied segment verbatim. End the gold path at
// the cushion instead of extending through the wood and into the room.
function clipPath(start:Point,end:Point) {
  const dx = end.x-start.x;
  const dy = end.y-start.y;
  const tx = dx ? ((dx>0?PLAY_AREA.right:PLAY_AREA.left)-start.x)/dx : Infinity;
  const ty = dy ? ((dy>0?PLAY_AREA.bottom:PLAY_AREA.top)-start.y)/dy : Infinity;
  const t = Math.min(1,tx,ty);
  return {x:start.x+t*dx,y:start.y+t*dy};
}

// P02 keeps the public preset IDs and the six official colour spots.
// Align the opener with the middle pocket, then cut right and pass the blue.
function layout(id:NonNullable<PhysicsShotRequest['presetId']>) {
  const base=FIXED_SHOT_PRESETS[id];
  const red=(x:number,y:number)=>[{...base.redsNorm[0],x,y}];
  switch (id) {
    case 'stage2_fin_1': return {...base,pocketAssist:1.38,cueBallNorm:{x:.46,y:.4}};
    case 'stage2_fin_2': return {...base,cueBallNorm:{x:.34,y:.335},redsNorm:red(.68,.32)};
    case 'stage2_fin_3': return {...base,cueBallNorm:{x:.76,y:.42},redsNorm:red(.28,.66)};
    default: return base;
  }
}

export class FinishShot {
  readonly world = new SnookerPhysicsWorld();
  readonly origin:Point;
  power:number;
  tipX=0;
  tipY=0;
  readonly request:PhysicsShotRequest;
  angle:number;
  struck = false;

  constructor(request:PhysicsShotRequest) {
    const fire=fireLayouts.find((rack,i)=>request.requestId.endsWith('/'+rack.id)
      && i===(request.attemptIndex??0) && request.mode===(i?'finisher_shot':'second_aim_only'));
    const wild=trumpRack(request);
    const n=request.attemptIndex;
    const stars=n && request.mode==='finisher_shot' && request.stageIndex===3 && !request.presetId &&
      request.requestId.endsWith('/p08_fin_'+n) ? starLayouts[n-1] : undefined;
    const second=request.mode==='second_aim_only' && request.presetId==='stage2_second_open'
      && request.stageIndex===2 && request.lockPowerAndSpin;
    const corridor=request.requestId.includes('/p05/') && request.stageIndex===2;
    const watch=request.stageIndex===3 && n && (
      (request.mode==='finisher_shot' && request.presetId==='selby_fin_'+n) ||
      (request.mode==='selby_escape' && request.presetId==='selby_escape_'+Math.min(n,2)));
    if (!watch && !fire && !second && !stars && !wild && (request.mode!=='finisher_shot' || !request.presetId ||
        ![1,2].includes(request.stageIndex) || !request.attemptIndex ||
        request.presetId!==`stage${request.stageIndex}_fin_${request.attemptIndex}`)) {
      throw new Error('收官球型与关卡不匹配');
    }
    this.request = request;
    const dawn=dawnLayouts.find((rack,i)=>request.requestId.endsWith('/'+rack.id)
      && request.stageIndex===2 && request.mode==='finisher_shot' && request.attemptIndex===i+1);
    const preset = stars?{
      ...FIXED_SHOT_PRESETS.stage1_fin_1, pocketAssist:stars.assist,
      cueBallNorm:{x:stars.cue[0],y:stars.cue[1]},redsNorm:[{id:'red_1',x:stars.red[0],y:stars.red[1]}],
      colorOverrides:{pink:{x:stars.gap[0],y:stars.gap[1]-stars.gap[2]},black:{x:stars.gap[0],y:stars.gap[1]+stars.gap[2]}},
    }:dawn?{...FIXED_SHOT_PRESETS[request.presetId!],...dawn,id:request.presetId!}:fire?{...FIXED_SHOT_PRESETS.stage2_second_open,lockedPowerPercent:request.attemptIndex?58:64,
      cueBallNorm:{x:fire.cue[0],y:fire.cue[1]},redsNorm:[{id:fire.id,x:fire.red[0],y:fire.red[1]}],
      pocketAssist:fire.assist}:wild??(corridor?FIXED_SHOT_PRESETS[request.presetId!]:layout(request.presetId!));
    const assist=watch && request.mode==='finisher_shot'?[1.24,1,.84][n-1]:corridor && request.attemptIndex?corridorShots[request.attemptIndex-1][2]:preset.pocketAssist;
    this.power = preset.lockedPowerPercent ?? 58;
    this.world.loadBalls(createBallsFromPreset(preset),assist);
    const {x,y} = this.world.getCueBall()!;
    this.origin = {x,y};
    const red = this.world.balls.find(b=>b.isTarget)!;
    this.angle = openingAngle(this.origin,red,stars?false:wild?request.attemptIndex===1:preset.id==='stage1_fin_1',!!wild);
  }

  // Only the post-shot staging moves balls. The referee has already settled the shot.
  defense() {
    const {presetId,attemptIndex}=this.request;
    if (!presetId?.startsWith('selby_fin_')) return;
    const start=this.world.balls.map(b=>({...b}));
    const fixed=FIXED_SHOT_PRESETS[presetId].fixedCueStopPos!;
    const stop=normToWorld(fixed.x,fixed.y);
    const target=createBallsFromPreset(FIXED_SHOT_PRESETS[attemptIndex===1?'selby_escape_1':'selby_escape_2']);
    return (ms:number)=>{
      const reset=Math.min(1,ms/550);
      const roll=Math.max(0,Math.min(1,(ms-800)/950));
      this.world.balls.forEach((b,i)=>{
        const end=target.find(t=>t.id===b.id)!;
        const mid=b.color==='cue'?stop:end;
        const ease=reset*reset*(3-2*reset);
        b.potted=false;
        b.x=start[i].x+(mid.x-start[i].x)*ease+(end.x-mid.x)*roll*(2-roll);
        b.y=start[i].y+(mid.y-start[i].y)*ease+(end.y-mid.y)*roll*(2-roll);
      });
    };
  }

  turn(steps:number,fine:boolean) {
    if (!this.struck) this.angle += steps*(fine ? .0005 : .004);
  }

  pointAt(point:Point | null) {
    if (this.struck || !point || Math.hypot(point.x-this.origin.x,point.y-this.origin.y)<BALL_RADIUS) return;
    this.angle = bearing(this.origin,point);
  }

  guide(visible:boolean) {
    if (!visible || this.struck) return null;
    // Even in the long layout the white line must reach the first contact.
    const path = computeAimGuide(this.world.balls,this.angle,tableLength,this.request.mode==='selby_escape');
    if (path?.objectPathEnd) {
      const hit = this.world.balls.find(b=>b.id===path.hitBallId)!;
      path.objectPathEnd = clipPath(hit,path.objectPathEnd);
    }
    return path;
  }

  strike() {
    if (this.struck) return false;
    this.struck = true;
    this.world.strike(this.angle,this.power,this.tipX,this.tipY);
    return true;
  }

  // Use the same small time slices on every display. The engine owns
  // collision response, pocket tolerances, fouls and the four-second stop.
  advance(elapsedMs:number,events?:PhysicsCallbacks):PhysicsShotResult | undefined {
    const world = this.world;
    while (world.isSimulating && world.elapsedMs+stepMs<=elapsedMs) {
      if (!world.step(stepMs,events)) continue;
      const {requestId,mode,presetId} = this.request;
      const outcome = world.buildOutcome('red');
      const {targetPotted:potted,firstHitBall,pointsScored,foul,foulReason,foulPoints} = outcome;
      return {
        requestId,mode,presetId,potted,firstHitBall,pointsScored,foul,foulReason,foulPoints,
        escaped:mode==='selby_escape' && !foul && firstHitBall==='red',playerHpDelta:foul?-foulPoints:0,enemyHpDelta:potted?-pointsScored:0,
        cueBallFinalPos:worldToNorm(outcome.cueBallFinalX,outcome.cueBallFinalY),
        summaryText:potted?'红球合法入袋':foulReason ?? '红球未进袋',
      };
    }
  }
}
