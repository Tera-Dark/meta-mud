import { nextRandom, randomInt } from '../src/rng';

test('同种子同序列', () => {
  const a = { rng: 42 }, b = { rng: 42 };
  const sa = Array.from({ length: 5 }, () => nextRandom(a));
  const sb = Array.from({ length: 5 }, () => nextRandom(b));
  expect(sa).toEqual(sb);
});

test('不同种子不同序列', () => {
  expect(nextRandom({ rng: 1 })).not.toBe(nextRandom({ rng: 2 }));
});

test('取值范围与状态为 uint32', () => {
  const h = { rng: 7 };
  for (let i = 0; i < 1000; i++) {
    const v = nextRandom(h);
    expect(v).toBeGreaterThanOrEqual(0);
    expect(v).toBeLessThan(1);
    expect(Number.isInteger(h.rng) && h.rng >= 0 && h.rng <= 0xffffffff).toBe(true);
  }
});

test('randomInt 闭区间两端都能取到', () => {
  const h = { rng: 9 };
  const seen = new Set<number>();
  for (let i = 0; i < 1000; i++) seen.add(randomInt(h, 1, 3));
  expect([...seen].sort()).toEqual([1, 2, 3]);
});
