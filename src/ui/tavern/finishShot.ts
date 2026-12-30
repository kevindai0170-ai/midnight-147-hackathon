import type { PhysicsShotRequest, PhysicsShotResult } from '../../shared/types';
import { BALL_RADIUS, PLAY_AREA, POCKETS, worldToNorm } from '../../table/physics/constants';
import { computeAimGuide, SnookerPhysicsWorld, type PhysicsCallbacks } from '../../table/physics/engine';
import { createBallsFromPreset, FIXED_SHOT_PRESETS } from '../../table/presets/shotPresets';

type Point = {x:number; y:number};
const bearing = (from:Point,to:Point)=>Math.atan2(to.y-from.y,to.x-from.x);
const stepMs = 2;
const tableLength = Math.hypot(PLAY_AREA.width,PLAY_AREA.height);

// Line up the introductory shot at the cue-ball centre at impact. The other
// two layouts start on the red's centre and leave the cut to the player.
function openingAngle(cue:Point,red:Point,first:boolean) {
  if (!first) return bearing(cue,red);
  const pocket = POCKETS.find(p=>p.id==='TR')!;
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

export class FinishShot {
  readonly world = new SnookerPhysicsWorld();
  readonly origin:Point;
  readonly power:number;
  readonly request:PhysicsShotRequest;
  angle:number;
  struck = false;

  constructor(request:PhysicsShotRequest) {
    if (request.mode!=='finisher_shot' || request.stageIndex!==1 || !request.presetId) {
      throw new Error('缺少第一关收官球型');
    }
    this.request = request;
    const preset = FIXED_SHOT_PRESETS[request.presetId];
    this.power = preset.lockedPowerPercent ?? 58;
    this.world.loadBalls(createBallsFromPreset(preset),preset.pocketAssist);
    const {x,y} = this.world.getCueBall()!;
    this.origin = {x,y};
    const red = this.world.balls.find(b=>b.isTarget)!;
    this.angle = openingAngle(this.origin,red,preset.id==='stage1_fin_1');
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
    const path = computeAimGuide(this.world.balls,this.angle,tableLength,false);
    if (path?.objectPathEnd) {
      const hit = this.world.balls.find(b=>b.id===path.hitBallId)!;
      path.objectPathEnd = clipPath(hit,path.objectPathEnd);
    }
    return path;
  }

  strike() {
    if (this.struck) return false;
    this.struck = true;
    this.world.strike(this.angle,this.power,0,0);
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
        escaped:false,playerHpDelta:foul?-foulPoints:0,enemyHpDelta:potted?-pointsScored:0,
        cueBallFinalPos:worldToNorm(outcome.cueBallFinalX,outcome.cueBallFinalY),
        summaryText:potted?'红球合法入袋':foulReason ?? '红球未进袋',
      };
    }
  }
}
