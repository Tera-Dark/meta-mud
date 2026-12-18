import type { FlagValue, Id } from '../content/types';

export type Command =
  | { type: 'look'; playerId: Id }
  | { type: 'move'; playerId: Id; dir: string }
  | { type: 'examine'; playerId: Id; target: Id }
  | { type: 'take'; playerId: Id; item: Id; count?: number }
  | { type: 'drop'; playerId: Id; item: Id; count?: number }
  | { type: 'equip'; playerId: Id; item: Id }
  | { type: 'unequip'; playerId: Id; slot: Id }
  | { type: 'use'; playerId: Id; item: Id }
  | { type: 'search'; playerId: Id }
  | { type: 'interact'; playerId: Id; prop: Id; action: Id }
  | {
      type: 'useOn';
      playerId: Id;
      item: Id;
      target: Id;
      targetKind?: 'prop' | 'npc';
    }
  | { type: 'puzzleStep'; playerId: Id; prop: Id; step: string }
  | { type: 'puzzleAnswer'; playerId: Id; prop: Id; answer: string }
  | { type: 'talk'; playerId: Id; npc: Id }
  | { type: 'choose'; playerId: Id; choice: Id }
  | { type: 'closeDialogue'; playerId: Id }
  | { type: 'npcAction'; playerId: Id; npc: Id; action: Id }
  | { type: 'buy'; playerId: Id; npc: Id; item: Id; count?: number }
  | { type: 'sell'; playerId: Id; npc: Id; item: Id; count?: number }
  | { type: 'gift'; playerId: Id; npc: Id; item: Id }
  | { type: 'equipSkill'; playerId: Id; skill: Id }
  | { type: 'unequipSkill'; playerId: Id; slot: Id }
  | { type: 'practiceSkill'; playerId: Id; skill: Id }
  | { type: 'comprehendSkill'; playerId: Id; skill: Id }
  | { type: 'startCombat'; playerId: Id; npc: Id; mode?: 'spar' | 'real' }
  | {
      type: 'combatTurn';
      playerId: Id;
      action: 'attack' | 'skill' | 'defend' | 'item' | 'flee';
      moveId?: Id;
      itemId?: Id;
    }
  | { type: 'closeCombat'; playerId: Id }
  | {
      type: 'resolveAfterlife';
      playerId: Id;
      optionId: Id;
      rebirth?: {
        playerName?: string;
        identity?: string;
        originId?: Id;
        talentIds?: Id[];
        rolledStats?: Record<Id, number>;
        appearanceId?: Id;
      };
    }
  | { type: 'breakthrough'; playerId: Id }
  | { type: 'selectAppearance'; playerId: Id; appearanceId: Id }
  | { type: 'enterDungeon'; playerId: Id; dungeonId: Id }
  | { type: 'leaveDungeon'; playerId: Id }
  | { type: 'resetDungeon'; playerId: Id }
  | { type: 'startIdle'; playerId: Id; activityId: Id }
  | { type: 'stopIdle'; playerId: Id }
  | { type: 'say'; playerId: Id; text: string }
  | { type: 'worldChat'; playerId: Id; text: string }
  | { type: 'whisper'; playerId: Id; targetPlayerId: Id; text: string }
  | { type: 'inspectPlayer'; playerId: Id; targetPlayerId: Id }
  | { type: 'challengePlayer'; playerId: Id; targetPlayerId: Id; mode?: 'spar' | 'real' }
  | { type: 'acceptChallenge'; playerId: Id; battleId: Id }
  | { type: 'declineChallenge'; playerId: Id; battleId: Id }
  | {
      type: 'pvpAction';
      playerId: Id;
      action: 'attack' | 'skill' | 'defend' | 'flee';
      moveId?: Id;
    }
  | { type: 'closePvp'; playerId: Id }
  | { type: 'tick'; ticks: number }
  | { type: 'debug.goto'; playerId: Id; room: Id }
  | { type: 'debug.give'; playerId: Id; item: Id; count?: number }
  | { type: 'debug.setFlag'; playerId: Id; flag: Id; value?: FlagValue }
  | { type: 'debug.enterAfterlife'; playerId: Id; cause?: string }
  | { type: string; playerId?: Id; [k: string]: unknown };
