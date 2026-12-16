import type { DungeonView } from '@mud/engine-core';
import { ModalSheet } from './ModalSheet';
import { resolveBackdropSrc } from './SceneBackdrop';

export interface DungeonModalProps {
  dungeon: DungeonView;
  onEnter(dungeonId: string): void;
  onLeave(): void;
  onReset(): void;
  onClose(): void;
}

const DIFFICULTY_LABELS: Record<string, string> = {
  normal: '普通试炼',
  hard: '高难历练',
  nightmare: '绝境试炼',
  event: '限时活动',
};

/**
 * 独立秘境副本大厅弹窗：展示可挑战副本、首通/重复奖励、次数统计及秘境中一键重置/撤离操作。
 */
export function DungeonModal({
  dungeon,
  onEnter,
  onLeave,
  onReset,
  onClose,
}: DungeonModalProps) {
  return (
    <ModalSheet
      ariaLabel="秘境副本大厅"
      title="秘境试炼 · 独立副本"
      badge={dungeon.active ? '探索中' : `${dungeon.dungeons.length} 座秘境`}
      className="dungeon-modal"
      onClose={onClose}
    >
      <p className="entity-card-hint">
        踏入独立封闭的秘境空间闯关夺宝，不影响小镇探索进度；通关后可无限次重置重刷或随时撤离回原处。
      </p>

      {dungeon.active && (
        <section className="dungeon-active-banner" aria-label="当前秘境进度">
          <div className="dungeon-active-meta">
            <div className="dungeon-active-head">
              <strong>当前身处：{dungeon.active.name}</strong>
              <span
                className={
                  dungeon.active.clearedInRun
                    ? 'chip-tag chip-tag-done'
                    : 'chip-tag chip-tag-pending'
                }
              >
                {dungeon.active.clearedInRun ? '本轮已破关' : '闯关进行中'}
              </span>
            </div>
            <p className="entity-card-desc">
              撤离将返回「{dungeon.active.returnRoomName}」 · 历史累计通关{' '}
              {dungeon.active.clearCount} 次
            </p>
          </div>
          <div className="dungeon-active-actions">
            <button type="button" className="btn btn-sm" onClick={onReset}>
              重置本副本
            </button>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={onLeave}
            >
              撤离回镇
            </button>
          </div>
        </section>
      )}

      {!dungeon.enabled || dungeon.dungeons.length === 0 ? (
        <p className="empty-notice">当前世界尚未开放秘境副本。</p>
      ) : (
        <div className="dungeon-list">
          {dungeon.dungeons.map((item) => {
            const coverSrc = item.coverBackdrop
              ? resolveBackdropSrc({ kind: item.coverBackdrop })
              : null;
            return (
              <article
                key={item.id}
                className={[
                  'dungeon-card',
                  `dungeon-diff-${item.difficulty}`,
                  item.comingSoon ? 'dungeon-card-soon' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {coverSrc && (
                  <img
                    src={coverSrc}
                    alt=""
                    aria-hidden="true"
                    className="dungeon-card-cover"
                    loading="lazy"
                  />
                )}
                <div className="dungeon-card-body">
                  <div className="dungeon-card-head">
                    <div className="dungeon-card-title-row">
                      <strong>{item.name}</strong>
                      <span className="clue-category-tag">
                        {DIFFICULTY_LABELS[item.difficulty] ?? item.difficulty}
                      </span>
                      {item.recommendedRealmName && (
                        <span className="entity-card-hint">
                          推荐境界：{item.recommendedRealmName}
                        </span>
                      )}
                    </div>
                    <span className="dungeon-clear-badge">
                      {item.comingSoon
                        ? '筹备预留'
                        : item.clearCount > 0
                          ? `已通关 ${item.clearCount} 次`
                          : '尚未通关'}
                    </span>
                  </div>

                  <p className="entity-card-desc">{item.description}</p>

                  <div className="dungeon-rewards-box">
                    {item.firstClearSummary && (
                      <div className="dungeon-reward-line">
                        <span className="dungeon-reward-label">首通：</span>
                        <span>{item.firstClearSummary}</span>
                      </div>
                    )}
                    {item.repeatSummary && (
                      <div className="dungeon-reward-line">
                        <span className="dungeon-reward-label">常驻：</span>
                        <span>{item.repeatSummary}</span>
                      </div>
                    )}
                    {item.unlockAppearanceName && (
                      <div className="dungeon-reward-line">
                        <span className="dungeon-reward-label">头像：</span>
                        <span>解锁「{item.unlockAppearanceName}」</span>
                      </div>
                    )}
                  </div>

                  <div className="dungeon-card-foot">
                    {item.blockedReason ? (
                      <span className="appearance-unlock-hint">
                        {item.blockedReason}
                      </span>
                    ) : (
                      <span className="appearance-active-tag">
                        无每日次数限制 · 可随时重刷
                      </span>
                    )}
                    <button
                      type="button"
                      className={
                        item.canEnter ? 'btn btn-sm btn-primary' : 'btn btn-sm'
                      }
                      disabled={!item.canEnter}
                      onClick={() => onEnter(item.id)}
                    >
                      {item.comingSoon ? '即将开放' : '踏入秘境'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </ModalSheet>
  );
}
