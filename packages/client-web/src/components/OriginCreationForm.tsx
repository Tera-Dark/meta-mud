import { type FormEvent, useMemo, useState } from 'react';
import {
  type WorldBundle,
  rollBirthStats,
} from '@mud/engine-core';
import { PortraitAvatar } from './PortraitAvatar';

export interface OriginCreationResult {
  playerName: string;
  identity?: string;
  originId?: string;
  appearanceId?: string;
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
 * 轮回司诞生创角表单：支持世界通用五维掷骰、身份、出身、男女十档颜值相貌选取与先天天赋搭配；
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
  const defaultAppearances = useMemo(
    () => (bundle.manifest.appearances ?? []).filter((a) => a.category === 'default'),
    [bundle.manifest.appearances],
  );
  const hasGenderedAppearances = useMemo(
    () =>
      defaultAppearances.some(
        (a) => a.gender === 'male' || a.gender === 'female',
      ),
    [defaultAppearances],
  );

  const fallbackName = birth?.defaultName ?? '无名侠客';
  const [playerName, setPlayerName] = useState(initialName ?? fallbackName);
  const [rollSeed, setRollSeed] = useState(initialSeed);
  const [prevRollSeed, setPrevRollSeed] = useState<number | null>(null);
  const [focusedRollStat, setFocusedRollStat] = useState<string | null>(
    () => birth?.rollStats?.[0]?.stat ?? null,
  );
  const [identity, setIdentity] = useState<string | undefined>(
    birth?.identities?.[0],
  );
  const [genderFilter, setGenderFilter] = useState<'male' | 'female' | 'all'>(() =>
    hasGenderedAppearances ? 'male' : 'all',
  );
  const [originId, setOriginId] = useState<string | undefined>(
    birth?.origins?.[0]?.id,
  );
  const [appearanceId, setAppearanceId] = useState<string | undefined>(() => {
    const maleMid = defaultAppearances.find(
      (a) => a.gender === 'male' && a.beautyTier === 6,
    );
    return maleMid?.id ?? defaultAppearances[0]?.id;
  });
  const [talentIds, setTalentIds] = useState<string[]>(() =>
    birth?.talents?.[0] ? [birth.talents[0].id] : [],
  );

  const visibleAppearances = useMemo(() => {
    if (!hasGenderedAppearances || genderFilter === 'all') {
      return defaultAppearances;
    }
    const list = defaultAppearances.filter((a) => a.gender === genderFilter);
    return list.length > 0 ? list : defaultAppearances;
  }, [defaultAppearances, genderFilter, hasGenderedAppearances]);

  const selectedAppearance = useMemo(
    () =>
      defaultAppearances.find((a) => a.id === appearanceId) ??
      visibleAppearances[0],
    [defaultAppearances, visibleAppearances, appearanceId],
  );

  const rollResult = useMemo(
    () => rollBirthStats(bundle, rollSeed),
    [bundle, rollSeed],
  );

  const selectedOrigin = birth?.origins?.find((o) => o.id === originId);
  const maxTalents = Math.max(1, birth?.maxTalents ?? 1);
  const isSingleTalent = maxTalents === 1;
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

  function handleSelectIdentity(nextIdentity: string) {
    setIdentity(nextIdentity);
    if (!hasGenderedAppearances) return;
    if (nextIdentity.includes('女')) {
      setGenderFilter('female');
      const curTier = selectedAppearance?.beautyTier ?? 6;
      const match =
        defaultAppearances.find(
          (a) => a.gender === 'female' && a.beautyTier === curTier,
        ) ?? defaultAppearances.find((a) => a.gender === 'female');
      if (match) setAppearanceId(match.id);
    } else if (nextIdentity.includes('男')) {
      setGenderFilter('male');
      const curTier = selectedAppearance?.beautyTier ?? 6;
      const match =
        defaultAppearances.find(
          (a) => a.gender === 'male' && a.beautyTier === curTier,
        ) ?? defaultAppearances.find((a) => a.gender === 'male');
      if (match) setAppearanceId(match.id);
    }
  }

  function handleSwitchGender(nextGender: 'male' | 'female' | 'all') {
    setGenderFilter(nextGender);
    if (nextGender === 'all') return;
    const pool = defaultAppearances.filter((a) => a.gender === nextGender);
    if (pool.length === 0) return;
    if (selectedAppearance?.gender !== nextGender) {
      const targetTier = selectedAppearance?.beautyTier ?? 6;
      const matched = pool.find((a) => a.beautyTier === targetTier) ?? pool[0];
      if (matched) setAppearanceId(matched.id);
    }
  }

  function handleRandomAppearance() {
    if (visibleAppearances.length <= 1) return;
    const curIdx = visibleAppearances.findIndex((a) => a.id === selectedAppearance?.id);
    const step = (rollSeed % Math.max(1, visibleAppearances.length - 1)) + 1;
    const nextIdx = (Math.max(0, curIdx) + step) % visibleAppearances.length;
    setAppearanceId(visibleAppearances[nextIdx]!.id);
    setRollSeed((s) => ((s + 3571) >>> 0) || 1);
  }

  function toggleTalent(id: string) {
    setTalentIds((prev) => {
      if (isSingleTalent) {
        return [id];
      }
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
    const resolvedAppearanceId = selectedAppearance?.id ?? appearanceId;
    onSubmit({
      playerName: finalName,
      ...(identity ? { identity } : {}),
      ...(originId ? { originId } : {}),
      ...(resolvedAppearanceId ? { appearanceId: resolvedAppearanceId } : {}),
      talentIds,
      rolledStats: rollResult.stats,
    });
  }

  const statNameMap = useMemo(
    () => new Map(bundle.manifest.stats.map((s) => [s.id, s.name])),
    [bundle.manifest.stats],
  );
  const statDescMap = useMemo(
    () => new Map(bundle.manifest.stats.map((s) => [s.id, s.description ?? ''])),
    [bundle.manifest.stats],
  );
  const activeRollStatId = focusedRollStat ?? birth?.rollStats?.[0]?.stat ?? null;
  const activeRollStatDesc = activeRollStatId
    ? statDescMap.get(activeRollStatId)
    : undefined;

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

      <div className="origin-two-col">
        <div className="origin-col-left">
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
                    onClick={() => handleSelectIdentity(item)}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          )}

          {defaultAppearances.length > 0 && (
            <div className="origin-section">
              <div className="origin-section-head">
                <span className="origin-section-title">
                  初始容貌（男女十档颜值）
                </span>
                <div className="origin-roll-actions">
                  {hasGenderedAppearances && (
                    <>
                      <button
                        type="button"
                        className={
                          genderFilter === 'male' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                        }
                        onClick={() => handleSwitchGender('male')}
                      >
                        男十档
                      </button>
                      <button
                        type="button"
                        className={
                          genderFilter === 'female' ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                        }
                        onClick={() => handleSwitchGender('female')}
                      >
                        女十档
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className="btn btn-xs"
                    disabled={busy}
                    onClick={handleRandomAppearance}
                  >
                    随机相貌
                  </button>
                </div>
              </div>

              {selectedAppearance && (
                <div className="origin-appearance-preview">
                  <PortraitAvatar
                    preset={selectedAppearance.preset}
                    image={selectedAppearance.image}
                    name={selectedAppearance.name}
                    size="xl"
                    accentColor={selectedAppearance.accentColor}
                    badge={
                      selectedAppearance.beautyTier !== undefined
                        ? `${selectedAppearance.beautyTier}档`
                        : undefined
                    }
                  />
                  <div className="origin-appearance-preview-meta">
                    <div className="origin-appearance-preview-head">
                      <strong>{selectedAppearance.name}</strong>
                      {selectedAppearance.beautyLabel && (
                        <span className="clue-category-tag">
                          {selectedAppearance.beautyLabel}
                        </span>
                      )}
                    </div>
                    <p className="origin-appearance-preview-desc">
                      {selectedAppearance.description}
                    </p>
                  </div>
                </div>
              )}

              <div
                className="origin-appearance-grid"
                role="radiogroup"
                aria-label="初始容貌选择"
              >
                {visibleAppearances.map((app) => {
                  const picked = app.id === selectedAppearance?.id;
                  return (
                    <button
                      key={app.id}
                      type="button"
                      role="radio"
                      aria-checked={picked}
                      className={
                        picked
                          ? 'origin-appearance-card origin-appearance-active'
                          : 'origin-appearance-card'
                      }
                      onClick={() => setAppearanceId(app.id)}
                    >
                      <PortraitAvatar
                        preset={app.preset}
                        image={app.image}
                        name={app.name}
                        size="md"
                        accentColor={app.accentColor}
                        badge={
                          app.beautyTier !== undefined ? `${app.beautyTier}档` : undefined
                        }
                      />
                      <span className="origin-appearance-name">{app.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {birth?.rollStats && birth.rollStats.length > 0 && (
            <div className="origin-section">
              <div className="origin-section-head">
                <span className="origin-section-title">
                  先天命格（总点 {rollResult.total} · {rollResult.grade}）
                </span>
                <div className="origin-roll-actions">
                  {prevRollSeed !== null && (
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={busy}
                      onClick={() => {
                        setRollSeed(prevRollSeed);
                        setPrevRollSeed(null);
                      }}
                    >
                      撤销重掷
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={busy}
                    onClick={() => {
                      setPrevRollSeed(rollSeed);
                      setRollSeed((s) => ((s + 7919) >>> 0) || 1);
                    }}
                  >
                    {birth.rerollLabel ?? '重掷命格'}
                  </button>
                </div>
              </div>
              <div className="origin-roll-grid">
                {birth.rollStats.map((def) => {
                  const baseVal = rollResult.stats[def.stat] ?? 0;
                  const addVal = finalBonuses[def.stat] ?? 0;
                  const statName = statNameMap.get(def.stat) ?? def.stat;
                  const statDesc = statDescMap.get(def.stat);
                  const isFocused = activeRollStatId === def.stat;
                  return (
                    <div
                      key={def.stat}
                      className={
                        isFocused
                          ? 'origin-roll-cell origin-roll-cell-active'
                          : 'origin-roll-cell'
                      }
                      title={statDesc || statName}
                      onMouseEnter={() => setFocusedRollStat(def.stat)}
                      onClick={() => setFocusedRollStat(def.stat)}
                    >
                      <span className="origin-roll-name">{statName}</span>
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
              {activeRollStatId && activeRollStatDesc && (
                <p className="origin-roll-hint">
                  <strong>
                    {statNameMap.get(activeRollStatId) ?? activeRollStatId}：
                  </strong>
                  {activeRollStatDesc}
                </p>
              )}
            </div>
          )}
        </div>

        <div className="origin-col-right">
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
                  {isSingleTalent
                    ? '先天天赋（池中单选 · 择一入世）'
                    : `先天天赋（已选 ${talentIds.length}/${maxTalents}）`}
                </span>
              </div>
              <div
                className="origin-talent-grid"
                role={isSingleTalent ? 'radiogroup' : 'group'}
                aria-label="先天天赋"
              >
                {birth.talents.map((tal) => {
                  const picked = talentIds.includes(tal.id);
                  return (
                    <button
                      key={tal.id}
                      type="button"
                      role={isSingleTalent ? 'radio' : undefined}
                      aria-checked={isSingleTalent ? picked : undefined}
                      aria-pressed={!isSingleTalent ? picked : undefined}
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
        </div>
      </div>
    </form>
  );
}
