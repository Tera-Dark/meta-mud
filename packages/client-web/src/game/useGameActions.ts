import { useEffect, useState } from 'react';
import {
  findPathToRoom,
  getOnboardingView,
  parseTextCommand,
} from '@mud/engine-core';
import type { ScriptRunResult } from '../components/ScriptDrawer';
import type { GameSession } from './GameSession';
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
  toggleItemQuickButton,
} from '../persistence/quickBarStore';
import {
  type ScriptPreset,
  getBuiltinScripts,
  loadCustomScripts,
} from '../persistence/scriptStore';
import type { SystemPageId } from '../systems/systemPages';

export interface UseGameActionsParams {
  activeSession: GameSession;
  activeTab: SystemPageId;
  debugEnabled: boolean;
  startChannel(
    label: string,
    durationMs: number,
    onComplete: () => void,
  ): void;
  setActiveTab(tab: SystemPageId): void;
  openMapModal(forceOpen?: boolean): void;
  closeMapModal(): void;
  openScriptPanel(): void;
  openDocsModal(): void;
  openDungeonModal?(): void;
  openIdleModal?(): void;
}

/**
 * 封装游戏主界面的指令解析、脚本执行、寻路移动、快捷功架与新手引导状态管理。
 */
export function useGameActions({
  activeSession,
  activeTab,
  debugEnabled,
  startChannel,
  setActiveTab,
  openMapModal,
  closeMapModal,
  openScriptPanel,
  openDocsModal,
  openDungeonModal,
  openIdleModal,
}: UseGameActionsParams) {
  const worldId = activeSession.bundle.manifest.id;
  const sessionSlot = activeSession.slot;
  const { manifest } = activeSession.bundle;

  const [quickFeedback, setQuickFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [, setScriptsRevision] = useState(0);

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

  const onboardingKey = `${worldId}:slot${sessionSlot}`;
  const [onboardingState, setOnboardingState] = useState<{
    key: string;
    progress: OnboardingProgress;
  }>(() => ({
    key: onboardingKey,
    progress: loadOnboardingProgress(worldId, sessionSlot),
  }));

  const onboardingProgress =
    onboardingState.key === onboardingKey
      ? onboardingState.progress
      : loadOnboardingProgress(worldId, sessionSlot);

  const manualDoneSet = new Set(onboardingProgress.manualDone);
  const onboardingView = getOnboardingView(
    activeSession.engine,
    activeSession.playerId,
    manualDoneSet,
  );

  // 将所有已达成过的引导步骤自动锁存，避免离开目标房间、读档或复活后引导进度倒退或覆盖 dismissed 状态
  useEffect(() => {
    if (!onboardingView.enabled) {
      return;
    }
    const newlyCompleted = onboardingView.steps
      .filter((step) => step.done && !onboardingProgress.manualDone.includes(step.id))
      .map((step) => step.id);
    if (newlyCompleted.length === 0) {
      return;
    }
    setOnboardingState((prev) => {
      const latest =
        prev.key === onboardingKey
          ? prev.progress
          : loadOnboardingProgress(worldId, sessionSlot);
      const mergedDone = Array.from(
        new Set([...latest.manualDone, ...newlyCompleted]),
      );
      const nextProgress: OnboardingProgress = {
        dismissed: latest.dismissed,
        manualDone: mergedDone,
      };
      saveOnboardingProgress(worldId, sessionSlot, nextProgress);
      return { key: onboardingKey, progress: nextProgress };
    });
  }, [onboardingView.enabled, onboardingView.steps, onboardingProgress.manualDone, worldId, sessionSlot, onboardingKey]);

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

  const pinnedItemIds = new Set(
    quickConfig.buttons
      .filter((b) => b.action.kind === 'item')
      .map((b) => (b.action as { kind: 'item'; itemId: string }).itemId),
  );

  function handleToggleQuickItem(item: {
    item: string;
    name: string;
    category?: string;
  }) {
    const res = toggleItemQuickButton(quickConfig, item);
    updateQuickConfig(res.config);
    setQuickFeedback({
      ok: true,
      message: res.added
        ? `已将「${item.name}」设为快捷功架按钮`
        : `已将「${item.name}」移出快捷功架`,
    });
  }

  function updateQuickConfig(next: QuickBarConfig) {
    saveQuickBarConfig(worldId, next);
    setQuickConfigState({ worldId, config: next });
  }

  function resetQuickConfig() {
    const def = resetQuickBarConfig(activeSession.bundle);
    setQuickConfigState({ worldId, config: def });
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
      activeSession.dispatch({
        type: 'search',
        playerId: activeSession.playerId,
      });
      if (activeTab !== 'scene') {
        setActiveTab('scene');
      }
    });
  }

  function handleRailLook() {
    activeSession.dispatch({
      type: 'look',
      playerId: activeSession.playerId,
    });
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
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
    closeMapModal();
    if (activeTab !== 'scene') {
      setActiveTab('scene');
    }
    return null;
  }

  function handleTogglePinScript(preset: ScriptPreset) {
    if (pinnedScriptIds.has(preset.id)) {
      updateQuickConfig({
        ...quickConfig,
        buttons: quickConfig.buttons.filter(
          (b) =>
            !(b.action.kind === 'script' && b.action.scriptId === preset.id),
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
      else if (act.target === 'scripts') openScriptPanel();
      else if (act.target === 'dungeon') openDungeonModal?.();
      else if (act.target === 'idle') openIdleModal?.();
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

  function notifyScriptsChanged() {
    setScriptsRevision((v) => v + 1);
  }

  return {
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
  };
}
