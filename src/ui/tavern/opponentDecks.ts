import { cards, type Action } from '../../data/actionLibrary.ts';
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
    hp: 120, shield: 4, lethal: 22, opening: '先手',
    rounds: [[2, 14], [2, 22], [12, 16], [2, 24]],
  },
  trump: {
    hp: 140, shield: 6, lethal: 25, opening: '先手',
    rounds: [[9, 14], [33, 27], [9, 26], [4, 14]],
  },
  wuyize: {
    hp: 145, shield: 8, lethal: 25, opening: '先手',
    rounds: [[1, 14, 37, 14], [10, 17], [7, 14], [10, 14, 37, 17]],
  },
  higgins: {
    hp: 145, shield: 16, lethal: 25, opening: '后手',
    rounds: [[8, 14], [31], [5, 24], [7, 17, 41]],
  },
  osullivan: {
    hp: 165, shield: 8, lethal: 28, opening: '后手',
    rounds: [[12, 22], [6, 24, 37, 14], [30, 27], [5, 24, 37, 17]],
  },
  selby: {
    hp: 180, shield: 20, lethal: 30, opening: '先手',
    rounds: [[7, 17, 41], [28, 29], [38, 22], [8, 17]],
  },
  ding: {
    hp: 200, shield: 16, lethal: 32, opening: '先手',
    rounds: [[7, 13], [1, 22], [7, 14, 37, 14], [1, 35, 25]],
  },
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
