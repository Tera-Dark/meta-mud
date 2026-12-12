import type { Id, ItemDef, ItemStack } from '../content/types';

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
