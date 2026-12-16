const PROTECTED_ITEM_TAGS = new Set(['关键道具', '信物', 'quest', 'key']);

/**
 * 判断道具是否为关键任务/剧情信物（行囊不可丢弃、NPC 不可随意赠予）。
 */
export function isProtectedQuestItem(tags: readonly string[]): boolean {
  return tags.some((tag) => PROTECTED_ITEM_TAGS.has(tag));
}
