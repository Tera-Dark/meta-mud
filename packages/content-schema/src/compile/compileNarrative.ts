import type {
  ClueDef,
  DialogueChoiceDef,
  DialogueDef,
  DialogueNodeDef,
  QuestDef,
  QuestObjectiveDef,
  QuestStageDef,
  WorldEventDef,
} from '@mud/engine-core';
import { formatPath, zodIssuesToErrors } from '../errors';
import { parseYamlFile } from '../parse';
import { cluesFileSchema } from '../schema/clues';
import { dialoguesFileSchema } from '../schema/dialogues';
import { eventsFileSchema } from '../schema/events';
import { questsFileSchema } from '../schema/quests';
import { compileInkDialogueFile } from './compileInkDialogue';
import {
  type CompileContext,
  createRuleCollector,
  normCond,
  normEffects,
  registerUnique,
} from './helpers';

export function compileDialogueEntries(
  dialogueEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of dialogueEntries) {
    if (file.toLowerCase().endsWith('.ink')) {
      compileInkDialogueFile(file, text, ctx);
      continue;
    }
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = dialoguesFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col = createRuleCollector(file, ctx);
    parsed.data.dialogues.forEach((rawDlg, dlgIdx) => {
      const nodes: Record<string, DialogueNodeDef> = {};
      rawDlg.nodes.forEach((rawNode, nodeIdx) => {
        const nodePath = formatPath([dlgIdx, 'nodes', nodeIdx], 'dialogues');
        if (Object.hasOwn(nodes, rawNode.id)) {
          ctx.errors.push({
            file,
            path: formatPath(['id'], nodePath),
            message: `对话「${rawDlg.id}」节点 ID「${rawNode.id}」重复`,
            severity: 'error',
          });
          return;
        }
        const choices: DialogueChoiceDef[] = rawNode.choices.map((rawChoice, cIdx) => {
          const cPath = formatPath(['choices', cIdx], nodePath);
          const choice: DialogueChoiceDef = {
            id: rawChoice.id,
            text: rawChoice.text,
          };
          if (rawChoice.visibleIf !== undefined) {
            const cond = normCond(rawChoice.visibleIf, formatPath(['visibleIf'], cPath), col);
            if (cond !== undefined) choice.visibleIf = cond;
          }
          if (rawChoice.requires !== undefined) {
            const cond = normCond(rawChoice.requires, formatPath(['requires'], cPath), col);
            if (cond !== undefined) choice.requires = cond;
          }
          if (rawChoice.blockedText !== undefined) choice.blockedText = rawChoice.blockedText;
          if (rawChoice.effects !== undefined) {
            const effs = normEffects(rawChoice.effects, formatPath(['effects'], cPath), col);
            if (effs !== undefined) choice.effects = effs;
          }
          if (rawChoice.next !== undefined) choice.next = rawChoice.next;
          return choice;
        });

        const node: DialogueNodeDef = {
          id: rawNode.id,
          text: rawNode.text,
          choices,
        };
        if (rawNode.speaker !== undefined) node.speaker = rawNode.speaker;
        if (rawNode.effects !== undefined) {
          const effs = normEffects(rawNode.effects, formatPath(['effects'], nodePath), col);
          if (effs !== undefined) node.effects = effs;
        }
        Object.defineProperty(nodes, node.id, {
          value: node,
          enumerable: true,
          writable: true,
          configurable: true,
        });
      });

      const dlgDef: DialogueDef = {
        id: rawDlg.id,
        start: rawDlg.start,
        nodes,
      };
      const dlgPath = formatPath([dlgIdx], 'dialogues');
      ctx.parsedDialogues.push({ file, pathPrefix: dlgPath, data: dlgDef });
      registerUnique(
        ctx.dialogues,
        ctx.seenDialogues,
        dlgDef.id,
        dlgDef,
        file,
        formatPath(['id'], dlgPath),
        ctx.errors,
      );
    });
  }
}

export function compileEventEntries(
  eventEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of eventEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = eventsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col = createRuleCollector(file, ctx);
    parsed.data.events.forEach((rawEvt, evtIdx) => {
      const evtPath = formatPath([evtIdx], 'events');
      const evtDef: WorldEventDef = {
        id: rawEvt.id,
        trigger: rawEvt.trigger,
        effects:
          normEffects(rawEvt.effects, formatPath(['effects'], evtPath), col) ?? [],
      };
      if (rawEvt.once !== undefined) evtDef.once = rawEvt.once;
      if (rawEvt.cond !== undefined) {
        const cond = normCond(rawEvt.cond, formatPath(['cond'], evtPath), col);
        if (cond !== undefined) evtDef.cond = cond;
      }
      ctx.parsedEvents.push({ file, pathPrefix: evtPath, data: evtDef });
      registerUnique(
        ctx.events,
        ctx.seenEvents,
        evtDef.id,
        evtDef,
        file,
        formatPath(['id'], evtPath),
        ctx.errors,
      );
    });
  }
}

export function compileQuestEntries(
  questEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of questEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = questsFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    const col = createRuleCollector(file, ctx);
    parsed.data.quests.forEach((rawQuest, qIdx) => {
      const qPath = formatPath([qIdx], 'quests');
      const stages: QuestStageDef[] = rawQuest.stages.map((rawStage, sIdx) => {
        const sPath = formatPath(['stages', sIdx], qPath);
        const stage: QuestStageDef = {
          id: rawStage.id,
          title: rawStage.title,
          description: rawStage.description,
        };
        if (rawStage.objectives !== undefined) {
          const objectives: QuestObjectiveDef[] = [];
          rawStage.objectives.forEach((rawObj, objIdx) => {
            const cond = normCond(
              rawObj.doneIf,
              formatPath(['objectives', objIdx, 'doneIf'], sPath),
              col,
            );
            if (cond !== undefined) {
              objectives.push({ id: rawObj.id, text: rawObj.text, doneIf: cond });
            }
          });
          stage.objectives = objectives;
        }
        if (rawStage.next !== undefined) stage.next = rawStage.next;
        if (rawStage.onComplete !== undefined) {
          const effs = normEffects(
            rawStage.onComplete,
            formatPath(['onComplete'], sPath),
            col,
          );
          if (effs !== undefined) stage.onComplete = effs;
        }
        return stage;
      });

      const questDef: QuestDef = {
        id: rawQuest.id,
        title: rawQuest.title,
        description: rawQuest.description,
        stages,
      };
      if (rawQuest.onComplete !== undefined) {
        const effs = normEffects(
          rawQuest.onComplete,
          formatPath(['onComplete'], qPath),
          col,
        );
        if (effs !== undefined) questDef.onComplete = effs;
      }
      ctx.parsedQuests.push({ file, pathPrefix: qPath, data: questDef });
      registerUnique(
        ctx.quests,
        ctx.seenQuests,
        questDef.id,
        questDef,
        file,
        formatPath(['id'], qPath),
        ctx.errors,
      );
    });
  }
}

export function compileClueEntries(
  clueEntries: Array<[string, string]>,
  ctx: CompileContext,
): void {
  for (const [file, text] of clueEntries) {
    const yamlRes = parseYamlFile(file, text);
    if (yamlRes.errors.length > 0) {
      ctx.errors.push(...yamlRes.errors);
      continue;
    }
    const parsed = cluesFileSchema.safeParse(yamlRes.data);
    if (!parsed.success) {
      ctx.errors.push(...zodIssuesToErrors(file, parsed.error));
      continue;
    }
    parsed.data.clues.forEach((rawClue, cIdx) => {
      const clueDef: ClueDef = {
        id: rawClue.id,
        title: rawClue.title,
        content: rawClue.content,
      };
      if (rawClue.category !== undefined) {
        clueDef.category = rawClue.category;
      }
      registerUnique(
        ctx.clues,
        ctx.seenClues,
        clueDef.id,
        clueDef,
        file,
        formatPath([cIdx, 'id'], 'clues'),
        ctx.errors,
      );
    });
  }
}
