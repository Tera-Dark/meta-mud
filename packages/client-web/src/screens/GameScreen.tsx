import { useEffect, useState } from 'react';
import { type GameState, parseTextCommand } from '@mud/engine-core';
import { ScriptDrawer, type ScriptRunResult } from '../components/ScriptDrawer';
import { SideRail } from '../components/SideRail';
import { StatusBar } from '../components/StatusBar';
import { TabBar } from '../components/TabBar';
import { GameSession, type SessionDeps } from '../game/GameSession';
import { useGame } from '../game/useGame';
import { CharacterPage } from '../pages/CharacterPage';
import { CluesPage } from '../pages/CluesPage';
import { InventoryPage } from '../pages/InventoryPage';
import { MapPage } from '../pages/MapPage';
import { QuestsPage } from '../pages/QuestsPage';
import { ScenePage } from '../pages/ScenePage';
import { SystemPage } from '../pages/SystemPage';
import type { ScriptPreset } from '../persistence/scriptStore';
import {
  type SystemPageId,
  resolveSystemPages,
} from '../systems/systemPages';
import { applyTheme } from '../theme/applyTheme';

export interface GameScreenProps {
  session: GameSession;
  onReplaceSession?(nextSession: GameSession): void;
  onBackToTitle(): void;
  deps?: Partial<SessionDeps>;
}

export function GameScreen({
  session,
  onReplaceSession,
  onBackToTitle,
  deps,
}: GameScreenProps) {
  const [localSessionState, setLocalSessionState] = useState<{
    base: GameSession;
    current: GameSession;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<SystemPageId>('scene');
  const [mapOpen, setMapOpen] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [debugEnabled, setDebugEnabled] = useState(() => session.debug);

  const activeSession = onReplaceSession
    ? session
    : localSessionState && localSessionState.base === session
      ? localSessionState.current
      : session;

  useEffect(() => {
    applyTheme(activeSession.bundle.manifest.theme);
  }, [activeSession.bundle.manifest.theme]);

  useEffect(() => {
    activeSession.start();
    const handleVisibility = () => {
      activeSession.onVisibility(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      activeSession.stop();
    };
  }, [activeSession]);

  const { room, player, map, quests, clues, dialogue, log } = useGame(activeSession);
  const { manifest } = activeSession.bundle;
  const terms = manifest.terms;

  const pages = resolveSystemPages(terms);
  const labelOf = (id: SystemPageId) =>
    pages.find((p) => p.id === id)?.label ?? id;

  const currencyLabel = manifest.currencyStat
    ? (manifest.stats.find((s) => s.id === manifest.currencyStat)?.name ??
      manifest.currencyStat)
    : undefined;

  async function handleImportState(nextState: GameState) {
    const nextSession = new GameSession(
      activeSession.bundle,
      nextState,
      activeSession.slot,
      deps,
    );
    await nextSession.saveNow();
    if (onReplaceSession) {
      onReplaceSession(nextSession);
    } else {
      activeSession.stop();
      setLocalSessionState({ base: session, current: nextSession });
    }
    setActiveTab('scene');
    setMapOpen(false);
    setScriptOpen(false);
  }

  async function handleExitToTitle() {
    await activeSession.saveNow().catch(() => {});
    activeSession.stop();
    applyTheme();
    onBackToTitle();
  }

  function handleToggleDebug(enabled: boolean) {
    activeSession.setDebug(enabled);
    setDebugEnabled(enabled);
  }

  function handleExecuteCommand(input: string): string | null {
    const parsed = parseTextCommand(input, {
      bundle: activeSession.bundle,
      state: activeSession.engine.state,
      playerId: activeSession.playerId,
      debug: debugEnabled,
    });
    if (!parsed.ok) {
      return parsed.error;
    }
    const res = activeSession.dispatch(parsed.command);
    if (!res.ok) {
      return res.error ?? '指令执行失败';
    }
    return null;
  }

  function handleRunScript(preset: ScriptPreset): ScriptRunResult {
    const lines = preset.commands
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith('#'));

    if (lines.length === 0) {
      return { ok: false, message: '脚本中没有任何可执行指令。' };
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const err = handleExecuteCommand(line);
      if (err) {
        return {
          ok: false,
          message: `第 ${i + 1} 条「${line}」失败：${err}`,
        };
      }
    }

    return {
      ok: true,
      message: `脚本「${preset.name}」执行完毕（共 ${lines.length} 条）。`,
    };
  }

  function handleRailSearch() {
    activeSession.dispatch({ type: 'search', playerId: activeSession.playerId });
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
  }

  function handleRailLook() {
    activeSession.dispatch({ type: 'look', playerId: activeSession.playerId });
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
  }

  function openMapModal() {
    setScriptOpen(false);
    setMapOpen((prev) => !prev);
  }

  function openScriptDrawer() {
    setMapOpen(false);
    setScriptOpen((prev) => !prev);
  }

  return (
    <main className="game-screen" aria-label="游戏界面">
      <StatusBar
        player={player}
        room={room}
        currencyLabel={currencyLabel}
        onOpenMap={() => {
          setScriptOpen(false);
          setMapOpen(true);
        }}
      />

      <div className="game-stage">
        <div className="game-main">
          {activeTab === 'scene' && (
            <ScenePage
              room={room}
              log={log}
              inventory={player.inventory}
              dialogue={dialogue}
              terms={terms}
              onMove={(dir) =>
                activeSession.dispatch({
                  type: 'move',
                  playerId: activeSession.playerId,
                  dir,
                })
              }
              onLook={() =>
                activeSession.dispatch({
                  type: 'look',
                  playerId: activeSession.playerId,
                })
              }
              onExamine={(target) =>
                activeSession.dispatch({
                  type: 'examine',
                  playerId: activeSession.playerId,
                  target,
                })
              }
              onTake={(item) =>
                activeSession.dispatch({
                  type: 'take',
                  playerId: activeSession.playerId,
                  item,
                })
              }
              onTalk={(npc) =>
                activeSession.dispatch({
                  type: 'talk',
                  playerId: activeSession.playerId,
                  npc,
                })
              }
              onChooseDialogue={(choice) =>
                activeSession.dispatch({
                  type: 'choose',
                  playerId: activeSession.playerId,
                  choice,
                })
              }
              onCloseDialogue={() =>
                activeSession.dispatch({
                  type: 'closeDialogue',
                  playerId: activeSession.playerId,
                })
              }
              onInteract={(prop, action) =>
                activeSession.dispatch({
                  type: 'interact',
                  playerId: activeSession.playerId,
                  prop,
                  action,
                })
              }
              onUseOn={(item, target, targetKind) =>
                activeSession.dispatch({
                  type: 'useOn',
                  playerId: activeSession.playerId,
                  item,
                  target,
                  targetKind,
                })
              }
              onPuzzleStep={(prop, step) =>
                activeSession.dispatch({
                  type: 'puzzleStep',
                  playerId: activeSession.playerId,
                  prop,
                  step,
                })
              }
              onPuzzleAnswer={(prop, answer) =>
                activeSession.dispatch({
                  type: 'puzzleAnswer',
                  playerId: activeSession.playerId,
                  prop,
                  answer,
                })
              }
            />
          )}

          {activeTab === 'character' && (
            <CharacterPage
              player={player}
              title={labelOf('character')}
              onUnequip={(slot) =>
                activeSession.dispatch({
                  type: 'unequip',
                  playerId: activeSession.playerId,
                  slot,
                })
              }
            />
          )}

          {activeTab === 'inventory' && (
            <InventoryPage
              items={player.inventory}
              title={labelOf('inventory')}
              onEquip={(item) =>
                activeSession.dispatch({
                  type: 'equip',
                  playerId: activeSession.playerId,
                  item,
                })
              }
              onUse={(item) =>
                activeSession.dispatch({
                  type: 'use',
                  playerId: activeSession.playerId,
                  item,
                })
              }
              onDrop={(item) =>
                activeSession.dispatch({
                  type: 'drop',
                  playerId: activeSession.playerId,
                  item,
                  count: 1,
                })
              }
              onExamine={(item) =>
                activeSession.dispatch({
                  type: 'examine',
                  playerId: activeSession.playerId,
                  target: item,
                })
              }
            />
          )}

          {activeTab === 'quests' && (
            <QuestsPage quests={quests} title={labelOf('quests')} />
          )}

          {activeTab === 'clues' && (
            <CluesPage clues={clues} title={labelOf('clues')} />
          )}

          {activeTab === 'system' && (
            <SystemPage
              session={activeSession}
              title={labelOf('system')}
              debugEnabled={debugEnabled}
              onToggleDebug={handleToggleDebug}
              onOpenScripts={() => {
                setMapOpen(false);
                setScriptOpen(true);
              }}
              onImportState={handleImportState}
              onBackToTitle={handleExitToTitle}
            />
          )}
        </div>

        <SideRail
          mapOpen={mapOpen}
          scriptOpen={scriptOpen}
          searchable={room.searchable}
          onToggleMap={openMapModal}
          onSearch={handleRailSearch}
          onLook={handleRailLook}
          onToggleScript={openScriptDrawer}
        />
      </div>

      {mapOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="区域全图浮层"
        >
          <div className="modal-sheet map-modal">
            <div className="modal-header">
              <strong className="modal-title">
                {terms?.map ?? '区域全图'}
              </strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setMapOpen(false)}
              >
                关闭
              </button>
            </div>
            <div className="modal-body modal-body-flush">
              <MapPage
                session={activeSession}
                currentMap={map}
                title={terms?.map ?? '地图'}
              />
            </div>
          </div>
        </div>
      )}

      {scriptOpen && (
        <ScriptDrawer
          worldId={manifest.id}
          debugEnabled={debugEnabled}
          onClose={() => setScriptOpen(false)}
          onExecuteCommand={handleExecuteCommand}
          onRunScript={handleRunScript}
        />
      )}

      <TabBar
        activeTab={activeTab}
        onChange={setActiveTab}
        pages={pages}
        badges={{
          quests: quests.active.length,
          clues: clues.clues.length,
        }}
      />
    </main>
  );
}
