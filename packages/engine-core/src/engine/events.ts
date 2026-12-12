import type { FlagValue, Id, ItemDef, WorldBundle } from '../content/types';
import {
  type GameState,
  LOG_LIMIT,
  type LogStyle,
  type PlayerState,
} from '../state/types';
import { addToStacks, removeFromStacks } from '../systems/inventory';

export type GameEvent =
  | { type: 'log'; playerId: Id; text: string; style: LogStyle }
  | { type: 'playerMoved'; playerId: Id; from: Id; to: Id }
  | { type: 'roomVisited'; playerId: Id; room: Id }
  | { type: 'itemAdded'; playerId: Id; item: Id; count: number }
  | { type: 'itemRemoved'; playerId: Id; item: Id; count: number }
  | { type: 'roomItemAdded'; room: Id; item: Id; count: number }
  | { type: 'roomItemRemoved'; room: Id; item: Id; count: number }
  | { type: 'equipped'; playerId: Id; slot: Id; item: Id }
  | { type: 'unequipped'; playerId: Id; slot: Id; item: Id }
  | { type: 'statSet'; playerId: Id; stat: Id; value: number }
  | {
      type: 'flagSet';
      scope: 'player' | 'world';
      playerId?: Id;
      flag: Id;
      value: FlagValue;
    }
  | { type: 'timeAdvanced'; ticks: number };

export function requirePlayer(state: GameState, playerId: Id): PlayerState {
  if (!Object.hasOwn(state.players, playerId)) {
    throw new Error(`玩家不存在：${playerId}`);
  }
  const player = state.players[playerId];
  if (!player) {
    throw new Error(`玩家不存在：${playerId}`);
  }
  return player;
}

function requireItemDef(bundle: WorldBundle, itemId: Id): ItemDef {
  if (!Object.hasOwn(bundle.items, itemId)) {
    throw new Error(`未知物品：${itemId}`);
  }
  const def = bundle.items[itemId];
  if (!def) {
    throw new Error(`未知物品：${itemId}`);
  }
  return def;
}

function requireRoom(bundle: WorldBundle, roomId: Id): void {
  if (!Object.hasOwn(bundle.rooms, roomId)) {
    throw new Error(`未知房间：${roomId}`);
  }
}

/**
 * 将单个事件原地应用到游戏状态；这是唯一允许改变状态的入口（除随机数推进外）。
 */
export function applyEvent(
  state: GameState,
  bundle: WorldBundle,
  ev: GameEvent,
): void {
  switch (ev.type) {
    case 'log': {
      const player = requirePlayer(state, ev.playerId);
      player.log.push({
        tick: state.world.tick,
        text: ev.text,
        style: ev.style,
      });
      if (player.log.length > LOG_LIMIT) {
        player.log.splice(0, player.log.length - LOG_LIMIT);
      }
      return;
    }

    case 'playerMoved': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.to);
      player.room = ev.to;
      return;
    }

    case 'roomVisited': {
      const player = requirePlayer(state, ev.playerId);
      requireRoom(bundle, ev.room);
      player.visitedRooms[ev.room] = true;
      return;
    }

    case 'itemAdded': {
      const player = requirePlayer(state, ev.playerId);
      const def = requireItemDef(bundle, ev.item);
      addToStacks(player.inventory, def, ev.count);
      return;
    }

    case 'itemRemoved': {
      const player = requirePlayer(state, ev.playerId);
      removeFromStacks(player.inventory, ev.item, ev.count);
      return;
    }

    case 'roomItemAdded': {
      requireRoom(bundle, ev.room);
      const def = requireItemDef(bundle, ev.item);
      let stacks = Object.hasOwn(state.world.roomItems, ev.room)
        ? state.world.roomItems[ev.room]
        : undefined;
      if (!stacks) {
        stacks = [];
        state.world.roomItems[ev.room] = stacks;
      }
      addToStacks(stacks, def, ev.count);
      return;
    }

    case 'roomItemRemoved': {
      requireRoom(bundle, ev.room);
      const stacks = Object.hasOwn(state.world.roomItems, ev.room)
        ? state.world.roomItems[ev.room]
        : undefined;
      if (stacks) {
        removeFromStacks(stacks, ev.item, ev.count);
      }
      return;
    }

    case 'equipped': {
      const player = requirePlayer(state, ev.playerId);
      removeFromStacks(player.inventory, ev.item, 1);
      player.equipment[ev.slot] = ev.item;
      return;
    }

    case 'unequipped': {
      const player = requirePlayer(state, ev.playerId);
      const def = requireItemDef(bundle, ev.item);
      player.equipment[ev.slot] = null;
      addToStacks(player.inventory, def, 1);
      return;
    }

    case 'statSet': {
      const player = requirePlayer(state, ev.playerId);
      player.stats[ev.stat] = ev.value === 0 ? 0 : ev.value;
      return;
    }

    case 'flagSet': {
      if (ev.scope === 'world') {
        state.world.flags[ev.flag] = ev.value;
        return;
      }
      if (ev.playerId === undefined) {
        throw new Error('玩家标记缺少 playerId');
      }
      const player = requirePlayer(state, ev.playerId);
      player.flags[ev.flag] = ev.value;
      return;
    }

    case 'timeAdvanced': {
      state.world.tick += ev.ticks;
      return;
    }
  }
}
