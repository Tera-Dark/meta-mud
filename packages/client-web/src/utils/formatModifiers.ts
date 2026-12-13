import type { StatModifierView } from '@mud/engine-core';

function formatSignedNumber(value: number): string {
  const num = Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(2)));
  return value >= 0 ? `+${num}` : num;
}

export function formatModifierTags(
  modifiers: readonly StatModifierView[],
): string[] {
  const result: string[] = [];
  for (const mod of modifiers) {
    if (mod.add !== undefined && mod.add !== 0) {
      result.push(`${mod.statName} ${formatSignedNumber(mod.add)}`);
    }
    if (mod.mul !== undefined && mod.mul !== 0) {
      const pct = Number((mod.mul * 100).toFixed(2));
      const sign = pct >= 0 ? `+${pct}` : String(pct);
      result.push(`${mod.statName} ${sign}%`);
    }
  }
  return result;
}
