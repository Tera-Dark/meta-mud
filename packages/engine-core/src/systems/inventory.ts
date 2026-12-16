import type { Id, ItemCategory, ItemDef, ItemStack, WorldBundle } from '../content/types';
import type { PlayerState } from '../state/types';

/**
 * 向物品堆列表中追加指定数量的物品，按可堆叠与最大堆叠数自动合并或分堆。
 */
export function addToStacks(
  stacks: ItemStack[],
  def: ItemDef,
  count: number,
): void {
  const wholeCount = Math.floor(count);
  if (!Number.isFinite(wholeCount) || wholeCount <= 0) {
    return;
  }

  let remaining = wholeCount;
  if (!def.stackable) {
    for (let i = 0; i < remaining; i++) {
      stacks.push({ item: def.id, count: 1 });
    }
    return;
  }

  const maxStack = Math.max(1, Math.floor(def.maxStack));
  for (const stack of stacks) {
    if (stack.item !== def.id || stack.count >= maxStack) {
      continue;
    }
    const add = Math.min(remaining, maxStack - stack.count);
    stack.count += add;
    remaining -= add;
    if (remaining === 0) {
      return;
    }
  }

  while (remaining > 0) {
    const add = Math.min(remaining, maxStack);
    stacks.push({ item: def.id, count: add });
    remaining -= add;
  }
}

/**
 * 从物品堆列表中移除至多 `count` 个指定物品，返回实际移除的数量。
 */
export function removeFromStacks(
  stacks: ItemStack[],
  item: Id,
  count: number,
): number {
  const wholeCount = Math.floor(count);
  if (!Number.isFinite(wholeCount) || wholeCount <= 0) {
    return 0;
  }

  let remaining = wholeCount;
  for (let i = stacks.length - 1; i >= 0 && remaining > 0; i--) {
    const stack = stacks[i];
    if (!stack || stack.item !== item) {
      continue;
    }
    const take = Math.min(stack.count, remaining);
    stack.count -= take;
    remaining -= take;
    if (stack.count <= 0) {
      stacks.splice(i, 1);
    }
  }

  return wholeCount - remaining;
}

/**
 * 统计物品堆列表中指定物品的总数量。
 */
export function countItem(stacks: readonly ItemStack[], item: Id): number {
  let total = 0;
  for (const stack of stacks) {
    if (stack.item === item) {
      total += stack.count;
    }
  }
  return total;
}

/**
 * 按物品 ID 合并统计堆列表中的有效数量，保持首次出现的顺序。
 */
export function groupStacksByItem(stacks: readonly ItemStack[]): ItemStack[] {
  const result: ItemStack[] = [];
  const byId = new Map<Id, ItemStack>();
  for (const stack of stacks) {
    if (stack.count <= 0) {
      continue;
    }
    const existing = byId.get(stack.item);
    if (existing) {
      existing.count += stack.count;
    } else {
      const merged: ItemStack = { item: stack.item, count: stack.count };
      byId.set(stack.item, merged);
      result.push(merged);
    }
  }
  return result;
}

export interface InventoryCapacityInfo {
  used: number;
  capacity: number;
  baseCapacity: number;
  bonusSlots: number;
  maxCapacity: number;
  remaining: number;
  isFull: boolean;
  canExpand: boolean;
  slotLabel: string;
}

/**
 * 推导物品默认分类（优先使用显式 category）。
 */
export function resolveItemCategory(def: ItemDef): ItemCategory {
  if (def.category) {
    return def.category;
  }
  if (def.slot) {
    return 'equipment';
  }
  if (def.consumable) {
    return 'consumable';
  }
  return 'misc';
}

/**
 * 统计当前背包占用的格子数（可堆叠物每类占 1 格，非堆叠物每件占 1 格）。
 */
export function countInventorySlots(
  bundle: WorldBundle,
  stacks: readonly ItemStack[],
): number {
  let slots = 0;
  for (const stack of groupStacksByItem(stacks)) {
    const def = Object.hasOwn(bundle.items, stack.item)
      ? bundle.items[stack.item]
      : undefined;
    if (def?.stackable) {
      slots += 1;
    } else {
      slots += Math.max(1, Math.floor(stack.count));
    }
  }
  return slots;
}

/**
 * 计算玩家当前行囊软上限、硬上限及占用情况；未配置行囊限制的世界返回 null。
 */
export function getInventoryCapacity(
  bundle: WorldBundle,
  player: PlayerState,
): InventoryCapacityInfo | null {
  const cfg = bundle.manifest.inventory;
  if (!cfg) {
    return null;
  }
  const baseCapacity = Math.max(1, Math.floor(cfg.baseSlots));
  const maxCapacity = Math.max(baseCapacity, Math.floor(cfg.maxSlots));
  const rawBonus = Math.max(0, Math.floor(player.inventoryBonusSlots ?? 0));
  const capacity = Math.min(maxCapacity, baseCapacity + rawBonus);
  const used = countInventorySlots(bundle, player.inventory);
  return {
    used,
    capacity,
    baseCapacity,
    bonusSlots: Math.max(0, capacity - baseCapacity),
    maxCapacity,
    remaining: Math.max(0, capacity - used),
    isFull: used >= capacity,
    canExpand: capacity < maxCapacity,
    slotLabel: cfg.slotLabel ?? '格',
  };
}

/**
 * 检查玩家行囊是否还能容纳指定物品与数量。
 */
export function canFitItems(
  bundle: WorldBundle,
  player: PlayerState,
  itemId: Id,
  count: number,
): { ok: true } | { ok: false; reason: string } {
  const cap = getInventoryCapacity(bundle, player);
  if (!cap) {
    return { ok: true };
  }
  const def = Object.hasOwn(bundle.items, itemId)
    ? bundle.items[itemId]
    : undefined;
  if (!def) {
    return { ok: true };
  }
  const needed = def.stackable
    ? countItem(player.inventory, itemId) > 0
      ? 0
      : 1
    : Math.max(1, Math.floor(count));
  if (needed <= 0 || cap.used + needed <= cap.capacity) {
    return { ok: true };
  }
  if (cap.canExpand) {
    return {
      ok: false,
      reason: `行囊空间不足（已用 ${cap.used}/${cap.capacity} ${cap.slotLabel}，需 ${needed} ${cap.slotLabel}），可先清理物品或使用扩容袋拓展（上限 ${cap.maxCapacity} ${cap.slotLabel}）。`,
    };
  }
  return {
    ok: false,
    reason: `行囊已达最大承载上限（${cap.used}/${cap.maxCapacity} ${cap.slotLabel}），无法再容纳更多物品。`,
  };
}
