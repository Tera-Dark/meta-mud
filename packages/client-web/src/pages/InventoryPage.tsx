import type { PlayerInventoryView } from '@mud/engine-core';
import { InventoryPanel } from '../components/InventoryPanel';

export interface InventoryPageProps {
  items: readonly PlayerInventoryView[];
  title?: string;
  onEquip(itemId: string): void;
  onUse(itemId: string): void;
  onDrop(itemId: string): void;
  onExamine(itemId: string): void;
}

export function InventoryPage({
  items,
  title = '行囊',
  onEquip,
  onUse,
  onDrop,
  onExamine,
}: InventoryPageProps) {
  return (
    <InventoryPanel
      items={items}
      title={title}
      onEquip={onEquip}
      onUse={onUse}
      onDrop={onDrop}
      onExamine={onExamine}
    />
  );
}
