import type {
  ActiveDialogueView,
  AreaMapView,
  LogEntry,
  PlayerInventoryView,
  RoomView,
} from '@mud/engine-core';
import { CommandBar } from '../components/CommandBar';
import { DialogueBox } from '../components/DialogueBox';
import { MessageLog } from '../components/MessageLog';
import { ScenePanel } from '../components/ScenePanel';

export interface ScenePageProps {
  room: RoomView;
  map: AreaMapView;
  log: readonly LogEntry[];
  inventory?: readonly PlayerInventoryView[];
  dialogue?: ActiveDialogueView | null;
  showCommandBar?: boolean;
  debugEnabled?: boolean;
  terms?: Record<string, string>;
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onOpenFullMap(): void;
  onSearch?(): void;
  onTalk?(npcId: string): void;
  onChooseDialogue?(choiceId: string): void;
  onCloseDialogue?(): void;
  onInteract?(propId: string, actionId: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
  onPuzzleStep?(propId: string, step: string): void;
  onPuzzleAnswer?(propId: string, answer: string): void;
  onExecuteCommand?(input: string): string | null;
}

export function ScenePage({
  room,
  map,
  log,
  inventory = [],
  dialogue = null,
  showCommandBar = true,
  debugEnabled = false,
  terms,
  onMove,
  onLook,
  onExamine,
  onTake,
  onOpenFullMap,
  onSearch,
  onTalk,
  onChooseDialogue,
  onCloseDialogue,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
  onExecuteCommand,
}: ScenePageProps) {
  return (
    <div className="scene-view">
      <ScenePanel
        room={room}
        map={map}
        inventory={inventory}
        terms={terms}
        onMove={onMove}
        onLook={onLook}
        onExamine={onExamine}
        onTake={onTake}
        onOpenFullMap={onOpenFullMap}
        onSearch={onSearch}
        onTalk={onTalk}
        onInteract={onInteract}
        onUseOn={onUseOn}
        onPuzzleStep={onPuzzleStep}
        onPuzzleAnswer={onPuzzleAnswer}
      />
      {dialogue && onChooseDialogue && onCloseDialogue && (
        <DialogueBox
          dialogue={dialogue}
          onChoose={onChooseDialogue}
          onClose={onCloseDialogue}
        />
      )}
      <MessageLog entries={log} />
      {showCommandBar && onExecuteCommand && (
        <CommandBar debug={debugEnabled} onExecute={onExecuteCommand} />
      )}
    </div>
  );
}
