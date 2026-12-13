import { resolveRarityDisplay } from '../utils/rarity';

export interface ItemTitleProps {
  name: string;
  rarity: string;
  rarityName?: string;
  rarityColor?: string;
  className?: string;
}

/**
 * 物品名称与稀有度徽章：按品阶自动区分字重与墨/玉/青/紫/金色彩。
 */
export function ItemTitle({
  name,
  rarity,
  rarityName,
  rarityColor,
  className = 'entity-card-name',
}: ItemTitleProps) {
  const display = resolveRarityDisplay(rarity, rarityName, rarityColor);

  return (
    <>
      <span
        className={`${className} ${display.tierClass}`}
        style={{
          color: display.color,
          fontWeight: display.weight,
        }}
      >
        {name}
      </span>
      <span
        className="rarity-badge"
        style={{
          color: display.color,
          borderColor: display.color,
        }}
      >
        {display.label}
      </span>
    </>
  );
}
