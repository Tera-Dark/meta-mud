import type { Id, WorldBundle } from '../content/types';
import { requirePlayer } from '../engine/events';
import type { GameState } from '../state/types';
import { renderTemplate } from '../systems/template';
import { createReadonlyChecker } from './helpers';

export interface QuestObjectiveView {
  id: Id;
  text: string;
  done: boolean;
}

export interface QuestItemView {
  id: Id;
  title: string;
  description: string;
  status: 'active' | 'completed';
  stageId: Id;
  stageTitle: string;
  stageDescription: string;
  objectives: QuestObjectiveView[];
}

export interface QuestView {
  active: QuestItemView[];
  completed: QuestItemView[];
}

/**
 * 构建指定玩家的任务日志只读视图（无副作用）。
 */
export function getQuestView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
): QuestView {
  const player = requirePlayer(src.state, playerId);
  const check = createReadonlyChecker(src, playerId);
  const templateCtx = { bundle: src.bundle, state: src.state, playerId };
  const questDefs = src.bundle.quests ?? {};

  const active: QuestItemView[] = [];
  const completed: QuestItemView[] = [];

  for (const [questId, record] of Object.entries(player.quests)) {
    const def = Object.hasOwn(questDefs, questId)
      ? questDefs[questId]
      : undefined;
    if (!def) {
      continue;
    }
    const stage =
      def.stages.find((s) => s.id === record.stageId) ?? def.stages[0];
    if (!stage) {
      continue;
    }

    const objectives: QuestObjectiveView[] = (stage.objectives ?? []).map(
      (obj) => ({
        id: obj.id,
        text: renderTemplate(obj.text, templateCtx),
        done: record.status === 'completed' ? true : check(obj.doneIf),
      }),
    );

    const item: QuestItemView = {
      id: def.id,
      title: def.title,
      description: renderTemplate(def.description, templateCtx),
      status: record.status,
      stageId: stage.id,
      stageTitle: stage.title,
      stageDescription: renderTemplate(stage.description, templateCtx),
      objectives,
    };

    if (record.status === 'active') {
      active.push(item);
    } else {
      completed.push(item);
    }
  }

  return { active, completed };
}
