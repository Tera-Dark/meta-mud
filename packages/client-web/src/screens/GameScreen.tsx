import { useEffect, useState } from 'react';
import type { Command, GameState } from '@mud/engine-core';
import { AfterlifeModal } from '../components/AfterlifeModal';
import { AppearanceModal } from '../components/AppearanceModal';
import { CombatArena } from '../components/CombatArena';
import { CommandDocsModal } from '../components/CommandDocsModal';
import { DesktopCommandRail } from '../components/DesktopCommandRail';
import { DungeonModal } from '../components/DungeonModal';
import { IdleModal } from '../components/IdleModal';
import { LeftOverlayDock } from '../components/LeftOverlayDock';
import { ModalSheet } from '../components/ModalSheet';
import { QuickBarEditor } from '../components/QuickBarEditor';
import { ScriptDrawer } from '../components/ScriptDrawer';
import { ShopModal } from '../components/ShopModal';
import { StatusBar } from '../components/StatusBar';
import { TabBar } from '../components/TabBar';
import { GameSession, type SessionDeps } from '../game/GameSession';
import { useActionChannel } from '../game/useActionChannel';
import { useDesktopHotkeys } from '../game/useDesktopHotkeys';
import { useGame } from '../game/useGame';
import { useGameActions } from '../game/useGameActions';
import { useRoomTransition } from '../game/useRoomTransition';
import {
  type LayoutPreference,
  useHasWideViewport,
  useIsDesktop,
} from '../game/useViewportMode';
import { CharacterPage } from '../pages/CharacterPage';
import { CluesPage } from '../pages/CluesPage';
import { InventoryPage } from '../pages/InventoryPage';
import { MapPage } from '../pages/MapPage';
import { QuestsPage } from '../pages/QuestsPage';
import { ScenePage } from '../pages/ScenePage';
import { SkillsPage } from '../pages/SkillsPage';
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
  enableActionChannel?: boolean;
  layoutPref?: LayoutPreference;
  onToggleLayoutPref?(): void;
}

export function GameScreen({
  session,
  onReplaceSession,
  onBackToTitle,
  deps,
  enableActionChannel,
  layoutPref = 'auto',
  onToggleLayoutPref,
}: GameScreenProps) {
  const isDesktop = useIsDesktop(layoutPref);
  const hasWideViewport = useHasWideViewport();
  const [localSessionState, setLocalSessionState] = useState<{
    base: GameSession;
    current: GameSession;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<SystemPageId>('scene');
  const [inspectorTab, setInspectorTab] = useState<SystemPageId>('character');
  const [mapOpen, setMapOpen] = useState(false);
  const [dungeonOpen, setDungeonOpen] = useState(false);
  const [idleOpen, setIdleOpen] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [quickEditorOpen, setQuickEditorOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [shopNpcId, setShopNpcId] = useState<string | null>(null);
  const [debugEnabled, setDebugEnabled] = useState(() => session.debug);

  const activeSession = onReplaceSession
    ? session
    : localSessionState && localSessionState.base === session
      ? localSessionState.current
      : session;

  const channelEnabled =
    enableActionChannel ??
    (typeof navigator === 'undefined' || !/jsdom/i.test(navigator.userAgent));
  const { channel, startChannel, cancelChannel } =
    useActionChannel(channelEnabled);

  const worldId = activeSession.bundle.manifest.id;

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

  const {
    room,
    player,
    map,
    quests,
    clues,
    skills,
    combat,
    dialogue,
    dungeon,
    idle,
    log,
  } = useGame(activeSession);
  const { manifest } = activeSession.bundle;
  const terms = manifest.terms;
  const {
    roomTransition,
    blockedMove,
    recordIntentDir,
    triggerBlockedMove,
  } = useRoomTransition(room.id, room.name);

  function handleMoveDir(dir: string) {
    const beforeRoomId =
      activeSession.engine.state.players[activeSession.playerId]?.room;
    recordIntentDir(dir);
    const res = activeSession.dispatch({
      type: 'move',
      playerId: activeSession.playerId,
      dir,
    });
    const afterRoomId =
      activeSession.engine.state.players[activeSession.playerId]?.room;
    if (!res.ok || afterRoomId === beforeRoomId) {
      triggerBlockedMove(dir);
    }
  }

  function handleSelectTab(tab: SystemPageId) {
    setActiveTab(tab);
    if (tab !== 'scene') {
      setInspectorTab(tab);
    }
  }

  const {
    quickConfig,
    quickFeedback,
    setQuickFeedback,
    updateQuickConfig,
    resetQuickConfig,
    onboardingProgress,
    onboardingView,
    highlightTarget,
    updateOnboardingProgress,
    completeMapOnboardingIfNeeded,
    allScripts,
    pinnedScriptIds,
    pinnedItemIds,
    handleExecuteCommand,
    handleRunScript,
    handleTravelTo,
    handleTogglePinScript,
    handleToggleQuickItem,
    handlePinCommand,
    handleTriggerQuickButton,
    notifyScriptsChanged,
  } = useGameActions({
    activeSession,
    activeTab,
    debugEnabled,
    startChannel,
    setActiveTab: handleSelectTab,
    openMapModal: (forceOpen) => openMapModal(forceOpen),
    closeMapModal: () => setMapOpen(false),
    openScriptPanel: () => {
      setMapOpen(false);
      setDungeonOpen(false);
      setIdleOpen(false);
      setDocsOpen(false);
      setQuickEditorOpen(false);
      setAppearanceOpen(false);
      setShopNpcId(null);
      setScriptOpen(true);
    },
    openDocsModal: () => openDocsModal(),
    openDungeonModal: () => openDungeonModal(),
    openIdleModal: () => openIdleModal(),
  });

  const pages = resolveSystemPages(terms);
  const inspectorPages = pages.filter((p) => p.id !== 'scene');
  const labelOf = (id: SystemPageId) =>
    pages.find((p) => p.id === id)?.label ?? id;

  useDesktopHotkeys({
    enabled: isDesktop,
    availableExitDirs: room.exits.map((e) => e.dir),
    inspectorPageIds: inspectorPages.map((p) => p.id),
    onMove: handleMoveDir,
    onSearch: () =>
      startChannel('搜寻四周', 550, () => {
        activeSession.dispatch({
          type: 'search',
          playerId: activeSession.playerId,
        });
      }),
    onLook: () =>
      activeSession.dispatch({
        type: 'look',
        playerId: activeSession.playerId,
      }),
    onToggleMap: () => openMapModal(),
    onSelectPage: (pageId) => handleSelectTab(pageId),
  });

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
    setDungeonOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setQuickEditorOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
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

  function openMapModal(forceOpen?: boolean) {
    setDungeonOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
    setMapOpen((prev) => {
      const next = forceOpen ?? !prev;
      if (next) {
        completeMapOnboardingIfNeeded();
      }
      return next;
    });
  }

  function openDungeonModal() {
    setMapOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
    setDungeonOpen(true);
  }

  function openIdleModal() {
    setMapOpen(false);
    setDungeonOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
    setIdleOpen(true);
  }

  function openDocsModal() {
    setMapOpen(false);
    setDungeonOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setQuickEditorOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
    setDocsOpen(true);
  }

  function openAppearanceModal() {
    setMapOpen(false);
    setDungeonOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setShopNpcId(null);
    setAppearanceOpen(true);
  }

  function dispatchWithFeedback(cmd: Command) {
    const res = activeSession.dispatch(cmd);
    if (!res.ok) {
      setQuickFeedback({ ok: false, message: res.error });
    }
    return res;
  }

  function handleBreakthrough() {
    const realmView = player.realm;
    if (!realmView || !realmView.next) {
      return;
    }
    const execBreakthrough = () => {
      dispatchWithFeedback({
        type: 'breakthrough',
        playerId: activeSession.playerId,
      });
    };
    if (realmView.castMs && realmView.castMs > 0) {
      startChannel(`${realmView.actionLabel}「${realmView.next.name}」`, realmView.castMs, execBreakthrough);
    } else {
      execBreakthrough();
    }
  }

  function openQuickEditor() {
    setMapOpen(false);
    setDungeonOpen(false);
    setIdleOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setAppearanceOpen(false);
    setShopNpcId(null);
    setQuickEditorOpen(true);
  }

  function handleBuy(npcId: string, itemId: string): string | null {
    const res = activeSession.dispatch({
      type: 'buy',
      playerId: activeSession.playerId,
      npc: npcId,
      item: itemId,
    });
    return res.ok ? null : (res.error ?? '购买失败');
  }

  function handleSell(npcId: string, itemId: string): string | null {
    const res = activeSession.dispatch({
      type: 'sell',
      playerId: activeSession.playerId,
      npc: npcId,
      item: itemId,
    });
    return res.ok ? null : (res.error ?? '出售失败');
  }

  const activeShopNpc = shopNpcId
    ? room.npcs.find((n) => n.id === shopNpcId && n.hasShop)
    : undefined;

  const sceneElement = (
    <ScenePage
      room={room}
      log={log}
      inventory={player.inventory}
      dialogue={dialogue}
      onboardingView={onboardingView}
      onboardingDismissed={onboardingProgress.dismissed}
      hideInlineOnboarding={isDesktop}
      highlightTarget={highlightTarget}
      terms={terms}
      roomTransition={roomTransition}
      blockedMove={blockedMove}
      onDismissOnboarding={() =>
        updateOnboardingProgress({
          ...onboardingProgress,
          dismissed: true,
        })
      }
      onMove={handleMoveDir}
      onLook={() =>
        activeSession.dispatch({
          type: 'look',
          playerId: activeSession.playerId,
        })
      }
      onOpenMap={() => openMapModal(true)}
      onExamine={(target) =>
        activeSession.dispatch({
          type: 'examine',
          playerId: activeSession.playerId,
          target,
        })
      }
      onTake={(item) =>
        dispatchWithFeedback({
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
      onNpcAction={(npc, action) =>
        activeSession.dispatch({
          type: 'npcAction',
          playerId: activeSession.playerId,
          npc,
          action,
        })
      }
      onOpenShop={(npcId) => {
        setMapOpen(false);
        setDungeonOpen(false);
        setIdleOpen(false);
        setScriptOpen(false);
        setQuickEditorOpen(false);
        setAppearanceOpen(false);
        setShopNpcId(npcId);
      }}
      onGift={(npc, item) =>
        activeSession.dispatch({
          type: 'gift',
          playerId: activeSession.playerId,
          npc,
          item,
        })
      }
      onStartCombat={(npc, mode) => {
        setMapOpen(false);
        setDungeonOpen(false);
        setIdleOpen(false);
        setScriptOpen(false);
        setQuickEditorOpen(false);
        setShopNpcId(null);
        dispatchWithFeedback({
          type: 'startCombat',
          playerId: activeSession.playerId,
          npc,
          mode,
        });
      }}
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
  );

  function renderSystemPanel(tab: SystemPageId) {
    if (tab === 'character') {
      return (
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
          onBreakthrough={player.realm ? handleBreakthrough : undefined}
          onOpenAppearance={player.appearance ? openAppearanceModal : undefined}
        />
      );
    }
    if (tab === 'skills') {
      return (
        <SkillsPage
          skills={skills}
          title={labelOf('skills')}
          onEquip={(skill) =>
            activeSession.dispatch({
              type: 'equipSkill',
              playerId: activeSession.playerId,
              skill,
            })
          }
          onUnequip={(slot) =>
            activeSession.dispatch({
              type: 'unequipSkill',
              playerId: activeSession.playerId,
              slot,
            })
          }
          onPractice={(skill) => {
            const skillDef = activeSession.bundle.skills?.[skill];
            startChannel(`演练「${skillDef?.name ?? skill}」`, 650, () => {
              dispatchWithFeedback({
                type: 'practiceSkill',
                playerId: activeSession.playerId,
                skill,
              });
            });
          }}
          onComprehend={(skill) => {
            dispatchWithFeedback({
              type: 'comprehendSkill',
              playerId: activeSession.playerId,
              skill,
            });
          }}
        />
      );
    }
    if (tab === 'inventory') {
      return (
        <InventoryPage
          items={player.inventory}
          capacity={player.inventoryCapacity}
          pinnedItemIds={pinnedItemIds}
          title={labelOf('inventory')}
          onEquip={(item) =>
            activeSession.dispatch({
              type: 'equip',
              playerId: activeSession.playerId,
              item,
            })
          }
          onUse={(item) => {
            const itemDef = activeSession.bundle.items[item];
            const castMs = itemDef?.castMs ?? 0;
            startChannel(`使用「${itemDef?.name ?? item}」`, castMs, () => {
              activeSession.dispatch({
                type: 'use',
                playerId: activeSession.playerId,
                item,
              });
            });
          }}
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
          onToggleQuickItem={handleToggleQuickItem}
        />
      );
    }
    if (tab === 'quests') {
      return <QuestsPage quests={quests} title={labelOf('quests')} />;
    }
    if (tab === 'clues') {
      return <CluesPage clues={clues} title={labelOf('clues')} />;
    }
    if (tab === 'system') {
      return (
        <SystemPage
          session={activeSession}
          title={labelOf('system')}
          debugEnabled={debugEnabled}
          showOnboardingRestart={onboardingView.enabled}
          onToggleDebug={handleToggleDebug}
          onOpenScripts={() => {
            setMapOpen(false);
            setDungeonOpen(false);
            setIdleOpen(false);
            setDocsOpen(false);
            setQuickEditorOpen(false);
            setAppearanceOpen(false);
            setShopNpcId(null);
            setScriptOpen(true);
          }}
          onOpenDocs={openDocsModal}
          onOpenQuickEditor={openQuickEditor}
          onRestartOnboarding={() => {
            updateOnboardingProgress({ dismissed: false, manualDone: [] });
            setActiveTab('scene');
          }}
          onTestAfterlife={
            activeSession.bundle.manifest.lifecycle?.afterlife
              ? () => {
                  activeSession.dispatch({
                    type: 'debug.enterAfterlife',
                    playerId: activeSession.playerId,
                    cause: '调试推演：力竭试炼陨落',
                  });
                }
              : undefined
          }
          onImportState={handleImportState}
          onBackToTitle={handleExitToTitle}
        />
      );
    }
    return null;
  }

  return (
    <main className="game-screen" aria-label="游戏界面">
      <StatusBar
        player={player}
        room={room}
        currencyLabel={currencyLabel}
        channel={channel}
        dialogue={dialogue}
        combat={combat}
        activeIdle={idle.active}
        activeDungeon={dungeon.active}
        roomTransitionSeq={roomTransition?.seq ?? 0}
        onCancelChannel={cancelChannel}
        onStopIdle={() =>
          dispatchWithFeedback({
            type: 'stopIdle',
            playerId: activeSession.playerId,
          })
        }
        onOpenIdle={openIdleModal}
        onOpenDungeon={openDungeonModal}
        onResetDungeon={() => {
          dispatchWithFeedback({
            type: 'resetDungeon',
            playerId: activeSession.playerId,
          });
        }}
        onLeaveDungeon={() => {
          const res = dispatchWithFeedback({
            type: 'leaveDungeon',
            playerId: activeSession.playerId,
          });
          if (res.ok) {
            setActiveTab('scene');
          }
        }}
        onOpenMap={() => openMapModal(true)}
        onOpenAppearance={player.appearance ? openAppearanceModal : undefined}
        onOpenCharacter={() => handleSelectTab('character')}
        showLayoutToggle={hasWideViewport}
        isDesktop={isDesktop}
        onToggleLayoutPref={onToggleLayoutPref}
      />

      {isDesktop ? (
        <div className="desktop-command-grid">
          <DesktopCommandRail
            config={quickConfig}
            mapOpen={mapOpen}
            dungeonOpen={dungeonOpen}
            idleOpen={idleOpen}
            scriptOpen={scriptOpen}
            docsOpen={docsOpen}
            searchable={room.searchable}
            highlightTarget={highlightTarget}
            inventory={player.inventory}
            quests={quests}
            onboardingView={onboardingView}
            onboardingDismissed={onboardingProgress.dismissed}
            onTriggerButton={handleTriggerQuickButton}
            onOpenMap={() => openMapModal(true)}
            onOpenScripts={() => {
              setMapOpen(false);
              setDungeonOpen(false);
              setIdleOpen(false);
              setDocsOpen(false);
              setQuickEditorOpen(false);
              setAppearanceOpen(false);
              setShopNpcId(null);
              setScriptOpen((v) => !v);
            }}
            onOpenDocs={openDocsModal}
            onOpenEditor={openQuickEditor}
            onOpenQuestsTab={() => handleSelectTab('quests')}
            onDismissOnboarding={() =>
              updateOnboardingProgress({
                ...onboardingProgress,
                dismissed: true,
              })
            }
          />

          <section className="desktop-center-stage" aria-label="主场景操作台">
            {sceneElement}
            {quickFeedback && (
              <div
                className={
                  quickFeedback.ok
                    ? 'quick-toast'
                    : 'quick-toast quick-toast-err'
                }
                role="status"
              >
                <span>{quickFeedback.message}</span>
                <button
                  type="button"
                  className="btn btn-xs"
                  aria-label="关闭提示"
                  onClick={() => setQuickFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}
          </section>

          <aside className="desktop-inspector" aria-label="常驻系统功能坞">
            <nav className="desktop-inspector-tabs" aria-label="功能页签">
              {inspectorPages.map((page, idx) => {
                const active = inspectorTab === page.id;
                const badge =
                  page.id === 'quests'
                    ? quests.active.length
                    : page.id === 'clues'
                      ? clues.clues.length
                      : undefined;
                return (
                  <button
                    key={page.id}
                    type="button"
                    className={`${
                      active
                        ? 'desktop-inspector-tab desktop-inspector-tab-active'
                        : 'desktop-inspector-tab'
                    }${!active && highlightTarget === page.id ? ' dock-btn-pulse' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleSelectTab(page.id)}
                  >
                    <span className="desktop-tab-hotkey">{idx + 1}</span>
                    <span>{page.label}</span>
                    {badge !== undefined && badge > 0 && (
                      <span className="tab-badge">{badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="desktop-inspector-body">
              <div key={inspectorTab} className="panel-swap-wrap">
                {renderSystemPanel(inspectorTab)}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        <div className="game-stage">
          <LeftOverlayDock
            config={quickConfig}
            mapOpen={mapOpen}
            dungeonOpen={dungeonOpen}
            idleOpen={idleOpen}
            scriptOpen={scriptOpen}
            docsOpen={docsOpen}
            searchable={room.searchable}
            highlightTarget={highlightTarget}
            inventory={player.inventory}
            onTriggerButton={handleTriggerQuickButton}
            onUpdateConfig={updateQuickConfig}
            onResetConfig={resetQuickConfig}
            onOpenEditor={openQuickEditor}
            onOpenDocs={openDocsModal}
          />

          <div
            className={
              quickConfig.collapsedMinimal
                ? 'game-main game-main-minimal-dock'
                : 'game-main game-main-dock-padded'
            }
          >
            {activeTab === 'scene' ? (
              sceneElement
            ) : (
              <div key={activeTab} className="panel-swap-wrap">
                {renderSystemPanel(activeTab)}
              </div>
            )}

            {quickFeedback && (
              <div
                className={
                  quickFeedback.ok
                    ? 'quick-toast'
                    : 'quick-toast quick-toast-err'
                }
                role="status"
              >
                <span>{quickFeedback.message}</span>
                <button
                  type="button"
                  className="btn btn-xs"
                  aria-label="关闭提示"
                  onClick={() => setQuickFeedback(null)}
                >
                  ×
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {mapOpen && (
        <ModalSheet
          ariaLabel="区域全图浮层"
          title={terms?.map ?? '区域全图'}
          className="map-modal"
          bodyClassName="modal-body-flush"
          onClose={() => setMapOpen(false)}
        >
          <MapPage
            session={activeSession}
            currentMap={map}
            title={terms?.map ?? '地图'}
            onTravelTo={handleTravelTo}
          />
        </ModalSheet>
      )}

      {scriptOpen && (
        <ScriptDrawer
          worldId={worldId}
          debugEnabled={debugEnabled}
          pinnedScriptIds={pinnedScriptIds}
          onTogglePin={handleTogglePinScript}
          onScriptsChanged={notifyScriptsChanged}
          onOpenDocs={openDocsModal}
          onClose={() => setScriptOpen(false)}
          onExecuteCommand={handleExecuteCommand}
          onRunScript={handleRunScript}
        />
      )}

      {docsOpen && (
        <CommandDocsModal
          debugEnabled={debugEnabled}
          onRunCommand={handleExecuteCommand}
          onPinCommand={handlePinCommand}
          onClose={() => setDocsOpen(false)}
        />
      )}

      {quickEditorOpen && (
        <QuickBarEditor
          bundle={activeSession.bundle}
          config={quickConfig}
          scripts={allScripts}
          inventory={player.inventory}
          onChange={updateQuickConfig}
          onOpenDocs={openDocsModal}
          onReset={resetQuickConfig}
          onClose={() => setQuickEditorOpen(false)}
        />
      )}

      {activeShopNpc && (
        <ShopModal
          npc={activeShopNpc}
          inventory={player.inventory}
          money={player.money ?? 0}
          currencyLabel={currencyLabel}
          onBuy={handleBuy}
          onSell={handleSell}
          onClose={() => setShopNpcId(null)}
        />
      )}

      {appearanceOpen && player.appearance && (
        <AppearanceModal
          appearance={player.appearance}
          onSelect={(appearanceId) => {
            activeSession.dispatch({
              type: 'selectAppearance',
              playerId: activeSession.playerId,
              appearanceId,
            });
          }}
          onClose={() => setAppearanceOpen(false)}
        />
      )}

      {dungeonOpen && (
        <DungeonModal
          dungeon={dungeon}
          onEnter={(dungeonId) => {
            const res = dispatchWithFeedback({
              type: 'enterDungeon',
              playerId: activeSession.playerId,
              dungeonId,
            });
            if (res.ok) {
              setDungeonOpen(false);
              setActiveTab('scene');
            }
          }}
          onLeave={() => {
            const res = dispatchWithFeedback({
              type: 'leaveDungeon',
              playerId: activeSession.playerId,
            });
            if (res.ok) {
              setDungeonOpen(false);
              setActiveTab('scene');
            }
          }}
          onReset={() => {
            const res = dispatchWithFeedback({
              type: 'resetDungeon',
              playerId: activeSession.playerId,
            });
            if (res.ok) {
              setDungeonOpen(false);
              setActiveTab('scene');
            }
          }}
          onClose={() => setDungeonOpen(false)}
        />
      )}

      {idleOpen && (
        <IdleModal
          idle={idle}
          onStart={(activityId) =>
            dispatchWithFeedback({
              type: 'startIdle',
              playerId: activeSession.playerId,
              activityId,
            })
          }
          onStop={() =>
            dispatchWithFeedback({
              type: 'stopIdle',
              playerId: activeSession.playerId,
            })
          }
          onClose={() => setIdleOpen(false)}
        />
      )}

      {combat && combat.active && (
        <CombatArena
          combat={combat}
          hasAfterlife={Boolean(activeSession.bundle.manifest.lifecycle?.afterlife)}
          onAttack={() =>
            activeSession.dispatch({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'attack',
            })
          }
          onUseMove={(moveId) =>
            activeSession.dispatch({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'skill',
              moveId,
            })
          }
          onDefend={() =>
            activeSession.dispatch({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'defend',
            })
          }
          onUseItem={(itemId) =>
            activeSession.dispatch({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'item',
              itemId,
            })
          }
          onFlee={() =>
            activeSession.dispatch({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'flee',
            })
          }
          onClose={() =>
            activeSession.dispatch({
              type: 'closeCombat',
              playerId: activeSession.playerId,
            })
          }
        />
      )}

      {player.afterlife?.active && !(combat && combat.active) && (
        <AfterlifeModal
          bundle={activeSession.bundle}
          playerName={player.name}
          afterlife={player.afterlife}
          profile={player.profile}
          seedBase={activeSession.engine.state.rng || 7}
          onResolve={(optionId, rebirth) => {
            activeSession.dispatch({
              type: 'resolveAfterlife',
              playerId: activeSession.playerId,
              optionId,
              ...(rebirth
                ? {
                    rebirth: {
                      playerName: rebirth.playerName,
                      ...(rebirth.identity ? { identity: rebirth.identity } : {}),
                      ...(rebirth.originId ? { originId: rebirth.originId } : {}),
                      ...(rebirth.appearanceId
                        ? { appearanceId: rebirth.appearanceId }
                        : {}),
                      talentIds: rebirth.talentIds,
                      rolledStats: rebirth.rolledStats,
                    },
                  }
                : {}),
            });
            setActiveTab('scene');
          }}
        />
      )}

      {!isDesktop && (
        <TabBar
          activeTab={activeTab}
          onChange={handleSelectTab}
          pages={pages}
          highlightTarget={highlightTarget}
          badges={{
            quests: quests.active.length,
            clues: clues.clues.length,
          }}
        />
      )}
    </main>
  );
}
