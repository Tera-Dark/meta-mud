import type { Id, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { renderTemplate } from '../systems/template';
import { createReadonlyChecker } from './helpers';

export interface DialogueChoiceView {
  id: Id;
  text: string;
  locked?: boolean;
}

export interface ActiveDialogueView {
  dialogueId: Id;
  nodeId: Id;
  npcId?: Id;
  speaker?: string;
  text: string;
  choices: DialogueChoiceView[];
}

/**
 * 构建指定玩家当前正在进行的对话只读视图（无对话时返回 null，无副作用）。
 */
export function getDialogueView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): ActiveDialogueView | null {
  const player = requirePlayer(src.state, playerId);
  const active = player.activeDialogue;
  if (!active) {
    return null;
  }

  const dialogues = src.bundle.dialogues ?? {};
  const dlg = Object.hasOwn(dialogues, active.dialogueId)
    ? dialogues[active.dialogueId]
    : undefined;
  if (!dlg || !Object.hasOwn(dlg.nodes, active.nodeId)) {
    return null;
  }

  const node = dlg.nodes[active.nodeId]!;
  const check = createReadonlyChecker(src, playerId);
  const templateCtx = { bundle: src.bundle, state: src.state, playerId };

  const npcName =
    active.npcId && Object.hasOwn(src.bundle.npcs, active.npcId)
      ? src.bundle.npcs[active.npcId]?.name
      : undefined;
  const speaker = node.speaker ?? npcName;

  const choices: DialogueChoiceView[] = [];
  for (const choice of node.choices) {
    if (choice.visibleIf && !check(choice.visibleIf)) {
      continue;
    }
    const item: DialogueChoiceView = {
      id: choice.id,
      text: renderTemplate(choice.text, templateCtx),
    };
    if (choice.requires && !check(choice.requires)) {
      item.locked = true;
    }
    choices.push(item);
  }

  const view: ActiveDialogueView = {
    dialogueId: dlg.id,
    nodeId: node.id,
    text: renderTemplate(node.text, templateCtx),
    choices,
  };
  if (active.npcId !== undefined) {
    view.npcId = active.npcId;
  }
  if (speaker !== undefined) {
    view.speaker = speaker;
  }
  return view;
}
