import type { CommandHandler } from '../engine/context';
import {
  type RebirthInput,
  resolveAfterlifeChoice,
} from '../systems/lifecycle';
import { requireCommandPlayer } from './helpers';

export const resolveAfterlifeCommand: CommandHandler = (cmd, ctx) => {
  const player = requireCommandPlayer(ctx);
  if (typeof player === 'string') {
    return player;
  }

  const optionId = 'optionId' in cmd ? cmd.optionId : undefined;
  if (typeof optionId !== 'string' || optionId.length === 0) {
    return '请选择有效往生去向。';
  }

  const rawRebirth = 'rebirth' in cmd ? cmd.rebirth : undefined;
  let rebirth: RebirthInput | undefined;
  if (rawRebirth && typeof rawRebirth === 'object') {
    const r = rawRebirth as Record<string, unknown>;
    rebirth = {};
    if (typeof r.playerName === 'string') rebirth.playerName = r.playerName;
    if (typeof r.identity === 'string') rebirth.identity = r.identity;
    if (typeof r.originId === 'string') rebirth.originId = r.originId;
    if (typeof r.appearanceId === 'string') rebirth.appearanceId = r.appearanceId;
    if (Array.isArray(r.talentIds)) {
      rebirth.talentIds = r.talentIds.filter(
        (id): id is string => typeof id === 'string',
      );
    }
    if (r.rolledStats && typeof r.rolledStats === 'object') {
      const cleaned: Record<string, number> = {};
      for (const [k, v] of Object.entries(
        r.rolledStats as Record<string, unknown>,
      )) {
        if (typeof v === 'number' && Number.isFinite(v)) {
          cleaned[k] = v;
        }
      }
      rebirth.rolledStats = cleaned;
    }
  }

  return resolveAfterlifeChoice(ctx, optionId, rebirth);
};
