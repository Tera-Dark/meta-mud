export interface RarityDisplay {
  label: string;
  color: string;
  weight: number;
  tierClass: string;
}

const DEFAULT_RARITIES: Record<
  string,
  { label: string; color: string; weight: number }
> = {
  common: { label: '凡品', color: '#575049', weight: 500 },
  uncommon: { label: '良品', color: '#2f6f4e', weight: 600 },
  rare: { label: '精品', color: '#2b5c8f', weight: 700 },
  epic: { label: '珍品', color: '#73428c', weight: 700 },
  legendary: { label: '绝品', color: '#b57a1c', weight: 700 },
};

/**
 * 解析物品稀有度的中文名称、文字颜色与字重，优先采用世界清单定义并回退到默认武侠分阶。
 */
export function resolveRarityDisplay(
  rarity: string,
  rarityName?: string,
  rarityColor?: string,
): RarityDisplay {
  const fallback = Object.hasOwn(DEFAULT_RARITIES, rarity)
    ? DEFAULT_RARITIES[rarity]!
    : { label: rarity, color: '#575049', weight: 600 };

  return {
    label: rarityName ?? fallback.label,
    color: rarityColor ?? fallback.color,
    weight: fallback.weight,
    tierClass: `rarity-${rarity}`,
  };
}
