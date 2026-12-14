import type { CommandHandler } from '../engine/context';
import {
  debugGiveCommand,
  debugGotoCommand,
  debugSetFlagCommand,
} from './debug';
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
import { moveCommand } from './move';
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
  tick: tickCommand,
  'debug.goto': debugGotoCommand,
  'debug.give': debugGiveCommand,
  'debug.setFlag': debugSetFlagCommand,
};
