import type { CommandHandler } from '../engine/context';
import {
  debugGiveCommand,
  debugGotoCommand,
  debugSetFlagCommand,
} from './debug';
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
  tick: tickCommand,
  'debug.goto': debugGotoCommand,
  'debug.give': debugGiveCommand,
  'debug.setFlag': debugSetFlagCommand,
};
