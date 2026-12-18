import type {
  AreaMapView,
  Command,
  Id,
  OnboardingView,
  WorldBundle,
} from '@mud/engine-core';
import type { ServerGameSnapshot } from './world/snapshot';

export type ChatChannel = 'room' | 'world';

export interface ServerChatPayload {
  channel: ChatChannel;
  senderId: Id;
  senderName: string;
  text: string;
  tick: number;
  timestamp: number;
}

export interface CreateCharacterPayload {
  playerName: string;
  identity?: string;
  originId?: Id;
  talentIds?: Id[];
  rolledStats?: Record<Id, number>;
  appearanceId?: Id;
}

export type ServerToClientMessage =
  | {
      type: 'needCharacter';
      worldId: Id;
      worldName: string;
      onlineCount: number;
    }
  | {
      type: 'welcome';
      playerId: Id;
      playerName: string;
      worldId: Id;
      worldVersion: string;
      seedBase: number;
      onlineCount: number;
      snapshot: ServerGameSnapshot;
      onboarding: OnboardingView;
    }
  | {
      type: 'stateSync';
      snapshot: ServerGameSnapshot;
      onboarding: OnboardingView;
      onlineCount: number;
    }
  | {
      type: 'statePatch';
      patch: Partial<ServerGameSnapshot>;
      onboarding?: OnboardingView;
      onlineCount: number;
    }
  | {
      type: 'areaMap';
      areaId: Id;
      map: AreaMapView;
    }
  | {
      type: 'chat';
      message: ServerChatPayload;
    }
  | {
      type: 'commandError';
      error: string;
    }
  | {
      type: 'kicked';
      reason: string;
    }
  | {
      type: 'worldReloaded';
      worldId: Id;
      worldVersion: string;
      bundle: WorldBundle;
      notice: string;
    }
  | {
      type: 'pong';
      serverTime: number;
    };

export type ClientToServerMessage =
  | {
      type: 'createCharacter';
      payload: CreateCharacterPayload;
    }
  | {
      type: 'command';
      command: Command;
      manualOnboardingDone?: Id[];
    }
  | {
      type: 'chat';
      channel: ChatChannel;
      text: string;
    }
  | {
      type: 'requestAreaMap';
      areaId: Id;
    }
  | {
      type: 'ping';
    };

export interface ServerWorldSummary {
  id: Id;
  name: string;
  version: string;
  description: string;
  onlineCount: number;
}
