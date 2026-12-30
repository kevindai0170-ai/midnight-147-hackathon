import test from 'node:test';
import assert from 'node:assert/strict';
import { samplePace } from './pace.mjs';

// Twelve fixed deals cover each combination of D zone and tactic twice.
// Use broad bounds rather than freezing particular cards or opponent stats.
test('八关 · 逐关装备和爆发装备都能打出多轮交锋，仍有足够机会收官',()=>{
  const random=Math.random;
  for (const setup of ['typical','burst']) {
    const rows=samplePace(setup,12);
    assert.equal(Math.random,random);
    assert.equal(rows.length,8);
    for (const row of rows) {
      const note=setup+' '+JSON.stringify(row);
      assert.ok(row.turns>=2.5 && row.turns<=9,note);
      assert.ok(row.first<=1,note);
      assert.ok(row.reach>=50,note);
    }
  }
});
