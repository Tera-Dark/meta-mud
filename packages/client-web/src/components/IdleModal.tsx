import { useMemo, useState } from 'react';
import type { IdleView } from '@mud/engine-core';
import { ModalSheet } from './ModalSheet';

export interface IdleModalProps {
  idle: IdleView;
  onStart(activityId: string): void;
  onStop(): void;
  onClose(): void;
}

type IdleCategoryTab = 'all' | 'meditate' | 'gather' | 'train' | 'craft';

const CATEGORY_LABELS: Record<IdleCategoryTab, string> = {
  all: '全部项目',
  meditate: '打坐吐纳',
  gather: '采矿采集',
  train: '演武打桩',
  craft: '药庐营生',
};

function formatElapsed(ticks: number): string {
  const safe = Math.max(0, Math.floor(ticks));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}时${String(mins).padStart(2, '0')}分`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * 挂机修炼与自动营生弹窗：支持打坐练功、后山采矿、演武打桩与切后台自动补算。
 */
export function IdleModal({ idle, onStart, onStop, onClose }: IdleModalProps) {
  const [cat, setCat] = useState<IdleCategoryTab>('all');

  const filtered = useMemo(() => {
    if (cat === 'all') return idle.activities;
    return idle.activities.filter((a) => a.category === cat);
  }, [idle.activities, cat]);

  return (
    <ModalSheet
      ariaLabel="挂机修炼与营生"
      title="挂机锻炼 · 自动结算"
      badge={idle.active ? '修炼中' : '随时开启'}
      className="idle-modal"
      onClose={onClose}
    >
      <p className="entity-card-hint">
        择一门挂机项目开启后，系统将随时间流逝或切后台离线持续自动结算修为、银两与矿药材料（无每日次数限制；主动移动或开战时将自动稳妥收功）。
      </p>

      {idle.active && (
        <section className="idle-active-card" aria-label="当前挂机状态">
          <div className="idle-active-head">
            <div>
              <strong>正在挂机：{idle.active.name}</strong>
              <span className="idle-elapsed-badge">
                已历时 {formatElapsed(idle.active.elapsedTicks)} · 已结{' '}
                {idle.active.totalCycles} 轮
              </span>
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={onStop}>
              收功结算
            </button>
          </div>

          <div
            className="idle-progress-track"
            role="progressbar"
            aria-label="当前挂机周期进度"
            aria-valuenow={idle.active.progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="idle-progress-fill"
              style={{ width: `${idle.active.progressPercent}%` }}
            />
          </div>

          <div className="idle-active-foot">
            <span className="entity-card-hint">
              距下轮结算约 {idle.active.ticksToNextCycle} 秒 · {idle.active.rewardSummary}
            </span>
          </div>

          {(idle.active.accumulatedStats.length > 0 ||
            idle.active.accumulatedSkillXp > 0 ||
            idle.active.accumulatedItems.length > 0) && (
            <div className="modifier-tag-row">
              {idle.active.accumulatedStats.map((st) => (
                <span key={st.id} className="modifier-tag">
                  {st.name} +{st.amount}
                </span>
              ))}
              {idle.active.accumulatedSkillXp > 0 && (
                <span className="modifier-tag">
                  技艺熟练 +{idle.active.accumulatedSkillXp}
                </span>
              )}
              {idle.active.accumulatedItems.map((it) => (
                <span key={it.id} className="modifier-tag">
                  {it.name} ×{it.count}
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="inv-cat-tabs" role="tablist" aria-label="挂机类别">
        {(Object.keys(CATEGORY_LABELS) as IdleCategoryTab[]).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={cat === key}
            className={cat === key ? 'inv-cat-tab inv-cat-tab-active' : 'inv-cat-tab'}
            onClick={() => setCat(key)}
          >
            {CATEGORY_LABELS[key]}
          </button>
        ))}
      </div>

      {!idle.enabled || filtered.length === 0 ? (
        <p className="empty-notice">暂无此类挂机项目。</p>
      ) : (
        <div className="idle-list">
          {filtered.map((act) => (
            <article
              key={act.id}
              className={act.active ? 'idle-card idle-card-active' : 'idle-card'}
            >
              <div className="idle-card-head">
                <div className="idle-card-title-row">
                  <strong>{act.name}</strong>
                  <span className="clue-category-tag">
                    每 {act.cycleTicks} 秒一轮
                  </span>
                  <span
                    className={
                      act.allowWhileWeakened
                        ? 'chip-tag chip-tag-done'
                        : 'entity-card-hint'
                    }
                  >
                    {act.allowWhileWeakened ? '虚弱期可用' : '需健旺体魄'}
                  </span>
                </div>
              </div>

              <p className="entity-card-desc">{act.description}</p>
              <p className="idle-reward-summary">{act.rewardSummary}</p>

              <div className="idle-card-foot">
                {act.blockedReason ? (
                  <span className="appearance-unlock-hint">{act.blockedReason}</span>
                ) : act.active ? (
                  <span className="appearance-active-tag">正在挂机修炼中</span>
                ) : (
                  <span className="entity-card-hint">
                    {act.recommendedRoomName
                      ? `推荐地点：${act.recommendedRoomName}`
                      : '随地即可静坐开启'}
                  </span>
                )}

                {act.active ? (
                  <button type="button" className="btn btn-sm" onClick={onStop}>
                    收功
                  </button>
                ) : (
                  <button
                    type="button"
                    className={
                      act.canStart ? 'btn btn-sm btn-primary' : 'btn btn-sm'
                    }
                    disabled={!act.canStart}
                    onClick={() => onStart(act.id)}
                  >
                    {idle.active ? '切换至此' : '开始挂机'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </ModalSheet>
  );
}
