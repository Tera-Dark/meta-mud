import { useState } from 'react';
import type { PlayerStatView, PlayerView, StatGroupId } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { ItemTitle } from './ItemTitle';
import { PortraitAvatar } from './PortraitAvatar';

export interface CharacterPanelProps {
  player: PlayerView;
  title?: string;
  onUnequip(slot: string): void;
  onBreakthrough?(): void;
  onOpenAppearance?(): void;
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

const BLOCKED_ACTION_LABELS: Record<string, string> = {
  combat_real: '生死搏斗',
  combat_spar: '武艺切磋',
  breakthrough: '闭关破境',
  practice: '演练修习',
  comprehend: '潜能参悟',
};

function formatCountdown(ticks: number): string {
  const safe = Math.max(0, Math.floor(ticks));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function CharacterPanel({
  player,
  title = '人物',
  onUnequip,
  onBreakthrough,
  onOpenAppearance,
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
  const activeStatuses = player.statuses ?? [];

  return (
    <section className="panel-scroll" aria-label={title}>
      {activeStatuses.length > 0 && (
        <div className="panel-section">
          <div className="panel-head-row">
            <h2 className="panel-heading">当前状态异常</h2>
            <span className="panel-subtitle">寻医问药或静养可解</span>
          </div>
          <div className="status-cards-stack">
            {activeStatuses.map((st) => (
              <div
                key={st.id}
                className={`status-detail-card status-detail-${st.severity}`}
              >
                <div className="status-detail-head">
                  <strong>⚠ {st.name}</strong>
                  <span className="status-timer-pill">
                    剩余 {formatCountdown(st.remainingTicks)}
                  </span>
                </div>
                <p className="entity-card-desc">{st.description}</p>
                {st.modifiers.length > 0 && (
                  <div className="modifier-tag-row">
                    {formatModifierTags(st.modifiers).map((tag) => (
                      <span key={tag} className="modifier-tag modifier-tag-debuff">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                {st.blockedActions.length > 0 && (
                  <p className="status-blocked-line">
                    受限行动：
                    {st.blockedActions
                      .map((act) => BLOCKED_ACTION_LABELS[act] ?? act)
                      .join('、')}
                  </p>
                )}
                {st.cureHint && (
                  <p className="status-cure-line">救治方式：{st.cureHint}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {(player.profile || player.appearance?.current) && (
        <div className="panel-section">
          <div className="panel-head-row">
            <h2 className="panel-heading">人物身世 · 侠客风采</h2>
            <div className="character-head-badges">
              {player.profile && (
                <span className="underworld-life-badge">
                  第 {player.profile.reincarnationCount} 世
                </span>
              )}
              {player.appearance && onOpenAppearance && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={onOpenAppearance}
                >
                  易容切换（{player.appearance.unlockedCount}/{player.appearance.totalCount}）
                </button>
              )}
            </div>
          </div>

          <div className="profile-origin-card character-hero-card">
            {player.appearance?.current && (
              <PortraitAvatar
                preset={player.appearance.current.preset}
                image={player.appearance.current.image}
                name={player.appearance.current.name}
                size="lg"
                accentColor={player.appearance.current.accentColor}
                badge={
                  player.appearance.current.badge ??
                  (player.appearance.current.beautyTier !== undefined
                    ? `${player.appearance.current.beautyTier}档`
                    : undefined)
                }
              />
            )}
            <div className="character-hero-meta">
              <div className="character-hero-name-row">
                <strong>{player.name}</strong>
                {player.appearance?.current && (
                  <span className="entity-card-hint">
                    容貌：{player.appearance.current.name}
                    {player.appearance.current.beautyLabel
                      ? `（${player.appearance.current.beautyLabel}）`
                      : ''}
                  </span>
                )}
              </div>
              {player.appearance?.current?.description && (
                <p className="character-hero-desc">
                  {player.appearance.current.description}
                </p>
              )}
              {player.profile && (
                <>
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
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {player.realm && (
        <div className="panel-section">
          <div className="panel-head-row">
            <h2 className="panel-heading">{player.realm.systemLabel}</h2>
            <span className="realm-step-chip">
              第 {player.realm.index + 1} / {player.realm.total} 阶
            </span>
          </div>

          <div className="realm-progression-card">
            <div className="realm-current-row">
              <div className="realm-current-title">
                <strong className="realm-name-badge">
                  {player.realm.current.name}
                </strong>
                {player.realm.current.title && (
                  <span className="clue-category-tag">
                    {player.realm.current.title}
                  </span>
                )}
              </div>
              {player.realm.current.modifiers.length > 0 && (
                <div className="modifier-tag-row">
                  {formatModifierTags(player.realm.current.modifiers).map((tag) => (
                    <span key={tag} className="modifier-tag">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <p className="realm-current-desc">
              {player.realm.current.description}
            </p>

            {player.realm.next ? (
              <div className="realm-next-box">
                <div className="realm-next-head">
                  <span className="realm-next-label">
                    下一境：<strong>{player.realm.next.name}</strong>
                    {player.realm.next.title
                      ? `（${player.realm.next.title}）`
                      : ''}
                  </span>
                  {onBreakthrough && (
                    <button
                      type="button"
                      className={
                        player.realm.canBreakthrough
                          ? 'btn btn-sm btn-primary'
                          : 'btn btn-sm'
                      }
                      disabled={!player.realm.canBreakthrough}
                      onClick={onBreakthrough}
                    >
                      {player.realm.actionLabel}
                    </button>
                  )}
                </div>

                {player.realm.next.modifiers.length > 0 && (
                  <p className="entity-card-hint">
                    突破后境界加成：
                    {formatModifierTags(player.realm.next.modifiers).join('、')}
                  </p>
                )}

                {(player.realm.checks.length > 0 ||
                  player.realm.costs.length > 0) && (
                  <ul className="realm-req-list">
                    {player.realm.checks.map((chk, idx) => (
                      <li
                        key={`chk-${idx}`}
                        className={chk.met ? 'realm-req-met' : 'realm-req-pending'}
                      >
                        <span>{chk.met ? '✓' : '○'}</span>
                        <span>{chk.text}</span>
                      </li>
                    ))}
                    {player.realm.costs.map((cost) => (
                      <li
                        key={`cost-${cost.statId}`}
                        className={cost.met ? 'realm-req-met' : 'realm-req-pending'}
                      >
                        <span>{cost.met ? '✓' : '○'}</span>
                        <span>
                          消耗 {cost.statName} {cost.amount}（当前{' '}
                          {Math.floor(cost.current)}）
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <p className="realm-max-banner">
                已臻本界至高境界，风范自成一宗！
              </p>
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
                                      [
                                      {src.sourceKind === 'equipment'
                                        ? '装备'
                                        : src.sourceKind === 'realm'
                                          ? '境界'
                                          : src.sourceKind === 'status'
                                            ? '状态'
                                            : '武学'}
                                      ] {src.sourceName}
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
