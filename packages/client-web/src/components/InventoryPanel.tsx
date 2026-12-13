import { useState } from 'react';
import type { PlayerInventoryView } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { ItemTitle } from './ItemTitle';

export interface InventoryPanelProps {
  items: readonly PlayerInventoryView[];
  title?: string;
  onEquip(itemId: string): void;
  onUse(itemId: string): void;
  onDrop(itemId: string): void;
  onExamine(itemId: string): void;
}

export function InventoryPanel({
  items,
  title = '行囊',
  onEquip,
  onUse,
  onDrop,
  onExamine,
}: InventoryPanelProps) {
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const inspectedItem = inspectedId
    ? items.find((it) => it.item === inspectedId)
    : undefined;

  function handleInspect(item: PlayerInventoryView) {
    setInspectedId(item.item);
    onExamine(item.item);
  }

  return (
    <section className="panel-scroll" aria-label={title}>
      <h2 className="panel-heading">{title}</h2>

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
      ) : (
        <ul className="inventory-list">
          {items.map((item) => {
            const modTags = formatModifierTags(item.modifiers);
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
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onDrop(item.item)}
                  >
                    丢弃
                  </button>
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
