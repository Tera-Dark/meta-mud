import type {
  ActiveDialogueView,
  LogEntry,
  OnboardingHighlight,
  OnboardingView,
  PlayerInventoryView,
  RoomView,
} from '@mud/engine-core';
import { DialogueBox } from '../components/DialogueBox';
import { MessageLog } from '../components/MessageLog';
import { OnboardingBanner } from '../components/OnboardingBanner';
import { QuickActionBar } from '../components/QuickActionBar';
import { ScenePanel } from '../components/ScenePanel';
import type { QuickBarConfig, QuickButtonDef } from '../persistence/quickBarStore';

export interface ScenePageProps {
  room: RoomView;
  log: readonly LogEntry[];
  inventory?: readonly PlayerInventoryView[];
  dialogue?: ActiveDialogueView | null;
  onboardingView?: OnboardingView;
  onboardingDismissed?: boolean;
  highlightTarget?: OnboardingHighlight;
  quickBarConfig?: QuickBarConfig;
  quickFeedback?: { ok: boolean; message: string } | null;
  terms?: Record<string, string>;
  onDismissOnboarding?(): void;
  onTriggerQuickButton?(button: QuickButtonDef): void;
  onOpenQuickEditor?(): void;
  onMove(dir: string): void;
  onLook(): void;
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
}

export function ScenePage({
  room,
  log,
  inventory = [],
  dialogue = null,
  onboardingView,
  onboardingDismissed = false,
  highlightTarget,
  quickBarConfig,
  quickFeedback,
  terms,
  onDismissOnboarding,
  onTriggerQuickButton,
  onOpenQuickEditor,
  onMove,
  onLook,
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
}: ScenePageProps) {
  return (
    <div className="scene-view">
      {onboardingView &&
        onboardingView.enabled &&
        !onboardingDismissed &&
        onDismissOnboarding && (
          <OnboardingBanner
            view={onboardingView}
            onDismiss={onDismissOnboarding}
          />
        )}

      <ScenePanel
        room={room}
        inventory={inventory}
        highlightTarget={highlightTarget}
        terms={terms}
        onMove={onMove}
        onLook={onLook}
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
      />

      {quickBarConfig &&
        quickBarConfig.position === 'bottom' &&
        onTriggerQuickButton &&
        onOpenQuickEditor && (
          <QuickActionBar
            buttons={quickBarConfig.buttons}
            inventory={inventory}
            highlightTarget={highlightTarget}
            feedback={quickFeedback}
            onTrigger={onTriggerQuickButton}
            onOpenEditor={onOpenQuickEditor}
          />
        )}

      <MessageLog entries={log} />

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
