import { useEffect, useState } from 'react';
import type { GameState } from '@mud/engine-core';
import { CharacterPanel } from '../components/CharacterPanel';
import { InventoryPanel } from '../components/InventoryPanel';
import { MessageLog } from '../components/MessageLog';
import { ScenePanel } from '../components/ScenePanel';
import { StatusBar } from '../components/StatusBar';
import { SystemMenu } from '../components/SystemMenu';
import { type GameTab, TabBar } from '../components/TabBar';
import { GameSession, type SessionDeps } from '../game/GameSession';
import { useGame } from '../game/useGame';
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
  const [localSession, setLocalSession] = useState<GameSession | null>(null);
  const [activeTab, setActiveTab] = useState<GameTab>('scene');
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setLocalSession(null);
  }, [session]);

  const activeSession = onReplaceSession ? session : (localSession ?? session);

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

  const { room, player, log } = useGame(activeSession);
  const { manifest } = activeSession.bundle;
  const terms = manifest.terms;

  const tabLabels = {
    scene: terms?.scene ?? '场景',
    character: terms?.character ?? '人物',
    inventory: terms?.inventory ?? '行囊',
  };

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
      setLocalSession(nextSession);
    }
    setActiveTab('scene');
  }

  async function handleExitToTitle() {
    await activeSession.saveNow().catch(() => {});
    activeSession.stop();
    setMenuOpen(false);
    applyTheme();
    onBackToTitle();
  }

  return (
    <main className="game-screen" aria-label="游戏界面">
      <StatusBar
        player={player}
        room={room}
        currencyLabel={currencyLabel}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen((prev) => !prev)}
      />

      <div className="game-main">
        {activeTab === 'scene' && (
          <div className="scene-view">
            <ScenePanel
              room={room}
              terms={terms}
              onMove={(dir) =>
                activeSession.dispatch({
                  type: 'move',
                  playerId: activeSession.playerId,
                  dir,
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
            />
            <MessageLog entries={log} />
          </div>
        )}

        {activeTab === 'character' && (
          <CharacterPanel
            player={player}
            title={tabLabels.character}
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
          <InventoryPanel
            items={player.inventory}
            title={tabLabels.inventory}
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
      </div>

      <TabBar
        activeTab={activeTab}
        onChange={setActiveTab}
        labels={tabLabels}
      />

      {menuOpen && (
        <SystemMenu
          session={activeSession}
          onImportState={handleImportState}
          onBackToTitle={handleExitToTitle}
          onClose={() => setMenuOpen(false)}
        />
      )}
    </main>
  );
}
