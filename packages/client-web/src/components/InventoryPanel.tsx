import type { PlayerInventoryView } from '@mud/engine-core';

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
  return (
    <section className="panel-scroll" aria-label={title}>
      <h2 className="panel-heading">{title}</h2>
      {items.length === 0 ? (
        <p className="empty-notice">行囊空空如也</p>
      ) : (
        <ul className="inventory-list">
          {items.map((item) => (
            <li key={item.item} className="inventory-row">
              <div className="inventory-title">
                <span className="inventory-name">{item.name}</span>
                {item.count > 1 && (
                  <span className="inventory-count">×{item.count}</span>
                )}
              </div>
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
                  onClick={() => onExamine(item.item)}
                >
                  查看
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
