/**
 * 确定性伪随机数生成器状态持有者（uint32）。
 */
export interface RngHolder {
  rng: number;
}

/**
 * 基于 mulberry32 算法生成 `[0, 1)` 区间的确定性浮点数，并推进 `holder.rng` 为下一个 uint32 状态。
 */
export function nextRandom(holder: RngHolder): number {
  let t = (holder.rng = (holder.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * 生成闭区间 `[min, max]` 内的确定性整数。
 */
export function randomInt(holder: RngHolder, min: number, max: number): number {
  const lo = Math.ceil(min);
  const hi = Math.floor(max);
  if (lo > hi) {
    throw new RangeError(`randomInt 区间无效：min (${min}) 大于 max (${max})`);
  }
  return Math.floor(nextRandom(holder) * (hi - lo + 1)) + lo;
}
