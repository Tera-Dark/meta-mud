import { useMemo, useState } from 'react';
import type { PlayerAppearanceView } from '@mud/engine-core';
import { ModalSheet } from './ModalSheet';
import { PortraitAvatar } from './PortraitAvatar';

export interface AppearanceModalProps {
  appearance: PlayerAppearanceView;
  onSelect(appearanceId: string): void;
  onClose(): void;
}

type AppearanceFilterTab = 'all' | 'male' | 'female' | 'special';

/**
 * 人物容貌易容 / 头像图鉴弹窗：支持按男女十档颜值与特殊限定分类浏览、切换容貌与查看解锁条件。
 */
export function AppearanceModal({
  appearance,
  onSelect,
  onClose,
}: AppearanceModalProps) {
  const hasGendered = useMemo(
    () =>
      appearance.items.some(
        (i) => i.gender === 'male' || i.gender === 'female',
      ),
    [appearance.items],
  );
  const [tab, setTab] = useState<AppearanceFilterTab>('all');

  const counts = useMemo(() => {
    let male = 0;
    let female = 0;
    let special = 0;
    for (const item of appearance.items) {
      if (item.category === 'special') {
        special += 1;
      } else if (item.gender === 'male') {
        male += 1;
      } else if (item.gender === 'female') {
        female += 1;
      }
    }
    return { all: appearance.items.length, male, female, special };
  }, [appearance.items]);

  const filteredItems = useMemo(() => {
    return appearance.items.filter((item) => {
      if (tab === 'male') {
        return item.category === 'default' && item.gender === 'male';
      }
      if (tab === 'female') {
        return item.category === 'default' && item.gender === 'female';
      }
      if (tab === 'special') {
        return item.category === 'special';
      }
      return true;
    });
  }, [appearance.items, tab]);

  const tabOptions: Array<{ id: AppearanceFilterTab; label: string; count: number }> =
    hasGendered
      ? [
          { id: 'all', label: '全部', count: counts.all },
          { id: 'male', label: '男侠十档', count: counts.male },
          { id: 'female', label: '女侠十档', count: counts.female },
          { id: 'special', label: '特殊限定', count: counts.special },
        ]
      : [
          { id: 'all', label: '全部', count: counts.all },
          { id: 'special', label: '特殊限定', count: counts.special },
        ];

  return (
    <ModalSheet
      ariaLabel="人物容貌与头像"
      title="容貌图鉴 · 易容换装"
      badge={`${appearance.unlockedCount}/${appearance.totalCount}`}
      className="appearance-modal"
      onClose={onClose}
    >
      <p className="entity-card-hint">
        可随时切换男女十档容貌或已解锁的江湖名仕形象；通关秘境副本、突破境界、经历生死或参与限时活动可获得稀有头像。
      </p>

      <div className="inv-cat-tabs" role="tablist" aria-label="容貌分类">
        {tabOptions.map((opt) => (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={tab === opt.id}
            className={
              tab === opt.id ? 'inv-cat-tab inv-cat-tab-active' : 'inv-cat-tab'
            }
            onClick={() => setTab(opt.id)}
          >
            <span>{opt.label}</span>
            <span className="inv-cat-count">{opt.count}</span>
          </button>
        ))}
      </div>

      <div className="appearance-grid">
        {filteredItems.map((item) => {
          const isSpecial = item.category === 'special';
          const tierTag =
            item.beautyLabel ??
            (isSpecial ? item.sourceTag ?? '特殊形象' : '初始容貌');
          const badge =
            item.badge ??
            (item.beautyTier !== undefined
              ? `${item.beautyTier}档`
              : isSpecial
                ? '限定'
                : undefined);

          return (
            <div
              key={item.id}
              className={[
                'appearance-card',
                item.selected ? 'appearance-card-selected' : '',
                !item.unlocked ? 'appearance-card-locked' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="appearance-card-top">
                <PortraitAvatar
                  preset={item.preset}
                  image={item.image}
                  name={item.name}
                  size="lg"
                  accentColor={item.accentColor}
                  badge={badge}
                  locked={!item.unlocked}
                />
                <div className="appearance-card-meta">
                  <div className="appearance-card-title-row">
                    <strong>{item.name}</strong>
                    <span
                      className={
                        isSpecial || (item.beautyTier ?? 0) >= 8
                          ? 'clue-category-tag'
                          : 'entity-card-hint'
                      }
                    >
                      {tierTag}
                    </span>
                  </div>
                  <p className="appearance-card-desc">{item.description}</p>
                </div>
              </div>

              <div className="appearance-card-foot">
                {!item.unlocked ? (
                  <span className="appearance-unlock-hint">
                    解锁条件：{item.unlockHint ?? '完成特定江湖历练'}
                  </span>
                ) : item.selected ? (
                  <span className="appearance-active-tag">当前正使用此容貌</span>
                ) : (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => onSelect(item.id)}
                  >
                    换上此容貌
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </ModalSheet>
  );
}
