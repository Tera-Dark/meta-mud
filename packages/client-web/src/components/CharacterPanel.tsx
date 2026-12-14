import { useState } from 'react';
import type { PlayerStatView, PlayerView, StatGroupId } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { ItemTitle } from './ItemTitle';

export interface CharacterPanelProps {
  player: PlayerView;
  title?: string;
  onUnequip(slot: string): void;
}

const DEFAULT_GROUP_ORDER: readonly StatGroupId[] = [
  'vital',
  'primary',
  'combat',
  'progression',
  'economy',
  'social',
  'custom',
];

const DEFAULT_GROUP_LABELS: Record<StatGroupId, string> = {
  vital: '气血精元',
  primary: '基础禀赋',
  combat: '战斗攻防',
  progression: '成长历练',
  economy: '随身财货',
  social: '人脉声望',
  custom: '其他修为',
};

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return String(Number(value.toFixed(2)));
}

function formatStatValue(stat: PlayerStatView): string {
  if (stat.kind === 'resource') {
    return `${Math.floor(Math.max(0, stat.value))} / ${Math.floor(Math.max(0, stat.max ?? 0))}`;
  }
  const numStr = formatNumber(stat.value);
  return stat.format === 'percent' ? `${numStr}%` : numStr;
}

export function CharacterPanel({
  player,
  title = '人物',
  onUnequip,
}: CharacterPanelProps) {
  const [expandedStatId, setExpandedStatId] = useState<string | null>(null);

  const groupedStats = new Map<
    StatGroupId,
    { label: string; items: PlayerStatView[] }
  >();
  for (const stat of player.stats) {
    const existing = groupedStats.get(stat.group);
    if (existing) {
      existing.items.push(stat);
    } else {
      groupedStats.set(stat.group, {
        label: stat.groupLabel ?? DEFAULT_GROUP_LABELS[stat.group] ?? '属性',
        items: [stat],
      });
    }
  }

  const orderedGroups = DEFAULT_GROUP_ORDER.filter((g) => groupedStats.has(g));

  return (
    <section className="panel-scroll" aria-label={title}>
      {player.profile && (
        <div className="panel-section">
          <div className="panel-head-row">
            <h2 className="panel-heading">人物身世 · 轮回纪要</h2>
            <span className="underworld-life-badge">
              第 {player.profile.reincarnationCount} 世
            </span>
          </div>
          <div className="profile-origin-card">
            <div className="profile-origin-tags">
              {player.profile.identity && (
                <span className="clue-category-tag">
                  身份：{player.profile.identity}
                </span>
              )}
              {player.profile.originName && (
                <span className="clue-category-tag">
                  出身：{player.profile.originName}
                </span>
              )}
              {player.profile.deathCount > 0 && (
                <span className="entity-card-hint">
                  曾入往生 {player.profile.deathCount} 次
                </span>
              )}
            </div>
            {player.profile.talentNames.length > 0 && (
              <div className="modifier-tag-row">
                {player.profile.talentNames.map((tName) => (
                  <span key={tName} className="modifier-tag">
                    天赋 · {tName}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="panel-section">
        <div className="panel-head-row">
          <h2 className="panel-heading">人物属性</h2>
          <span className="panel-subtitle">点击任意属性查看来源拆解</span>
        </div>

        <div className="stat-groups-stack">
          {orderedGroups.map((groupId) => {
            const group = groupedStats.get(groupId)!;
            return (
              <div key={groupId} className="stat-group-block">
                <h3 className="stat-group-title">{group.label}</h3>
                <dl className="stat-list">
                  {group.items.map((stat) => {
                    const isOpen = expandedStatId === stat.id;
                    const hasBonus =
                      stat.kind !== 'resource' && Math.abs(stat.bonusValue) > 0.001;
                    return (
                      <div key={stat.id} className="stat-row-wrap">
                        <button
                          type="button"
                          className={
                            isOpen
                              ? 'stat-row stat-row-btn stat-row-open'
                              : 'stat-row stat-row-btn'
                          }
                          aria-expanded={isOpen}
                          onClick={() =>
                            setExpandedStatId(isOpen ? null : stat.id)
                          }
                        >
                          <dt className="stat-name">
                            <span>{stat.name}</span>
                            {hasBonus && (
                              <span className="stat-bonus-chip">
                                {stat.bonusValue > 0 ? '+' : ''}
                                {formatNumber(stat.bonusValue)}
                              </span>
                            )}
                          </dt>
                          <dd className="stat-val">{formatStatValue(stat)}</dd>
                        </button>

                        {isOpen && (
                          <div className="stat-breakdown-card">
                            {stat.description && (
                              <p className="stat-breakdown-desc">
                                {stat.description}
                              </p>
                            )}
                            {stat.kind !== 'resource' && (
                              <div className="stat-breakdown-math">
                                基础 {formatNumber(stat.baseValue)}
                                {stat.format === 'percent' ? '%' : ''}
                                {hasBonus &&
                                  ` ${stat.bonusValue >= 0 ? '+' : ''} 加成 ${formatNumber(stat.bonusValue)}${stat.format === 'percent' ? '%' : ''}`}
                              </div>
                            )}
                            {stat.sources.length > 0 ? (
                              <ul className="stat-source-list">
                                {stat.sources.map((src, idx) => (
                                  <li key={`${src.sourceId}-${idx}`} className="stat-source-item">
                                    <span>
                                      [{src.sourceKind === 'equipment' ? '装备' : '武学'}]{' '}
                                      {src.sourceName}
                                    </span>
                                    <span>
                                      {src.add !== undefined
                                        ? `${src.add >= 0 ? '+' : ''}${formatNumber(src.add)}`
                                        : ''}
                                      {src.mul !== undefined
                                        ? ` ${src.mul >= 0 ? '+' : ''}${Math.round(src.mul * 100)}%`
                                        : ''}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            ) : (
                              <span className="stat-no-sources">
                                暂无额外装备或武学加成
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </dl>
              </div>
            );
          })}
        </div>
      </div>

      <div className="panel-section">
        <h2 className="panel-heading">装备栏位</h2>
        {player.equipment.length === 0 ? (
          <p className="empty-notice">此世界暂无装备栏位</p>
        ) : (
          <ul className="equipment-list">
            {player.equipment.map((eq) => {
              const modTags = eq.item
                ? formatModifierTags(eq.item.modifiers)
                : [];
              return (
                <li key={eq.slot} className="equipment-row">
                  <div className="equipment-main">
                    <div className="equipment-head">
                      <div className="equipment-info">
                        <span className="equipment-slot-name">{eq.slotName}</span>
                        {eq.item ? (
                          <ItemTitle
                            name={eq.item.name}
                            rarity={eq.item.rarity}
                            rarityName={eq.item.rarityName}
                            rarityColor={eq.item.rarityColor}
                            className="equipment-item-name"
                          />
                        ) : (
                          <span className="equipment-item-empty">空</span>
                        )}
                      </div>
                      {eq.item && (
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onUnequip(eq.slot)}
                        >
                          卸下
                        </button>
                      )}
                    </div>
                    {eq.item && (
                      <>
                        <p className="entity-card-desc">{eq.item.description}</p>
                        {modTags.length > 0 && (
                          <div className="modifier-tag-row">
                            {modTags.map((tag) => (
                              <span key={tag} className="modifier-tag">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
