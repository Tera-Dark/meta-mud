import { useMemo, useState } from 'react';
import type {
  InventoryCapacityInfo,
  ItemCategory,
  PlayerInventoryView,
} from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { isProtectedQuestItem } from '../utils/itemTags';
import { ItemTitle } from './ItemTitle';

export interface InventoryPanelProps {
  items: readonly PlayerInventoryView[];
  capacity?: InventoryCapacityInfo;
  pinnedItemIds?: ReadonlySet<string>;
  title?: string;
  onEquip(itemId: string): void;
  onUse(itemId: string): void;
  onDrop(itemId: string): void;
  onExamine(itemId: string): void;
  onToggleQuickItem?(item: PlayerInventoryView): void;
}

type CategoryFilter = 'all' | ItemCategory;

const CATEGORY_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'equipment', label: '装备' },
  { id: 'consumable', label: '药物' },
  { id: 'misc', label: '杂物' },
];

function resolveCategory(item: PlayerInventoryView): ItemCategory {
  if (item.category) return item.category;
  if (item.equippable) return 'equipment';
  if (item.usable) return 'consumable';
  return 'misc';
}

export function InventoryPanel({
  items,
  capacity,
  pinnedItemIds,
  title = '行囊',
  onEquip,
  onUse,
  onDrop,
  onExamine,
  onToggleQuickItem,
}: InventoryPanelProps) {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const inspectedItem = inspectedId
    ? items.find((it) => it.item === inspectedId)
    : undefined;

  const categoryCounts = useMemo(() => {
    const counts: Record<CategoryFilter, number> = {
      all: items.length,
      equipment: 0,
      consumable: 0,
      misc: 0,
    };
    for (const item of items) {
      counts[resolveCategory(item)] += 1;
    }
    return counts;
  }, [items]);

  const filteredItems = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (categoryFilter !== 'all' && resolveCategory(item) !== categoryFilter) {
        return false;
      }
      if (!keyword) {
        return true;
      }
      const inName = item.name.toLowerCase().includes(keyword);
      const inDesc = item.description.toLowerCase().includes(keyword);
      const inTags = item.tags.some((t) => t.toLowerCase().includes(keyword));
      return inName || inDesc || inTags;
    });
  }, [items, categoryFilter, searchQuery]);

  function handleInspect(item: PlayerInventoryView) {
    setInspectedId(item.item);
    onExamine(item.item);
  }

  const capRatio = capacity
    ? Math.min(100, Math.round((capacity.used / Math.max(1, capacity.capacity)) * 100))
    : 0;
  const capTone = !capacity
    ? 'normal'
    : capacity.isFull
      ? 'full'
      : capRatio >= 80
        ? 'warn'
        : 'normal';

  return (
    <section className="panel-scroll" aria-label={title}>
      <h2 className="panel-heading">{title}</h2>

      {capacity && (
        <div
          className={`inv-capacity-card inv-capacity-${capTone}`}
          aria-label="行囊容量"
        >
          <div className="inv-capacity-head">
            <span className="inv-capacity-label">
              行囊负重：
              <strong>
                {capacity.used}/{capacity.capacity} {capacity.slotLabel}
              </strong>
              {capacity.bonusSlots > 0 && (
                <em className="inv-capacity-bonus">
                  （已扩容 +{capacity.bonusSlots}）
                </em>
              )}
            </span>
            <span className="inv-capacity-max">
              硬上限 {capacity.maxCapacity} {capacity.slotLabel}
            </span>
          </div>
          <div className="inv-capacity-track" role="progressbar" aria-valuenow={capacity.used} aria-valuemin={0} aria-valuemax={capacity.capacity}>
            <div
              className="inv-capacity-fill"
              style={{ width: `${capRatio}%` }}
            />
          </div>
          {capacity.isFull && (
            <p className="inv-capacity-hint">
              {capacity.canExpand
                ? '行囊已满，可通过百宝囊道具或突破境界拓展容量。'
                : '行囊已达世界最高承载硬上限，需先整理或使用消耗品。'}
            </p>
          )}
        </div>
      )}

      {items.length > 0 && (
        <div className="inv-toolbar">
          <div className="inv-cat-tabs" role="tablist" aria-label="行囊分类">
            {CATEGORY_TABS.map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={active ? 'inv-cat-tab inv-cat-tab-active' : 'inv-cat-tab'}
                  onClick={() => setCategoryFilter(tab.id)}
                >
                  <span>{tab.label}</span>
                  <span className="inv-cat-count">{categoryCounts[tab.id]}</span>
                </button>
              );
            })}
          </div>
          <div className="inv-search-wrap">
            <input
              type="search"
              className="inv-search-input"
              aria-label="搜索行囊物品"
              placeholder="搜索物品名称、标签或用途…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={() => setSearchQuery('')}
              >
                清空
              </button>
            )}
          </div>
        </div>
      )}

      {inspectedItem && (
        <section className="inspect-banner" aria-label="物品详览">
          <div className="inspect-banner-head">
            <div className="entity-card-title">
              <ItemTitle
                name={inspectedItem.name}
                rarity={inspectedItem.rarity}
                rarityName={inspectedItem.rarityName}
                rarityColor={inspectedItem.rarityColor}
              />
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setInspectedId(null)}
            >
              收起
            </button>
          </div>
          <p className="entity-card-desc">{inspectedItem.description}</p>
        </section>
      )}

      {items.length === 0 ? (
        <p className="empty-notice">行囊空空如也</p>
      ) : filteredItems.length === 0 ? (
        <div className="inv-empty-filter">
          <p className="empty-notice">当前分类或关键词下暂无匹配物品</p>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setCategoryFilter('all');
              setSearchQuery('');
            }}
          >
            显示全部物品
          </button>
        </div>
      ) : (
        <ul className="inventory-list">
          {filteredItems.map((item) => {
            const modTags = formatModifierTags(item.modifiers);
            const protectedItem = isProtectedQuestItem(item.tags);
            return (
              <li key={item.item} className="inventory-row">
                <div className="inventory-title">
                  <ItemTitle
                    name={item.name}
                    rarity={item.rarity}
                    rarityName={item.rarityName}
                    rarityColor={item.rarityColor}
                    className="inventory-name"
                  />
                  {item.count > 1 && (
                    <span className="inventory-count">×{item.count}</span>
                  )}
                  {item.slotName && (
                    <span className="item-meta-tag">部位：{item.slotName}</span>
                  )}
                  {item.tags.map((tag) => (
                    <span key={tag} className="item-meta-tag">
                      {tag}
                    </span>
                  ))}
                </div>

                <p className="entity-card-desc">{item.description}</p>

                {modTags.length > 0 && (
                  <div className="modifier-tag-row">
                    {modTags.map((tag) => (
                      <span key={tag} className="modifier-tag">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="inventory-actions">
                  {item.equippable && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onEquip(item.item)}
                    >
                      装备
                    </button>
                  )}
                  {item.usable && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onUse(item.item)}
                    >
                      使用
                    </button>
                  )}
                  {item.usable && onToggleQuickItem && (
                    <button
                      type="button"
                      className={
                        pinnedItemIds?.has(item.item)
                          ? 'btn btn-sm btn-quick-pinned'
                          : 'btn btn-sm'
                      }
                      aria-pressed={Boolean(pinnedItemIds?.has(item.item))}
                      title={
                        pinnedItemIds?.has(item.item)
                          ? '点击从快捷功架移出'
                          : '点击置顶到左侧快捷功架最显眼处'
                      }
                      onClick={() => onToggleQuickItem(item)}
                    >
                      {pinnedItemIds?.has(item.item) ? '已置快捷 ★' : '设为快捷'}
                    </button>
                  )}
                  {!protectedItem && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => onDrop(item.item)}
                    >
                      丢弃
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => handleInspect(item)}
                  >
                    查看
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
