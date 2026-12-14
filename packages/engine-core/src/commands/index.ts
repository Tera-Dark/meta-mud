import type { CommandHandler } from '../engine/context';
import {
  debugEnterAfterlifeCommand,
  debugGiveCommand,
  debugGotoCommand,
  debugSetFlagCommand,
} from './debug';
import { resolveAfterlifeCommand } from './lifecycle';
import {
  chooseCommand,
  closeDialogueCommand,
  talkCommand,
} from './dialogue';
import {
  interactCommand,
  puzzleAnswerCommand,
  puzzleStepCommand,
  searchCommand,
  useOnCommand,
} from './explore';
import {
  dropCommand,
  equipCommand,
  takeCommand,
  unequipCommand,
  useCommand,
} from './items';
import { examineCommand, lookCommand } from './look';
import {
  closeCombatCommand,
  combatTurnCommand,
  startCombatCommand,
} from './combat';
import { moveCommand } from './move';
import {
  buyCommand,
  giftCommand,
  npcActionCommand,
  sellCommand,
} from './npc';
import {
  equipSkillCommand,
  practiceSkillCommand,
  unequipSkillCommand,
} from './skills';
import { tickCommand } from './tick';

export const builtinCommands: Record<string, CommandHandler> = {
  look: lookCommand,
  examine: examineCommand,
  move: moveCommand,
  take: takeCommand,
  drop: dropCommand,
  equip: equipCommand,
  unequip: unequipCommand,
  use: useCommand,
  search: searchCommand,
  interact: interactCommand,
  useOn: useOnCommand,
  puzzleStep: puzzleStepCommand,
  puzzleAnswer: puzzleAnswerCommand,
  talk: talkCommand,
  choose: chooseCommand,
  closeDialogue: closeDialogueCommand,
  npcAction: npcActionCommand,
  buy: buyCommand,
  sell: sellCommand,
  gift: giftCommand,
  equipSkill: equipSkillCommand,
  unequipSkill: unequipSkillCommand,
  practiceSkill: practiceSkillCommand,
  startCombat: startCombatCommand,
  combatTurn: combatTurnCommand,
  closeCombat: closeCombatCommand,
  resolveAfterlife: resolveAfterlifeCommand,
  tick: tickCommand,
  'debug.goto': debugGotoCommand,
  'debug.give': debugGiveCommand,
  'debug.setFlag': debugSetFlagCommand,
  'debug.enterAfterlife': debugEnterAfterlifeCommand,
};
