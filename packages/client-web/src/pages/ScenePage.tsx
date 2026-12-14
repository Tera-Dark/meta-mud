import type {
  ActiveDialogueView,
  LogEntry,
  PlayerInventoryView,
  RoomView,
} from '@mud/engine-core';
import { DialogueBox } from '../components/DialogueBox';
import { MessageLog } from '../components/MessageLog';
import { ScenePanel } from '../components/ScenePanel';

export interface ScenePageProps {
  room: RoomView;
  log: readonly LogEntry[];
  inventory?: readonly PlayerInventoryView[];
  dialogue?: ActiveDialogueView | null;
  terms?: Record<string, string>;
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onTalk?(npcId: string): void;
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
  terms,
  onMove,
  onLook,
  onExamine,
  onTake,
  onTalk,
  onChooseDialogue,
  onCloseDialogue,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
}: ScenePageProps) {
  return (
    <div className="scene-view">
      <ScenePanel
        room={room}
        inventory={inventory}
        terms={terms}
        onMove={onMove}
        onLook={onLook}
        onExamine={onExamine}
        onTake={onTake}
        onTalk={onTalk}
        onInteract={onInteract}
        onUseOn={onUseOn}
        onPuzzleStep={onPuzzleStep}
        onPuzzleAnswer={onPuzzleAnswer}
      />
      <MessageLog entries={log} />
      {dialogue && onChooseDialogue && onCloseDialogue && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="人物对话弹窗">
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
