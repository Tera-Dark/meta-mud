import { type FormEvent, useCallback, useEffect, useState } from 'react';
import {
  type GameState,
  type WorldBundle,
  createNewGame,
  loadSave,
} from '@mud/engine-core';
import { GameSession, type SessionDeps } from '../game/GameSession';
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
}: SlotSelectProps) {
  const [slots, setSlots] = useState<SlotInfo[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [newGameSlot, setNewGameSlot] = useState<{
    slot: number;
    overwrite: boolean;
  } | null>(null);
  const [playerName, setPlayerName] = useState(DEFAULT_PLAYER_NAME);
  const [pendingLoad, setPendingLoad] = useState<{
    slot: number;
    state: GameState;
    warnings: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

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
    setNewGameSlot({ slot, overwrite });
    setPlayerName(DEFAULT_PLAYER_NAME);
  }

  async function handleStartNewGame(event: FormEvent) {
    event.preventDefault();
    if (newGameSlot === null || busy) {
      return;
    }

    setBusy(true);
    setLoadError(null);
    try {
      const finalName = playerName.trim() || DEFAULT_PLAYER_NAME;
      const seed = (deps?.now ? deps.now() : Date.now()) >>> 0;
      const state = createNewGame(bundle, {
        playerId: 'player-1',
        playerName: finalName,
        seed,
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
        });
        return;
      }

      const session = new GameSession(bundle, loaded.state, slot, deps);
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
    onStart(session);
  }

  return (
    <main className="screen" aria-label="存档选择">
      <header className="screen-header">
        <div className="screen-header-top">
          <div>
            <h1 className="screen-title">{bundle.manifest.name}</h1>
            <p className="screen-subtitle">择一处行囊，续前尘旧梦或重开江湖。</p>
          </div>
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
      </header>

      {loadError && (
        <p className="menu-error" role="alert">
          {loadError}
        </p>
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

      {newGameSlot !== null && (
        <form className="slot-form" onSubmit={handleStartNewGame}>
          <h2 className="panel-heading">存档位 {newGameSlot.slot} · 初入江湖</h2>
          {newGameSlot.overwrite && (
            <p className="menu-error">
              注意：进入后将覆盖存档位 {newGameSlot.slot} 的现有进度。
            </p>
          )}
          <label className="slot-form-label" htmlFor="slot-player-name">
            角色名称
          </label>
          <input
            id="slot-player-name"
            type="text"
            className="text-input"
            value={playerName}
            placeholder={DEFAULT_PLAYER_NAME}
            onChange={(e) => setPlayerName(e.target.value)}
            autoFocus
          />
          <div className="slot-form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={busy}
            >
              进入江湖
            </button>
            <button
              type="button"
              className="btn"
              disabled={busy}
              onClick={() => setNewGameSlot(null)}
            >
              取消
            </button>
          </div>
        </form>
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
    </main>
  );
}
