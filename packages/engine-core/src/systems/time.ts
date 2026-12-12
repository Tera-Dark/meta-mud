import type { WorldBundle } from '../content/types';

export interface GameTime {
  day: number;
  hourIndex: number;
  hourName: string;
}

/**
 * 将世界累计 tick 换算为游戏内天数、时段索引与时段名称。
 */
export function getGameTime(bundle: WorldBundle, tick: number): GameTime {
  const { ticksPerHour, hourNames } = bundle.manifest.time;
  if (!Number.isFinite(ticksPerHour) || ticksPerHour <= 0) {
    throw new Error(`无效的每小时 tick 数：${ticksPerHour}`);
  }
  if (hourNames.length === 0) {
    throw new Error('世界时间配置缺少时段名称 hourNames');
  }

  const hoursPerDay = hourNames.length;
  const totalHours = Math.floor(tick / ticksPerHour);
  const hourIndex = ((totalHours % hoursPerDay) + hoursPerDay) % hoursPerDay;
  const day = Math.floor(tick / (ticksPerHour * hoursPerDay)) + 1;
  const hourName = hourNames[hourIndex] ?? '';

  return { day, hourIndex, hourName };
}
