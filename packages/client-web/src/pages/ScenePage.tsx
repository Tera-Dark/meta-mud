import { useState } from 'react';
import type {
  ActiveDialogueView,
  LogEntry,
  OnboardingHighlight,
  OnboardingView,
  PlayerInventoryView,
  RoomView,
} from '@mud/engine-core';
import { CompassPad } from '../components/CompassPad';
import { DialogueBox } from '../components/DialogueBox';
import {
  EntityDetailModal,
  type EntityModalTarget,
} from '../components/EntityDetailModal';
import type {
  BlockedMoveInfo,
  RoomTransitionInfo,
} from '../game/useRoomTransition';
import type { ChatChannel, OnlineStatusInfo } from '../game/sessionTypes';
import { MessageLog } from '../components/MessageLog';
import { OnboardingBanner } from '../components/OnboardingBanner';
import { ScenePanel } from '../components/ScenePanel';

export interface ScenePageProps {
  room: RoomView;
  log: readonly LogEntry[];
  inventory?: readonly PlayerInventoryView[];
  dialogue?: ActiveDialogueView | null;
  onboardingView?: OnboardingView;
  onboardingDismissed?: boolean;
  hideInlineOnboarding?: boolean;
  highlightTarget?: OnboardingHighlight;
  terms?: Record<string, string>;
  roomTransition?: RoomTransitionInfo | null;
  blockedMove?: BlockedMoveInfo | null;
  onDismissOnboarding?(): void;
  onMove(dir: string): void;
  onLook(): void;
  onOpenMap?(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onTalk?(npcId: string): void;
  onNpcAction?(npcId: string, actionId: string): void;
  onOpenShop?(npcId: string): void;
  onGift?(npcId: string, itemId: string): void;
  onStartCombat?(npcId: string, mode: 'spar' | 'real'): void;
  onChooseDialogue?(choiceId: string): void;
  onCloseDialogue?(): void;
  onInteract?(propId: string, actionId: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
  onPuzzleStep?(propId: string, step: string): void;
  onPuzzleAnswer?(propId: string, answer: string): void;
  onInspectPlayer?(targetPlayerId: string): void;
  onWhisper?(targetPlayerId: string, text: string): void;
  onChallengePlayer?(targetPlayerId: string, mode: 'spar' | 'real'): void;
  onlineStatus?: OnlineStatusInfo;
  onSendChat?(channel: ChatChannel, text: string): { ok: boolean; error?: string };
}

type SelectionState = {
  roomId: string;
  kind: 'npc' | 'prop' | 'item' | 'player';
  id: string;
} | null;

/**
 * M6 三段式主场景页：
 * 1. 上段：纯场景详情与实体入口（无内嵌抽屉）
 * 2. 中段：固定锚定的八方小地图缩影
 * 3. 下段：独立滚动的江湖见闻日志
 * 实体交互统一通过独立模态弹窗完成。
 */
export function ScenePage({
  room,
  log,
  inventory = [],
  dialogue = null,
  onboardingView,
  onboardingDismissed = false,
  hideInlineOnboarding = false,
  highlightTarget,
  terms,
  roomTransition = null,
  blockedMove = null,
  onDismissOnboarding,
  onMove,
  onLook,
  onOpenMap,
  onExamine,
  onTake,
  onTalk,
  onNpcAction,
  onOpenShop,
  onGift,
  onStartCombat,
  onChooseDialogue,
  onCloseDialogue,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
  onInspectPlayer,
  onWhisper,
  onChallengePlayer,
  onlineStatus,
  onSendChat,
}: ScenePageProps) {
  const [selection, setSelection] = useState<SelectionState>(null);

  const activeSelection =
    selection && selection.roomId === room.id ? selection : null;

  let modalTarget: EntityModalTarget | null = null;
  if (activeSelection?.kind === 'npc') {
    const npc = room.npcs.find((n) => n.id === activeSelection.id);
    if (npc) modalTarget = { kind: 'npc', npc };
  } else if (activeSelection?.kind === 'prop') {
    const prop = room.props.find((p) => p.id === activeSelection.id);
    if (prop) modalTarget = { kind: 'prop', prop };
  } else if (activeSelection?.kind === 'item') {
    const item = room.items.find((i) => i.item === activeSelection.id);
    if (item) modalTarget = { kind: 'item', item };
  } else if (activeSelection?.kind === 'player') {
    const otherPlayer = (room.players ?? []).find(
      (p) => p.id === activeSelection.id,
    );
    if (otherPlayer) modalTarget = { kind: 'player', player: otherPlayer };
  }

  return (
    <div className="scene-view">
      {onboardingView &&
        onboardingView.enabled &&
        !onboardingDismissed &&
        !hideInlineOnboarding &&
        onDismissOnboarding && (
          <OnboardingBanner
            view={onboardingView}
            onDismiss={onDismissOnboarding}
          />
        )}

      <ScenePanel
        room={room}
        highlightTarget={highlightTarget}
        roomTransition={roomTransition}
        selectedEntity={
          modalTarget
            ? { kind: activeSelection!.kind, id: activeSelection!.id }
            : null
        }
        terms={terms}
        onSelectEntity={(target) =>
          setSelection((prev) =>
            prev &&
            prev.roomId === room.id &&
            prev.kind === target.kind &&
            prev.id === target.id
              ? null
              : { roomId: room.id, kind: target.kind, id: target.id },
          )
        }
        onTake={onTake}
      />

      <CompassPad
        roomName={room.name}
        exits={room.exits}
        highlighted={highlightTarget === 'compass'}
        roomTransition={roomTransition}
        blockedMove={blockedMove}
        onMove={onMove}
        onLook={onLook}
        onOpenMap={onOpenMap}
      />

      <MessageLog
        entries={log}
        onlineStatus={onlineStatus}
        onSendChat={onSendChat}
      />

      {modalTarget && (
        <EntityDetailModal
          target={modalTarget}
          inventory={inventory}
          latestLogText={log[log.length - 1]?.text}
          onClose={() => setSelection(null)}
          onExamine={onExamine}
          onTake={onTake}
          onTalk={onTalk}
          onNpcAction={onNpcAction}
          onOpenShop={onOpenShop}
          onGift={onGift}
          onStartCombat={onStartCombat}
          onInteract={onInteract}
          onUseOn={onUseOn}
          onPuzzleStep={onPuzzleStep}
          onPuzzleAnswer={onPuzzleAnswer}
          onInspectPlayer={onInspectPlayer}
          onWhisper={onWhisper}
          onChallengePlayer={onChallengePlayer}
        />
      )}

      {dialogue && onChooseDialogue && onCloseDialogue && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="人物对话弹窗"
        >
          <div className="modal-sheet dialogue-modal">
            <DialogueBox
              dialogue={dialogue}
              onChoose={onChooseDialogue}
              onClose={onCloseDialogue}
            />
          </div>
        </div>
      )}
    </div>
  );
}
