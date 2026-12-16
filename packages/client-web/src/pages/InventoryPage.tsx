import type { InventoryCapacityInfo, PlayerInventoryView } from '@mud/engine-core';
import { InventoryPanel } from '../components/InventoryPanel';

export interface InventoryPageProps {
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

export function InventoryPage({
  items,
  capacity,
  pinnedItemIds,
  title = '行囊',
  onEquip,
  onUse,
  onDrop,
  onExamine,
  onToggleQuickItem,
}: InventoryPageProps) {
  return (
    <InventoryPanel
      items={items}
      capacity={capacity}
      pinnedItemIds={pinnedItemIds}
      title={title}
      onEquip={onEquip}
      onUse={onUse}
      onDrop={onDrop}
      onExamine={onExamine}
      onToggleQuickItem={onToggleQuickItem}
    />
  );
}
