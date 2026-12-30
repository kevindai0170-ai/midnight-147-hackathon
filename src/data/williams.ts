// The profile and battle share the exact ordered scripts, including repeat plays.
export const opponentAP = 3;
export const williams = {
  hp: 110, shield: 0, lethal: 20, opening: '先手' as const,
  turns: [
    { name: '薄切试袋', ids: [6, 14], attack: 12, guard: 6 },
    { name: '回顶库', ids: [27], attack: 0, guard: 10 },
    { name: '薄切偷粉', ids: [6, 22], attack: 15, guard: 0 },
    { name: '翻袋找角', ids: [5, 14], attack: 10, guard: 4 },
  ],
};

export function intent(turn: number) {
  return williams.turns[(turn - 1) % williams.turns.length];
}
