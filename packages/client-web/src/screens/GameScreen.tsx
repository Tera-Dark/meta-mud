import { useEffect, useState } from 'react';
import { type GameState, parseTextCommand } from '@mud/engine-core';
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
  const [showCommandBar, setShowCommandBar] = useState(true);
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

  async function handleExitToTitle() {
    await activeSession.saveNow().catch(() => {});
    activeSession.stop();
    applyTheme();
    onBackToTitle();
  }

  return (
    <main className="game-screen" aria-label="游戏界面">
      <StatusBar
        player={player}
        room={room}
        currencyLabel={currencyLabel}
        onOpenMap={() => setActiveTab('map')}
      />

      <div className="game-main">
        {activeTab === 'scene' && (
          <ScenePage
            room={room}
            map={map}
            log={log}
            inventory={player.inventory}
            dialogue={dialogue}
            showCommandBar={showCommandBar}
            debugEnabled={debugEnabled}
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
            onOpenFullMap={() => setActiveTab('map')}
            onSearch={() =>
              activeSession.dispatch({
                type: 'search',
                playerId: activeSession.playerId,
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
            onExecuteCommand={handleExecuteCommand}
          />
        )}

        {activeTab === 'map' && (
          <MapPage
            session={activeSession}
            currentMap={map}
            title={labelOf('map')}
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
            showCommandBar={showCommandBar}
            onToggleCommandBar={setShowCommandBar}
            debugEnabled={debugEnabled}
            onToggleDebug={handleToggleDebug}
            onImportState={handleImportState}
            onBackToTitle={handleExitToTitle}
          />
        )}
      </div>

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
