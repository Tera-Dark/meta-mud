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
  breakthroughCommand,
  selectAppearanceCommand,
} from './progression';
import {
  buyCommand,
  giftCommand,
  npcActionCommand,
  sellCommand,
} from './npc';
import {
  comprehendSkillCommand,
  equipSkillCommand,
  practiceSkillCommand,
  unequipSkillCommand,
} from './skills';
import {
  enterDungeonCommand,
  leaveDungeonCommand,
  resetDungeonCommand,
} from './dungeon';
import { startIdleCommand, stopIdleCommand } from './idle';
import {
  acceptChallengeCommand,
  challengePlayerCommand,
  closePvpCommand,
  declineChallengeCommand,
  pvpActionCommand,
} from './pvp';
import {
  inspectPlayerCommand,
  sayCommand,
  whisperCommand,
  worldChatCommand,
} from './social';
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
  comprehendSkill: comprehendSkillCommand,
  startCombat: startCombatCommand,
  combatTurn: combatTurnCommand,
  closeCombat: closeCombatCommand,
  resolveAfterlife: resolveAfterlifeCommand,
  breakthrough: breakthroughCommand,
  selectAppearance: selectAppearanceCommand,
  enterDungeon: enterDungeonCommand,
  leaveDungeon: leaveDungeonCommand,
  resetDungeon: resetDungeonCommand,
  startIdle: startIdleCommand,
  stopIdle: stopIdleCommand,
  say: sayCommand,
  worldChat: worldChatCommand,
  whisper: whisperCommand,
  inspectPlayer: inspectPlayerCommand,
  challengePlayer: challengePlayerCommand,
  acceptChallenge: acceptChallengeCommand,
  declineChallenge: declineChallengeCommand,
  pvpAction: pvpActionCommand,
  closePvp: closePvpCommand,
  tick: tickCommand,
  'debug.goto': debugGotoCommand,
  'debug.give': debugGiveCommand,
  'debug.setFlag': debugSetFlagCommand,
  'debug.enterAfterlife': debugEnterAfterlifeCommand,
};
