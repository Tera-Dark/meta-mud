import { type FormEvent, useMemo, useState } from 'react';
import {
  type WorldBundle,
  rollBirthStats,
} from '@mud/engine-core';

export interface OriginCreationResult {
  playerName: string;
  identity?: string;
  originId?: string;
  talentIds: string[];
  rolledStats: Record<string, number>;
}

export interface OriginCreationFormProps {
  bundle: WorldBundle;
  initialSeed: number;
  reincarnationCount?: number;
  title?: string;
  initialName?: string;
  warningText?: string;
  busy?: boolean;
  submitLabel?: string;
  onCancel?(): void;
  onSubmit(result: OriginCreationResult): void;
}

/**
 * 轮回司诞生创角表单：支持世界通用五维掷骰、身份、出身与先天天赋搭配；
 * 若世界未配置 `lifecycle.birth`，自动回退为简洁名称输入表单。
 */
export function OriginCreationForm({
  bundle,
  initialSeed,
  reincarnationCount = 1,
  title,
  initialName,
  warningText,
  busy = false,
  submitLabel,
  onCancel,
  onSubmit,
}: OriginCreationFormProps) {
  const birth = bundle.manifest.lifecycle?.birth;
  const fallbackName = birth?.defaultName ?? '无名侠客';
  const [playerName, setPlayerName] = useState(initialName ?? fallbackName);
  const [rollSeed, setRollSeed] = useState(initialSeed);
  const [identity, setIdentity] = useState<string | undefined>(
    birth?.identities?.[0],
  );
  const [originId, setOriginId] = useState<string | undefined>(
    birth?.origins?.[0]?.id,
  );
  const [talentIds, setTalentIds] = useState<string[]>(() =>
    birth?.talents?.[0] ? [birth.talents[0].id] : [],
  );

  const rollResult = useMemo(
    () => rollBirthStats(bundle, rollSeed),
    [bundle, rollSeed],
  );

  const selectedOrigin = birth?.origins?.find((o) => o.id === originId);
  const maxTalents = birth?.maxTalents ?? 2;
  const selectedTalents = useMemo(
    () => (birth?.talents ?? []).filter((t) => talentIds.includes(t.id)),
    [birth, talentIds],
  );

  const finalBonuses = useMemo(() => {
    const bonuses: Record<string, number> = {};
    if (selectedOrigin?.statBonuses) {
      for (const [k, v] of Object.entries(selectedOrigin.statBonuses)) {
        bonuses[k] = (bonuses[k] ?? 0) + v;
      }
    }
    for (const t of selectedTalents) {
      if (t.statBonuses) {
        for (const [k, v] of Object.entries(t.statBonuses)) {
          bonuses[k] = (bonuses[k] ?? 0) + v;
        }
      }
    }
    return bonuses;
  }, [selectedOrigin, selectedTalents]);

  function toggleTalent(id: string) {
    setTalentIds((prev) => {
      if (prev.includes(id)) {
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= maxTalents) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const finalName = playerName.trim() || fallbackName;
    onSubmit({
      playerName: finalName,
      ...(identity ? { identity } : {}),
      ...(originId ? { originId } : {}),
      talentIds,
      rolledStats: rollResult.stats,
    });
  }

  const statNameMap = useMemo(
    () => new Map(bundle.manifest.stats.map((s) => [s.id, s.name])),
    [bundle.manifest.stats],
  );

  return (
    <form
      className="slot-form origin-form"
      aria-label={birth ? birth.realmName : '角色创建'}
      onSubmit={handleSubmit}
    >
      {title && <h2 className="panel-heading">{title}</h2>}

      {birth && (
        <div className="underworld-banner">
          <div className="underworld-banner-head">
            <span className="underworld-seal">{birth.realmName}</span>
            <span className="underworld-life-badge">第 {reincarnationCount} 世</span>
          </div>
          <p className="underworld-intro">{birth.realmIntro}</p>
          {birth.guideLine && (
            <p className="underworld-quote">
              {birth.guideName ? `「${birth.guideName}」：` : ''}
              {birth.guideLine}
            </p>
          )}
        </div>
      )}

      {warningText && <p className="menu-error">{warningText}</p>}

      <div className="origin-field-row">
        <label className="slot-form-label" htmlFor="slot-player-name">
          角色名称
        </label>
        <input
          id="slot-player-name"
          type="text"
          className="text-input"
          value={playerName}
          placeholder={fallbackName}
          onChange={(e) => setPlayerName(e.target.value)}
          autoFocus
        />
      </div>

      {birth?.identities && birth.identities.length > 0 && (
        <div className="origin-section">
          <span className="origin-section-title">身份称谓</span>
          <div className="origin-pill-row" role="group" aria-label="身份选择">
            {birth.identities.map((item) => (
              <button
                key={item}
                type="button"
                className={
                  identity === item
                    ? 'btn btn-sm btn-primary'
                    : 'btn btn-sm'
                }
                aria-pressed={identity === item}
                onClick={() => setIdentity(item)}
              >
                {item}
              </button>
            ))}
          </div>
        </div>
      )}

      {birth?.rollStats && birth.rollStats.length > 0 && (
        <div className="origin-section">
          <div className="origin-section-head">
            <span className="origin-section-title">
              先天命格（总点 {rollResult.total} · {rollResult.grade}）
            </span>
            <button
              type="button"
              className="btn btn-sm"
              disabled={busy}
              onClick={() => setRollSeed((s) => ((s + 7919) >>> 0) || 1)}
            >
              {birth.rerollLabel ?? '重掷命格'}
            </button>
          </div>
          <div className="origin-roll-grid">
            {birth.rollStats.map((def) => {
              const baseVal = rollResult.stats[def.stat] ?? 0;
              const addVal = finalBonuses[def.stat] ?? 0;
              return (
                <div key={def.stat} className="origin-roll-cell">
                  <span className="origin-roll-name">
                    {statNameMap.get(def.stat) ?? def.stat}
                  </span>
                  <strong className="origin-roll-val">
                    {baseVal}
                    {addVal !== 0 && (
                      <span className="origin-roll-bonus">
                        {addVal > 0 ? `+${addVal}` : addVal}
                      </span>
                    )}
                  </strong>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {birth?.origins && birth.origins.length > 0 && (
        <div className="origin-section">
          <span className="origin-section-title">择一出身</span>
          <div className="origin-card-grid" role="group" aria-label="出身选择">
            {birth.origins.map((orig) => {
              const active = orig.id === originId;
              return (
                <button
                  key={orig.id}
                  type="button"
                  aria-pressed={active}
                  className={
                    active
                      ? 'origin-choice-card origin-choice-active'
                      : 'origin-choice-card'
                  }
                  onClick={() => setOriginId(orig.id)}
                >
                  <div className="origin-choice-head">
                    <strong>{orig.name}</strong>
                    {orig.summary && (
                      <span className="origin-choice-sum">{orig.summary}</span>
                    )}
                  </div>
                  <p className="origin-choice-desc">{orig.description}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {birth?.talents && birth.talents.length > 0 && (
        <div className="origin-section">
          <div className="origin-section-head">
            <span className="origin-section-title">
              先天天赋（已选 {talentIds.length}/{maxTalents}）
            </span>
          </div>
          <div className="origin-talent-grid" role="group" aria-label="先天天赋">
            {birth.talents.map((tal) => {
              const picked = talentIds.includes(tal.id);
              return (
                <button
                  key={tal.id}
                  type="button"
                  aria-pressed={picked}
                  className={
                    picked
                      ? 'origin-talent-chip origin-talent-active'
                      : 'origin-talent-chip'
                  }
                  onClick={() => toggleTalent(tal.id)}
                >
                  <strong>{tal.name}</strong>
                  <span>{tal.description}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="slot-form-actions">
        <button
          type="submit"
          className="btn btn-primary"
          disabled={busy}
        >
          {submitLabel ?? birth?.confirmLabel ?? '进入江湖'}
        </button>
        {onCancel && (
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={onCancel}
          >
            取消
          </button>
        )}
      </div>
    </form>
  );
}
