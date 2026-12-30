import { pathToFileURL } from 'node:url';
import { newStage, transition, breakPlans, withBreakPlan } from './stageOne.ts';
import { blocked, autoEndReason, previewMove } from './duel.ts';
import { rivals } from '../data/zhao.ts';

// Run with node --experimental-strip-types src/core/pace.mjs [samples per level] [equipment]
// Count full card turns up to the first physical finisher or a knockout, whichever comes first.
// The same seed, progression, D zone and second-shot outcome are used on every run.
const ids=['williams','zhao','trump','wuyize','higgins','osullivan','selby','ding'];
const loadouts={
  bare:[],
  typical:['relay_tip','spring_butt','guide','soft','counter','amber'],
  burst:['ember','bow','iron','star','dealer','counter'],
  defend:['frost','tide','heavy','amber','silk','lamp'],
};

function play(id,gear,seed) {
  let state=seed*7919;
  Math.random=()=>((state=(1664525*state+1013904223)>>>0)/4294967296);
  let m=newStage('pace',gear,id,{cleared:new Set(ids.slice(0,ids.indexOf(id)))});
  const top=seed%2===0;
  const r={...m.shot,potted:top,foul:false};
  if(r.mode==='break_free') r.breakResult={dZone:top?'D_TOP':'D_BOT',branchId:top?'BRK_01':'BRK_02'};
  m=transition(m,withBreakPlan(r,breakPlans[Math.floor((seed-1)/2)%3]));
  let combo=0, turn=0;
  for(let step=0;step<350;step++){
    const s=m.duel;
    combo=Math.max(combo,s.combo);
    if(m.phase==='finish'||m.phase==='lost') return {turn,fin:m.phase==='finish',hp:s.hp,combo};
    if(m.phase==='opponent') {m=transition(m,'advance');continue;}
    if(m.phase!=='player') throw Error(m.phase);
    turn=s.turn;
    if(autoEndReason(s)) {m=transition(m,'end');continue;}
    if(s.focus>=30 && s.ap<s.maxAp) {m=transition(m,'Q');continue;}
    let best=-Infinity, action=s.focus>=30?'Q':'end';
    // One-card lookahead only. No inspecting future draws or the opponent's hidden state.
    for(const [i,c] of s.hand.entries()){
      if(blocked(s,c)) continue;
      const a=previewMove(s,i);
      const loss=Math.max(0,a.attack-a.shield);
      const score=-a.enemy-.85*a.armor+1.25*a.hp-1.4*loss+.7*a.next+4*a.ap+.16*a.focus+4*a.hand.length+
        (a.enemy<=rivals[id].lethal?500:0);
      if(score>best) {best=score;action=i;}
    }
    m=transition(m,action);
  }
  throw Error('long game: '+id+' '+seed);
}
const mean=a=>a.length?+(a.reduce((n,x)=>n+x,0)/a.length).toFixed(2):null;

// A run never touches game storage. In the progression setup we add one item
// per cleared opponent and gain the corresponding action cards.
export function samplePace(setup, trials) {
  if(!Object.hasOwn(loadouts,setup)) throw Error('Unknown gear: '+setup);
  if(!Number.isSafeInteger(trials)||trials<1) throw Error('Expected a positive sample count');
  const original=Math.random;
  try {
    return ids.map((id,i)=>{
      const gear=setup==='typical'?loadouts.typical.slice(0,i):loadouts[setup];
      const results=Array.from({length:trials},(_,n)=>play(id,gear,n+1));
      const success=results.filter(x=>x.fin);
      const pct=f=>Math.round(100*results.filter(f).length/trials);
      return {
        id, turns:mean(results.map(x=>x.turn)), reach:pct(x=>x.fin),
        finish:mean(success.map(x=>x.turn)), hp:mean(success.map(x=>x.hp)),
        first:results.filter(x=>x.turn===1).length, combo:pct(x=>x.combo>=4),
      };
    });
  } finally {
    Math.random=original;
  }
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const trials=Number(process.argv[2]??120);
  const setups=process.argv[3]?.split(',')??['bare','typical','burst','defend'];
  for (const setup of setups) {
    console.log('gear',setup,'samples',trials,'| rounds | reach% | round at finish | HP | first round count | combo4%');
    for (const r of samplePace(setup,trials)) {
      console.log(r.id.padEnd(10),r.turns,r.reach,r.finish,r.hp,r.first,r.combo);
    }
  }
}
