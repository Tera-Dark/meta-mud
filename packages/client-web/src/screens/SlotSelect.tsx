import { useCallback, useEffect, useState } from 'react';
import {
  type GameState,
  type WorldBundle,
  createNewGame,
  loadSave,
} from '@mud/engine-core';
import {
  OriginCreationForm,
  type OriginCreationResult,
} from '../components/OriginCreationForm';
import { GameSession, type SessionDeps } from '../game/GameSession';
import {
  type LayoutPreference,
  useHasWideViewport,
  useIsDesktop,
} from '../game/useViewportMode';
import { clearOnboardingProgress } from '../persistence/onboardingStore';
import {
  SLOT_COUNT,
  type SlotInfo,
  listSlots,
  readSlot,
} from '../persistence/saveStore';

export interface SlotSelectProps {
  bundle: WorldBundle;
  onStart(session: GameSession): void;
  onBack?(): void;
  deps?: Partial<SessionDeps>;
  layoutPref?: LayoutPreference;
  onToggleLayoutPref?(): void;
}

const DEFAULT_PLAYER_NAME = '无名侠客';

function createEmptySlotsFallback(): SlotInfo[] {
  return Array.from({ length: SLOT_COUNT }, (_, idx) => ({
    slot: idx + 1,
    status: 'empty',
  }));
}

function formatSavedAt(timestamp?: number): string {
  if (timestamp === undefined || !Number.isFinite(timestamp)) {
    return '';
  }
  return new Date(timestamp).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SlotSelect({
  bundle,
  onStart,
  onBack,
  deps,
  layoutPref = 'auto',
  onToggleLayoutPref,
}: SlotSelectProps) {
  const isDesktop = useIsDesktop(layoutPref);
  const hasWideViewport = useHasWideViewport();
  const [slots, setSlots] = useState<SlotInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newGameSlot, setNewGameSlot] = useState<{
    slot: number;
    overwrite: boolean;
  } | null>(null);
  const [formSeed, setFormSeed] = useState<number>(() =>
    (deps?.now ? deps.now() : Date.now()) >>> 0,
  );
  const [pendingLoad, setPendingLoad] = useState<{
    slot: number;
    state: GameState;
    warnings: string[];
    savedAt: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  function applyOfflineIdleCatchUp(session: GameSession, savedAt: number) {
    const player = session.engine.state.players[session.playerId];
    if (!player?.activeIdle || !Number.isFinite(savedAt)) {
      return;
    }
    const nowMs = deps?.now ? deps.now() : Date.now();
    const elapsedSeconds = Math.floor((nowMs - savedAt) / 1000);
    if (elapsedSeconds >= 10) {
      session.dispatch({
        type: 'tick',
        ticks: Math.min(28800, elapsedSeconds),
      });
    }
  }

  const reloadSlots = useCallback(async () => {
    try {
      const next = await listSlots(bundle);
      setSlots(next);
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '读取本地存档失败');
      setSlots(createEmptySlotsFallback());
    }
  }, [bundle]);

  useEffect(() => {
    let active = true;
    setSlots(null);
    setNewGameSlot(null);
    setPendingLoad(null);
    setLoadError(null);

    void listSlots(bundle)
      .then((next) => {
        if (!active) {
          return;
        }
        setSlots(next);
      })
      .catch((err) => {
        if (!active) {
          return;
        }
        setLoadError(err instanceof Error ? err.message : '读取本地存档失败');
        setSlots(createEmptySlotsFallback());
      });

    return () => {
      active = false;
    };
  }, [bundle]);

  function openNewGameForm(slot: number, overwrite = false) {
    setLoadError(null);
    setPendingLoad(null);
    setFormSeed((deps?.now ? deps.now() : Date.now()) >>> 0);
    setNewGameSlot({ slot, overwrite });
  }

  async function handleStartNewGame(result: OriginCreationResult) {
    if (newGameSlot === null || busy) {
      return;
    }

    setBusy(true);
    setLoadError(null);
    try {
      const finalName = result.playerName.trim() || DEFAULT_PLAYER_NAME;
      const seed = (deps?.now ? deps.now() : Date.now()) >>> 0;
      const state = createNewGame(bundle, {
        playerId: 'player-1',
        playerName: finalName,
        seed,
        ...(result.identity !== undefined ? { identity: result.identity } : {}),
        ...(result.originId !== undefined ? { originId: result.originId } : {}),
        ...(result.appearanceId !== undefined
          ? { appearanceId: result.appearanceId }
          : {}),
        talentIds: result.talentIds,
        rolledStats: result.rolledStats,
      });
      const session = new GameSession(bundle, state, newGameSlot.slot, deps);
      session.engine.dispatch({ type: 'look', playerId: session.playerId });
      await session.saveNow();
      clearOnboardingProgress(bundle.manifest.id, newGameSlot.slot);
      onStart(session);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '创建新存档失败');
    } finally {
      setBusy(false);
    }
  }

  async function handlePickOkSlot(slot: number) {
    if (busy) {
      return;
    }
    setBusy(true);
    setLoadError(null);
    setNewGameSlot(null);

    try {
      const raw = await readSlot(bundle.manifest.id, slot);
      if (raw === undefined) {
        await reloadSlots();
        openNewGameForm(slot);
        return;
      }

      const loaded = loadSave(raw, bundle);
      if (loaded.warnings.length > 0) {
        setPendingLoad({
          slot,
          state: loaded.state,
          warnings: loaded.warnings,
          savedAt: loaded.savedAt,
        });
        return;
      }

      const session = new GameSession(bundle, loaded.state, slot, deps);
      applyOfflineIdleCatchUp(session, loaded.savedAt);
      onStart(session);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '读取存档失败');
      await reloadSlots();
    } finally {
      setBusy(false);
    }
  }

  function handleConfirmPendingLoad() {
    if (!pendingLoad || busy) {
      return;
    }
    const session = new GameSession(
      bundle,
      pendingLoad.state,
      pendingLoad.slot,
      deps,
    );
    applyOfflineIdleCatchUp(session, pendingLoad.savedAt);
    onStart(session);
  }

  return (
    <main className="screen slot-select-screen" aria-label="存档选择">
      <header className="screen-header">
        <div className="screen-header-top">
          <div>
            <h1 className="screen-title">{bundle.manifest.name}</h1>
            <p className="screen-subtitle">择一处行囊，续前尘旧梦或重开江湖。</p>
          </div>
          <div className="screen-header-actions">
            {hasWideViewport && onToggleLayoutPref && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={onToggleLayoutPref}
              >
                {isDesktop ? '切为手机竖屏' : '切为电脑横屏'}
              </button>
            )}
            {onBack && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={busy}
                onClick={onBack}
              >
                返回
              </button>
            )}
          </div>
        </div>
      </header>

      {loadError && (
        <p className="menu-error" role="alert">
          {loadError}
        </p>
      )}

      <div className="slot-workspace">
        <div className="slot-left-pane">
          {isDesktop && bundle.manifest.description && (
            <section className="slot-world-summary" aria-label="世界简介">
              <h2>界域卷宗 · v{bundle.manifest.version}</h2>
              <p>{bundle.manifest.description}</p>
            </section>
          )}

          {slots === null ? (
            <p className="empty-notice">正在读取本地存档…</p>
          ) : (
            <section className="slot-list" aria-label="存档槽位列表">
              {slots.map((info) => {
                if (info.status === 'corrupt') {
                  return (
                    <article key={info.slot} className="slot-card slot-card-corrupt">
                      <div className="slot-card-row">
                        <div className="slot-meta">
                          <span className="slot-title">存档位 {info.slot}</span>
                          <span className="slot-corrupt-badge">存档损坏</span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          disabled={busy}
                          onClick={() => openNewGameForm(info.slot, true)}
                        >
                          覆盖新开
                        </button>
                      </div>
                    </article>
                  );
                }

                if (info.status === 'ok') {
                  const savedTimeText = formatSavedAt(info.savedAt);
                  return (
                    <article key={info.slot} className="slot-card slot-card-ok">
                      <button
                        type="button"
                        className="btn slot-enter-btn"
                        disabled={busy}
                        onClick={() => handlePickOkSlot(info.slot)}
                      >
                        <div className="slot-btn-main">
                          <span className="slot-title">存档位 {info.slot}</span>
                          <span className="slot-player">{info.playerName}</span>
                        </div>
                        <div className="slot-btn-sub">
                          <span>{info.roomName ?? '未知地点'}</span>
                          {savedTimeText && <span>{savedTimeText}</span>}
                        </div>
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm slot-restart-btn"
                        aria-label={`重开槽位 ${info.slot}`}
                        disabled={busy}
                        onClick={() => openNewGameForm(info.slot, true)}
                      >
                        重开
                      </button>
                    </article>
                  );
                }

                return (
                  <article key={info.slot} className="slot-card">
                    <button
                      type="button"
                      className="btn slot-enter-btn slot-enter-empty"
                      disabled={busy}
                      onClick={() => openNewGameForm(info.slot)}
                    >
                      <span className="slot-title">存档位 {info.slot}</span>
                      <span className="slot-empty-hint">空存档 · 点击新开</span>
                    </button>
                  </article>
                );
              })}
            </section>
          )}
        </div>

        {(newGameSlot !== null || pendingLoad !== null || isDesktop) && (
          <div className="slot-right-pane">
            {newGameSlot !== null && (
              <OriginCreationForm
                bundle={bundle}
                initialSeed={formSeed}
                title={`存档位 ${newGameSlot.slot} · ${
                  bundle.manifest.lifecycle?.birth ? '轮回启程' : '初入江湖'
                }`}
                warningText={
                  newGameSlot.overwrite
                    ? `注意：进入后将覆盖存档位 ${newGameSlot.slot} 的现有进度。`
                    : undefined
                }
                busy={busy}
                onCancel={() => setNewGameSlot(null)}
                onSubmit={handleStartNewGame}
              />
            )}

            {pendingLoad && (
              <section className="warning-box" aria-label="读档警告">
                <p className="warning-title">
                  存档位 {pendingLoad.slot} 与当前世界版本存在差异：
                </p>
                <ul className="warning-list">
                  {pendingLoad.warnings.map((warning, idx) => (
                    <li key={idx}>{warning}</li>
                  ))}
                </ul>
                <div className="warning-actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={handleConfirmPendingLoad}
                  >
                    确认进入
                  </button>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => setPendingLoad(null)}
                  >
                    取消
                  </button>
                </div>
              </section>
            )}

            {isDesktop && newGameSlot === null && pendingLoad === null && (
              <section className="slot-right-placeholder" aria-label="轮回司指引">
                <h2>{bundle.manifest.lifecycle?.birth?.realmName ?? '整装入世'}</h2>
                <p>
                  {bundle.manifest.lifecycle?.birth?.realmIntro ??
                    '在左侧择一空存档位或点击「重开」，即可在此展开先天命格掷骰、出身背景与单选天赋配置。'}
                </p>
                <p>
                  提示：电脑端入界后将自动启用「左快捷功架与任务追踪 + 中三段式主战场 + 右常驻角色/境界/行囊面板」三栏指挥台，并支持 WASD / 方向键直接行路。
                </p>
              </section>
            )}
          </div>
        )}
      </div>
    </main>
  );
}
