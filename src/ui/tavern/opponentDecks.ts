import { ding } from '../../data/ding.ts';
import { osullivan } from '../../data/osullivan.ts';
import { selby } from '../../data/selby.ts';
import { trump } from '../../data/trump.ts';
import { wuyize } from '../../data/wuyize.ts';
import { type Action } from '../../data/actions.ts';
import { nightCards as cards, zhao } from '../../data/zhao.ts';
import { higgins } from '../../data/higgins.ts';
import type { OpponentId } from './levels.ts';
import { williams } from '../../data/williams.ts';
export { opponentAP } from '../../data/williams.ts';

interface OpponentPlan {
  hp: number;
  shield: number;
  lethal: number;
  opening: '先手' | '后手';
  rounds: number[][];
}

// Card IDs in playing order. Keep duplicate cards, even within the same turn.
export const opponentPlans: Record<OpponentId, OpponentPlan> = {
  williams: {
    ...williams, rounds: williams.turns.map(turn => turn.ids),
  },
  zhao: {
    ...zhao, rounds:zhao.turns.map(turn=>turn.ids),
  },
  trump: {
    ...trump, rounds:trump.turns.map(turn=>turn.ids),
  },
  wuyize: {
    ...wuyize,
    rounds:wuyize.turns.map(turn=>turn.ids),
  },
  higgins: {
    ...higgins, rounds:higgins.turns.map(t=>t.ids),
  },
  osullivan: {...osullivan, rounds:osullivan.turns.map(turn=>turn.ids)},
  selby: {...selby,rounds:selby.turns.map(t=>t.ids)},
  ding: {...ding,rounds:ding.turns.map(t=>t.ids)},
};

interface DeckEntry {
  card: Action;
  count: number;
  rounds: number[];
}

// The album shows one illustration per distinct card, ordered by first play.
export function deckEntries(id: OpponentId) {
  const entries = new Map<number, DeckEntry>();
  opponentPlans[id].rounds.forEach((round, index) => {
    for (const number of round) {
      let entry = entries.get(number);
      if (!entry) {
        const card = cards.find(candidate => candidate.id === number);
        if (!card) throw new Error(`未知行动牌 ${number}（${id}）`);
        entry = { card, count: 0, rounds: [] };
        entries.set(number, entry);
      }
      entry.count++;
      if (!entry.rounds.includes(index + 1)) entry.rounds.push(index + 1);
    }
  });
  return [...entries.values()];
}
