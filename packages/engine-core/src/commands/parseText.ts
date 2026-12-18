import type { FlagValue, Id, WorldBundle } from '../content/types';
import { getRoomStacks, requireRoom } from '../engine/events';
import { builtinConditions, createConditionChecker } from '../rules/conditions';
import type { GameState } from '../state/types';
import { getRoomVisibleNpcs } from '../systems/npcs';
import type { Command } from './types';

export type ParseTextResult =
  | { ok: true; command: Command }
  | { ok: false; error: string };

const BARE_DIRECTIONS = new Set([
  '北',
  '南',
  '东',
  '西',
  '东北',
  '西北',
  '东南',
  '西南',
  '上',
  '下',
  '进',
  '出',
]);

function parseFlagValue(raw: string): FlagValue {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const n = Number(raw);
  if (raw.length > 0 && Number.isFinite(n)) return n;
  return raw;
}

/**
 * 将经典 MUD 文本命令解析为结构化 Command，按当前场景与背包解析名称或 ID。
 */
export function parseTextCommand(
  input: string,
  ctx: {
    bundle: WorldBundle;
    state: GameState;
    playerId: Id;
    debug?: boolean;
  },
): ParseTextResult {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: '请输入指令。' };
  }

  const player = Object.hasOwn(ctx.state.players, ctx.playerId)
    ? ctx.state.players[ctx.playerId]
    : undefined;
  if (!player) {
    return { ok: false, error: `玩家不存在：${ctx.playerId}` };
  }

  const room = requireRoom(ctx.bundle, player.room);
  const check = createConditionChecker(builtinConditions, {
    bundle: ctx.bundle,
    state: ctx.state,
    playerId: ctx.playerId,
    rng: { rng: ctx.state.rng },
  });

  if (trimmed === 'look' || trimmed === 'l' || trimmed === '看' || trimmed === '环顾') {
    return { ok: true, command: { type: 'look', playerId: ctx.playerId } };
  }
  if (
    trimmed === 'search' ||
    trimmed === 's' ||
    trimmed === '搜' ||
    trimmed === '搜索' ||
    trimmed === '搜寻'
  ) {
    return { ok: true, command: { type: 'search', playerId: ctx.playerId } };
  }

  if (BARE_DIRECTIONS.has(trimmed)) {
    return {
      ok: true,
      command: { type: 'move', playerId: ctx.playerId, dir: trimmed },
    };
  }

  const tokens = trimmed.split(/\s+/);
  const verb = tokens[0]!.toLowerCase();
  const rest = trimmed.slice(tokens[0]!.length).trim();

  const visibleExits = room.exits.filter(
    (e) => !e.visibleIf || check(e.visibleIf),
  );
  if (visibleExits.some((e) => e.dir === trimmed)) {
    return {
      ok: true,
      command: { type: 'move', playerId: ctx.playerId, dir: trimmed },
    };
  }

  if (verb === 'go' || verb === '走' || verb === '前往' || verb === '去') {
    if (!rest) return { ok: false, error: '请指明要去的方向。' };
    return {
      ok: true,
      command: { type: 'move', playerId: ctx.playerId, dir: rest },
    };
  }

  const findInventoryItemId = (query: string): Id | undefined => {
    for (const stack of player.inventory) {
      const def = ctx.bundle.items[stack.item];
      if (def && (def.id === query || def.name === query)) {
        return def.id;
      }
    }
    return undefined;
  };

  const findRoomItemId = (query: string): Id | undefined => {
    const stacks = getRoomStacks(ctx.state, room.id, ctx.playerId) ?? [];
    for (const stack of stacks) {
      const def = ctx.bundle.items[stack.item];
      if (def && (def.id === query || def.name === query)) {
        return def.id;
      }
    }
    return undefined;
  };

  const visibleNpcs = getRoomVisibleNpcs(
    ctx.bundle,
    ctx.state,
    room.id,
    check,
  );
  const visibleProps = (room.props ?? []).filter(
    (p) => !p.visibleIf || check(p.visibleIf),
  );

  const findNpcId = (query: string): Id | undefined =>
    visibleNpcs.find((n) => n.id === query || n.name === query)?.id;

  const findPropId = (query: string): Id | undefined =>
    visibleProps.find((p) => p.id === query || p.name === query)?.id;

  const findItemIdAnywhere = (query: string): Id | undefined => {
    const local = findInventoryItemId(query) ?? findRoomItemId(query);
    if (local) return local;
    return Object.values(ctx.bundle.items).find(
      (def) => def.id === query || def.name === query,
    )?.id;
  };

  const findSkillId = (query: string): Id | undefined => {
    const skillDefs = ctx.bundle.skills ?? {};
    for (const id of Object.keys(player.skills)) {
      const def = skillDefs[id];
      if (def && (def.id === query || def.name === query)) {
        return def.id;
      }
    }
    return Object.values(skillDefs).find(
      (def) => def.id === query || def.name === query,
    )?.id;
  };

  const findActiveMoveId = (query: string): Id | undefined => {
    const skillDefs = ctx.bundle.skills ?? {};
    for (const equippedId of Object.values(player.equippedSkills)) {
      if (!equippedId) continue;
      const def = skillDefs[equippedId];
      const match = def?.moves.find(
        (m) => m.type === 'active' && (m.id === query || m.name === query),
      );
      if (match) return match.id;
    }
    for (const skillId of Object.keys(player.skills)) {
      const def = skillDefs[skillId];
      const match = def?.moves.find(
        (m) => m.type === 'active' && (m.id === query || m.name === query),
      );
      if (match) return match.id;
    }
    return undefined;
  };

  if (
    verb === 'buy' ||
    verb === '买' ||
    verb === '购买'
  ) {
    if (!rest) return { ok: false, error: '请指明要购买的物品（例如：买 店小二 十年花雕）。' };
    if (tokens.length >= 3) {
      const npcQuery = tokens[1]!;
      const itemQuery = tokens.slice(2).join(' ');
      return {
        ok: true,
        command: {
          type: 'buy',
          playerId: ctx.playerId,
          npc: findNpcId(npcQuery) ?? npcQuery,
          item: findItemIdAnywhere(itemQuery) ?? itemQuery,
        },
      };
    }
    const itemId = findItemIdAnywhere(rest) ?? rest;
    const shopNpc =
      visibleNpcs.find((n) => n.shop?.items.some((s) => s.item === itemId)) ??
      visibleNpcs.find((n) => Boolean(n.shop));
    if (!shopNpc) {
      return { ok: false, error: '这里没有可购买物品的商铺。' };
    }
    return {
      ok: true,
      command: { type: 'buy', playerId: ctx.playerId, npc: shopNpc.id, item: itemId },
    };
  }

  if (verb === 'sell' || verb === '卖' || verb === '出售') {
    if (!rest) return { ok: false, error: '请指明要出售的物品（例如：卖 店小二 金创药）。' };
    if (tokens.length >= 3) {
      const npcQuery = tokens[1]!;
      const itemQuery = tokens.slice(2).join(' ');
      return {
        ok: true,
        command: {
          type: 'sell',
          playerId: ctx.playerId,
          npc: findNpcId(npcQuery) ?? npcQuery,
          item: findInventoryItemId(itemQuery) ?? itemQuery,
        },
      };
    }
    const shopNpc = visibleNpcs.find((n) => Boolean(n.shop));
    if (!shopNpc) {
      return { ok: false, error: '这里没有可收购物品的商铺。' };
    }
    return {
      ok: true,
      command: {
        type: 'sell',
        playerId: ctx.playerId,
        npc: shopNpc.id,
        item: findInventoryItemId(rest) ?? rest,
      },
    };
  }

  if (verb === 'gift' || verb === '赠' || verb === '赠送') {
    if (tokens.length < 3) {
      return { ok: false, error: '请指明受礼人物与赠送物品（例如：赠 老铁匠 十年花雕）。' };
    }
    const npcQuery = tokens[1]!;
    const itemQuery = tokens.slice(2).join(' ');
    return {
      ok: true,
      command: {
        type: 'gift',
        playerId: ctx.playerId,
        npc: findNpcId(npcQuery) ?? npcQuery,
        item: findInventoryItemId(itemQuery) ?? itemQuery,
      },
    };
  }

  if (verb === 'practice' || verb === '演练' || verb === '练') {
    if (!rest) return { ok: false, error: '请指明要演练的技能名。' };
    return {
      ok: true,
      command: {
        type: 'practiceSkill',
        playerId: ctx.playerId,
        skill: findSkillId(rest) ?? rest,
      },
    };
  }

  if (verb === 'equipskill' || verb === '激发' || verb === '装配') {
    if (!rest) return { ok: false, error: '请指明要激发装配的技能名。' };
    return {
      ok: true,
      command: {
        type: 'equipSkill',
        playerId: ctx.playerId,
        skill: findSkillId(rest) ?? rest,
      },
    };
  }

  if (verb === 'unequipskill' || verb === '卸技') {
    if (!rest) return { ok: false, error: '请指明要卸下技能的槽位名。' };
    const slotMatch = (ctx.bundle.manifest.skillSlots ?? []).find(
      (s) => s.id === rest || s.name === rest,
    );
    return {
      ok: true,
      command: {
        type: 'unequipSkill',
        playerId: ctx.playerId,
        slot: slotMatch ? slotMatch.id : rest,
      },
    };
  }

  if (verb === 'spar' || verb === '切磋') {
    if (!rest) return { ok: false, error: '你想与谁切磋？' };
    return {
      ok: true,
      command: {
        type: 'startCombat',
        playerId: ctx.playerId,
        npc: findNpcId(rest) ?? rest,
        mode: 'spar',
      },
    };
  }

  if (verb === 'fight' || verb === '较量' || verb === '战') {
    if (!rest) return { ok: false, error: '你想向谁出手较量？' };
    return {
      ok: true,
      command: {
        type: 'startCombat',
        playerId: ctx.playerId,
        npc: findNpcId(rest) ?? rest,
        mode: 'real',
      },
    };
  }

  if (verb === 'attack' || verb === '出招' || verb === '攻') {
    return {
      ok: true,
      command: { type: 'combatTurn', playerId: ctx.playerId, action: 'attack' },
    };
  }

  if (verb === 'defend' || verb === '防御' || verb === '守') {
    return {
      ok: true,
      command: { type: 'combatTurn', playerId: ctx.playerId, action: 'defend' },
    };
  }

  if (verb === 'flee' || verb === '撤退' || verb === '逃') {
    return {
      ok: true,
      command: { type: 'combatTurn', playerId: ctx.playerId, action: 'flee' },
    };
  }

  if (verb === 'cast' || verb === '绝招' || verb === '施展') {
    if (!rest) return { ok: false, error: '请指明要施展的招式名称。' };
    return {
      ok: true,
      command: {
        type: 'combatTurn',
        playerId: ctx.playerId,
        action: 'skill',
        moveId: findActiveMoveId(rest) ?? rest,
      },
    };
  }

  if (verb === 'closecombat' || verb === '收剑' || verb === '离场') {
    return {
      ok: true,
      command: { type: 'closeCombat', playerId: ctx.playerId },
    };
  }

  if (
    verb === 'talk' ||
    verb === '谈' ||
    verb === '交谈' ||
    verb === '对话' ||
    verb === '问'
  ) {
    if (!rest) return { ok: false, error: '你想和谁交谈？' };
    const npcId = findNpcId(rest);
    return {
      ok: true,
      command: { type: 'talk', playerId: ctx.playerId, npc: npcId ?? rest },
    };
  }

  if (verb === 'examine' || verb === 'x' || verb === '查看' || verb === '端详') {
    if (!rest) return { ok: false, error: '你想查看什么？' };
    const targetId =
      findNpcId(rest) ??
      findPropId(rest) ??
      findRoomItemId(rest) ??
      findInventoryItemId(rest) ??
      rest;
    return {
      ok: true,
      command: { type: 'examine', playerId: ctx.playerId, target: targetId },
    };
  }

  if (
    verb === 'take' ||
    verb === 'get' ||
    verb === '拾' ||
    verb === '拾取' ||
    verb === '拿'
  ) {
    if (!rest) return { ok: false, error: '你想拾取什么？' };
    const itemId = findRoomItemId(rest) ?? rest;
    return {
      ok: true,
      command: { type: 'take', playerId: ctx.playerId, item: itemId },
    };
  }

  if (verb === 'drop' || verb === '丢弃' || verb === '扔') {
    if (!rest) return { ok: false, error: '你想丢弃什么？' };
    const itemId = findInventoryItemId(rest) ?? rest;
    return {
      ok: true,
      command: {
        type: 'drop',
        playerId: ctx.playerId,
        item: itemId,
        count: 1,
      },
    };
  }

  if (
    verb === 'equip' ||
    verb === 'wield' ||
    verb === '装' ||
    verb === '穿' ||
    verb === '装备'
  ) {
    if (!rest) return { ok: false, error: '你想装备什么？' };
    const itemId = findInventoryItemId(rest) ?? rest;
    return {
      ok: true,
      command: { type: 'equip', playerId: ctx.playerId, item: itemId },
    };
  }

  if (verb === 'unequip' || verb === '卸' || verb === '脱' || verb === '卸下') {
    if (!rest) return { ok: false, error: '你想卸下哪一部位的装备？' };
    const slotByName = ctx.bundle.manifest.equipmentSlots.find(
      (s) => s.id === rest || s.name === rest,
    );
    return {
      ok: true,
      command: {
        type: 'unequip',
        playerId: ctx.playerId,
        slot: slotByName ? slotByName.id : rest,
      },
    };
  }

  if (verb === 'use' || verb === '使用' || verb === '用') {
    if (!rest) return { ok: false, error: '你想使用什么？' };
    const onMatch = rest.match(/^(.+?)\s+on\s+(.+)$/i);
    if (onMatch) {
      const itemQuery = onMatch[1]!.trim();
      const targetQuery = onMatch[2]!.trim();
      const itemId = findInventoryItemId(itemQuery) ?? itemQuery;
      const targetId =
        findPropId(targetQuery) ?? findNpcId(targetQuery) ?? targetQuery;
      return {
        ok: true,
        command: {
          type: 'useOn',
          playerId: ctx.playerId,
          item: itemId,
          target: targetId,
        },
      };
    }
    const itemId = findInventoryItemId(rest) ?? rest;
    return {
      ok: true,
      command: { type: 'use', playerId: ctx.playerId, item: itemId },
    };
  }

  // 支持中文格式：对 <目标> 用/使用 <物品>
  const cnUseOn = trimmed.match(/^对\s*(.+?)\s+(?:使用|用)\s+(.+)$/);
  if (cnUseOn) {
    const targetQuery = cnUseOn[1]!.trim();
    const itemQuery = cnUseOn[2]!.trim();
    const itemId = findInventoryItemId(itemQuery) ?? itemQuery;
    const targetId =
      findPropId(targetQuery) ?? findNpcId(targetQuery) ?? targetQuery;
    return {
      ok: true,
      command: {
        type: 'useOn',
        playerId: ctx.playerId,
        item: itemId,
        target: targetId,
      },
    };
  }

  if (verb === 'goto') {
    if (!rest) return { ok: false, error: '请指明目标房间 ID。' };
    return {
      ok: true,
      command: { type: 'debug.goto', playerId: ctx.playerId, room: rest },
    };
  }

  if (verb === 'give') {
    const itemQuery = tokens[1];
    if (!itemQuery) return { ok: false, error: '请指明物品 ID。' };
    const count = tokens[2] ? Number(tokens[2]) : undefined;
    return {
      ok: true,
      command: {
        type: 'debug.give',
        playerId: ctx.playerId,
        item: itemQuery,
        ...(count !== undefined && Number.isFinite(count) ? { count } : {}),
      },
    };
  }

  if (verb === 'setflag') {
    const flagName = tokens[1];
    if (!flagName) return { ok: false, error: '请指明标记名称。' };
    const val = tokens[2] !== undefined ? parseFlagValue(tokens[2]) : true;
    return {
      ok: true,
      command: {
        type: 'debug.setFlag',
        playerId: ctx.playerId,
        flag: flagName,
        value: val,
      },
    };
  }

  return { ok: false, error: `未能理解指令「${trimmed}」。` };
}
