import { useEffect, useState } from 'react';
import {
  type GameState,
  findPathToRoom,
  getOnboardingView,
  parseTextCommand,
} from '@mud/engine-core';
import { AfterlifeModal } from '../components/AfterlifeModal';
import { CombatArena } from '../components/CombatArena';
import { CommandDocsModal } from '../components/CommandDocsModal';
import { LeftOverlayDock } from '../components/LeftOverlayDock';
import { QuickBarEditor } from '../components/QuickBarEditor';
import { ScriptDrawer, type ScriptRunResult } from '../components/ScriptDrawer';
import { ShopModal } from '../components/ShopModal';
import { StatusBar } from '../components/StatusBar';
import { TabBar } from '../components/TabBar';
import { GameSession, type SessionDeps } from '../game/GameSession';
import { useActionChannel } from '../game/useActionChannel';
import { useGame } from '../game/useGame';
import { CharacterPage } from '../pages/CharacterPage';
import { CluesPage } from '../pages/CluesPage';
import { InventoryPage } from '../pages/InventoryPage';
import { MapPage } from '../pages/MapPage';
import { QuestsPage } from '../pages/QuestsPage';
import { ScenePage } from '../pages/ScenePage';
import { SkillsPage } from '../pages/SkillsPage';
import { SystemPage } from '../pages/SystemPage';
import {
  type OnboardingProgress,
  loadOnboardingProgress,
  saveOnboardingProgress,
} from '../persistence/onboardingStore';
import {
  type QuickBarConfig,
  type QuickButtonDef,
  loadQuickBarConfig,
  resetQuickBarConfig,
  saveQuickBarConfig,
} from '../persistence/quickBarStore';
import {
  type ScriptPreset,
  getBuiltinScripts,
  loadCustomScripts,
} from '../persistence/scriptStore';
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
}

export function GameScreen({
  session,
  onReplaceSession,
  onBackToTitle,
  deps,
  enableActionChannel,
}: GameScreenProps) {
  const [localSessionState, setLocalSessionState] = useState<{
    base: GameSession;
    current: GameSession;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<SystemPageId>('scene');
  const [mapOpen, setMapOpen] = useState(false);
  const [scriptOpen, setScriptOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [quickEditorOpen, setQuickEditorOpen] = useState(false);
  const [shopNpcId, setShopNpcId] = useState<string | null>(null);
  const [debugEnabled, setDebugEnabled] = useState(() => session.debug);
  const [quickFeedback, setQuickFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [, setScriptsRevision] = useState(0);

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
  const sessionSlot = activeSession.slot;

  const [quickConfigState, setQuickConfigState] = useState<{
    worldId: string;
    config: QuickBarConfig;
  }>(() => ({
    worldId,
    config: loadQuickBarConfig(activeSession.bundle),
  }));

  const quickConfig =
    quickConfigState.worldId === worldId
      ? quickConfigState.config
      : loadQuickBarConfig(activeSession.bundle);

  const [onboardingState, setOnboardingState] = useState<{
    key: string;
    progress: OnboardingProgress;
  }>(() => ({
    key: `${worldId}:slot${sessionSlot}`,
    progress: loadOnboardingProgress(worldId, sessionSlot),
  }));

  const onboardingKey = `${worldId}:slot${sessionSlot}`;
  const onboardingProgress =
    onboardingState.key === onboardingKey
      ? onboardingState.progress
      : loadOnboardingProgress(worldId, sessionSlot);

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

  const { room, player, map, quests, clues, skills, combat, dialogue, log } =
    useGame(activeSession);
  const { manifest } = activeSession.bundle;
  const terms = manifest.terms;

  const manualDoneSet = new Set(onboardingProgress.manualDone);
  const onboardingView = getOnboardingView(
    activeSession.engine,
    activeSession.playerId,
    manualDoneSet,
  );
  const highlightTarget = !onboardingProgress.dismissed
    ? onboardingView.currentStep?.highlight
    : undefined;

  const allScripts = [
    ...getBuiltinScripts(worldId),
    ...loadCustomScripts(worldId),
  ];
  const pinnedScriptIds = new Set(
    quickConfig.buttons
      .filter((b) => b.action.kind === 'script')
      .map((b) => (b.action as { kind: 'script'; scriptId: string }).scriptId),
  );

  const pages = resolveSystemPages(terms);
  const labelOf = (id: SystemPageId) =>
    pages.find((p) => p.id === id)?.label ?? id;

  const currencyLabel = manifest.currencyStat
    ? (manifest.stats.find((s) => s.id === manifest.currencyStat)?.name ??
      manifest.currencyStat)
    : undefined;

  function updateQuickConfig(next: QuickBarConfig) {
    saveQuickBarConfig(worldId, next);
    setQuickConfigState({ worldId, config: next });
  }

  function updateOnboardingProgress(next: OnboardingProgress) {
    saveOnboardingProgress(worldId, sessionSlot, next);
    setOnboardingState({ key: onboardingKey, progress: next });
  }

  function completeMapOnboardingIfNeeded() {
    const manualSteps = manifest.onboarding?.steps.filter(
      (s) => s.highlight === 'map' && !s.doneIf,
    );
    if (!manualSteps || manualSteps.length === 0) {
      return;
    }
    const nextDone = new Set(onboardingProgress.manualDone);
    let changed = false;
    for (const step of manualSteps) {
      if (!nextDone.has(step.id)) {
        nextDone.add(step.id);
        changed = true;
      }
    }
    if (changed) {
      updateOnboardingProgress({
        ...onboardingProgress,
        manualDone: [...nextDone],
      });
    }
  }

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
    setQuickEditorOpen(false);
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
    startChannel('搜寻四周', 550, () => {
      activeSession.dispatch({ type: 'search', playerId: activeSession.playerId });
      if (activeTab !== 'scene') {
        setActiveTab('scene');
      }
    });
  }

  function handleRailLook() {
    activeSession.dispatch({ type: 'look', playerId: activeSession.playerId });
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
  }

  function openMapModal(forceOpen?: boolean) {
    setScriptOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setShopNpcId(null);
    setMapOpen((prev) => {
      const next = forceOpen ?? !prev;
      if (next) {
        completeMapOnboardingIfNeeded();
      }
      return next;
    });
  }

  function openScriptDrawer() {
    setMapOpen(false);
    setDocsOpen(false);
    setQuickEditorOpen(false);
    setShopNpcId(null);
    setScriptOpen((prev) => !prev);
  }

  function openDocsModal() {
    setMapOpen(false);
    setScriptOpen(false);
    setQuickEditorOpen(false);
    setShopNpcId(null);
    setDocsOpen(true);
  }

  function openQuickEditor() {
    setMapOpen(false);
    setScriptOpen(false);
    setDocsOpen(false);
    setShopNpcId(null);
    setQuickEditorOpen(true);
  }

  function handleTravelTo(targetRoomId: string): string | null {
    const pathRes = findPathToRoom(
      activeSession.engine,
      activeSession.playerId,
      targetRoomId,
    );
    if (!pathRes.ok) {
      return pathRes.reason;
    }
    for (const dir of pathRes.dirs) {
      const res = activeSession.dispatch({
        type: 'move',
        playerId: activeSession.playerId,
        dir,
      });
      if (!res.ok) {
        return res.error ?? '行进途中受阻。';
      }
    }
    setMapOpen(false);
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
    return null;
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

  function handleTogglePinScript(preset: ScriptPreset) {
    if (pinnedScriptIds.has(preset.id)) {
      updateQuickConfig({
        ...quickConfig,
        buttons: quickConfig.buttons.filter(
          (b) => !(b.action.kind === 'script' && b.action.scriptId === preset.id),
        ),
      });
      return;
    }
    const id = `qb-script-${preset.id}-${Date.now().toString(36)}`;
    updateQuickConfig({
      ...quickConfig,
      buttons: [
        ...quickConfig.buttons,
        {
          id,
          label: preset.name,
          color: 'gold',
          action: { kind: 'script', scriptId: preset.id },
        },
      ],
    });
  }

  function handlePinCommand(label: string, command: string) {
    const id = `qb-cmd-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`;
    const nextButton: QuickButtonDef = {
      id,
      label,
      shortLabel: label.slice(0, 2),
      color: 'accent',
      pinned: true,
      action: { kind: 'command', command },
    };
    const pinnedPart = quickConfig.buttons.filter((b) => b.pinned !== false);
    const unpinnedPart = quickConfig.buttons.filter((b) => b.pinned === false);
    updateQuickConfig({
      ...quickConfig,
      buttons: [...pinnedPart, nextButton, ...unpinnedPart],
    });
  }

  function handleTriggerQuickButton(btn: QuickButtonDef) {
    const act = btn.action;
    if (act.kind === 'builtin') {
      setQuickFeedback(null);
      if (act.target === 'search') handleRailSearch();
      else if (act.target === 'look') handleRailLook();
      else if (act.target === 'map') openMapModal(true);
      else if (act.target === 'quests') setActiveTab('quests');
      else if (act.target === 'clues') setActiveTab('clues');
      else if (act.target === 'skills') setActiveTab('skills');
      else if (act.target === 'docs') openDocsModal();
      else if (act.target === 'scripts') {
        setMapOpen(false);
        setDocsOpen(false);
        setQuickEditorOpen(false);
        setScriptOpen(true);
      }
      return;
    }

    if (act.kind === 'item') {
      const itemDef = activeSession.bundle.items[act.itemId];
      const castMs = itemDef?.castMs ?? 700;
      startChannel(`使用「${btn.label}」`, castMs, () => {
        const res = activeSession.dispatch({
          type: 'use',
          playerId: activeSession.playerId,
          item: act.itemId,
        });
        setQuickFeedback(
          res.ok
            ? { ok: true, message: `已使用「${btn.label}」。` }
            : { ok: false, message: res.error ?? `使用「${btn.label}」失败` },
        );
      });
      return;
    }

    if (act.kind === 'script') {
      const latestScripts = [
        ...getBuiltinScripts(worldId),
        ...loadCustomScripts(worldId),
      ];
      const preset = latestScripts.find((s) => s.id === act.scriptId);
      if (!preset) {
        setQuickFeedback({
          ok: false,
          message: `未找到脚本「${btn.label}」（可能已被删除）。`,
        });
        return;
      }
      const result = handleRunScript(preset);
      setQuickFeedback(result);
      return;
    }

    const err = handleExecuteCommand(act.command);
    setQuickFeedback(
      err
        ? { ok: false, message: err }
        : { ok: true, message: `已执行「${btn.label}」。` },
    );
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
        onCancelChannel={cancelChannel}
        onOpenMap={() => openMapModal(true)}
      />

      <div className="game-stage">
        <LeftOverlayDock
          config={quickConfig}
          mapOpen={mapOpen}
          scriptOpen={scriptOpen}
          docsOpen={docsOpen}
          searchable={room.searchable}
          highlightTarget={highlightTarget}
          inventory={player.inventory}
          onTriggerButton={handleTriggerQuickButton}
          onUpdateConfig={updateQuickConfig}
          onResetConfig={() => {
            const def = resetQuickBarConfig(activeSession.bundle);
            setQuickConfigState({ worldId, config: def });
          }}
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
          {activeTab === 'scene' && (
            <ScenePage
              room={room}
              log={log}
              inventory={player.inventory}
              dialogue={dialogue}
              onboardingView={onboardingView}
              onboardingDismissed={onboardingProgress.dismissed}
              highlightTarget={highlightTarget}
              terms={terms}
              onDismissOnboarding={() =>
                updateOnboardingProgress({
                  ...onboardingProgress,
                  dismissed: true,
                })
              }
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
              onOpenMap={() => openMapModal(true)}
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
                setScriptOpen(false);
                setQuickEditorOpen(false);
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
                setScriptOpen(false);
                setQuickEditorOpen(false);
                setShopNpcId(null);
                activeSession.dispatch({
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

          {activeTab === 'skills' && (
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
                startChannel(
                  `演练「${skillDef?.name ?? skill}」`,
                  650,
                  () => {
                    activeSession.dispatch({
                      type: 'practiceSkill',
                      playerId: activeSession.playerId,
                      skill,
                    });
                  },
                );
              }}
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
              onUse={(item) => {
                const itemDef = activeSession.bundle.items[item];
                const castMs = itemDef?.castMs ?? 0;
                startChannel(
                  `使用「${itemDef?.name ?? item}」`,
                  castMs,
                  () => {
                    activeSession.dispatch({
                      type: 'use',
                      playerId: activeSession.playerId,
                      item,
                    });
                  },
                );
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
              showOnboardingRestart={onboardingView.enabled}
              onToggleDebug={handleToggleDebug}
              onOpenScripts={() => {
                setMapOpen(false);
                setDocsOpen(false);
                setQuickEditorOpen(false);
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
          )}

          {quickFeedback && (
            <div
              className={
                quickFeedback.ok ? 'quick-toast' : 'quick-toast quick-toast-err'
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
                onTravelTo={handleTravelTo}
              />
            </div>
          </div>
        </div>
      )}

      {scriptOpen && (
        <ScriptDrawer
          worldId={worldId}
          debugEnabled={debugEnabled}
          pinnedScriptIds={pinnedScriptIds}
          onTogglePin={handleTogglePinScript}
          onScriptsChanged={() => setScriptsRevision((v) => v + 1)}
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
          onChange={updateQuickConfig}
          onOpenDocs={openDocsModal}
          onReset={() => {
            const def = resetQuickBarConfig(activeSession.bundle);
            setQuickConfigState({ worldId, config: def });
          }}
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
