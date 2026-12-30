export type OpponentId = 'williams' | 'zhao' | 'trump' | 'wuyize' | 'higgins' | 'osullivan' | 'selby' | 'ding';
type Rating = 1 | 2 | 3 | 4 | 5;

export interface Level {
  id: OpponentId;
  title: string;
  name: string;
  english: string;
  nickname: string;
  style: string;
  ratings: [attack: Rating, defence: Rating, position: Rating, spin: Rating, escape: Rating];
  requires: OpponentId[];
}

// Parents precede their children so saved wins can be validated in one pass.
// The same edges drive the route, the lock hints and the challenge button.
export const levels: Level[] = [
  { id: 'williams', title: '马克·威廉姆斯', name: '马克·威廉姆斯', requires: [],
    english: 'MARK WILLIAMS', nickname: '巧匠', style: '薄球偷袭', ratings: [4, 4, 3, 5, 3] },
  { id: 'zhao', title: '赵心童', name: '赵心童', requires: ['williams'],
    english: 'ZHAO XINTONG', nickname: '轻羽', style: '轻推走位', ratings: [5, 2, 5, 3, 3] },
  { id: 'trump', title: '特鲁姆普', name: '贾德·特鲁姆普', requires: ['zhao'],
    english: 'JUDD TRUMP', nickname: '狂想', style: '低杆爆发', ratings: [5, 3, 4, 5, 3] },
  { id: 'wuyize', title: '吴宜泽', name: '吴宜泽', requires: ['zhao'],
    english: 'WU YIZE', nickname: '破晓', style: '连续进攻', ratings: [5, 2, 5, 4, 3] },
  { id: 'higgins', title: '希金斯', name: '约翰·希金斯', requires: ['zhao'],
    english: 'JOHN HIGGINS', nickname: '回廊', style: '解球转攻', ratings: [4, 5, 4, 3, 5] },
  { id: 'osullivan', title: '奥沙利文', name: '罗尼·奥沙利文', requires: ['wuyize'],
    english: 'RONNIE O’SULLIVAN', nickname: '流火', style: '节奏连击', ratings: [5, 3, 5, 5, 4] },
  { id: 'selby', title: '塞尔比', name: '马克·塞尔比', requires: ['wuyize'],
    english: 'MARK SELBY', nickname: '守夜', style: '防守反击', ratings: [3, 5, 4, 4, 5] },
  { id: 'ding', title: '丁俊晖', name: '丁俊晖', requires: ['osullivan', 'selby'],
    english: 'DING JUNHUI', nickname: '星河', style: '围球控局', ratings: [5, 4, 5, 4, 4] },
];

// Leave the former seven-ball route and the wallet untouched.
export const progressKey = 'midnight147.break-off.v2';

export function opponent(id: OpponentId): Level {
  return levels.find(node => node.id === id)!;
}

export function missingOpponents(level: Level, cleared: ReadonlySet<string>) {
  return level.requires.filter(id => !cleared.has(id)).map(opponent);
}

export function unlockCondition(level: Level, cleared: ReadonlySet<string>) {
  const missing = missingOpponents(level, cleared);
  if (!missing.length) return null;

  // A later stage must not reveal a prerequisite whose own portrait is still hidden.
  if (missing.some(node => missingOpponents(node, cleared).length > 0)) {
    return missing.length === 1 ? '击败下方相连的对手' : '击败下方相连的两位对手';
  }
  const action = missing.length < level.requires.length ? '还需击败' : '击败';
  return action + missing.map(node => node.title).join('和');
}

export function readProgress(raw: string | null) {
  const cleared = new Set<string>();
  if (!raw) return cleared;
  try {
    const ids: unknown = JSON.parse(raw);
    if (Array.isArray(ids)) {
      for (const level of levels) {
        if (ids.includes(level.id) && !missingOpponents(level, cleared).length) cleared.add(level.id);
      }
    }
  } catch { /* Ignore a damaged save without touching the separate wallet. */ }
  return cleared;
}
