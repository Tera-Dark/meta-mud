import type {
  AreaMapView,
  CombatView,
  Command,
  DispatchResult,
  DungeonView,
  IdleView,
  PlayerView,
  PvpView,
  RoomNpcView,
} from '@mud/engine-core';
import type { GameSessionLike } from '../game/sessionTypes';
import { MapPage } from '../pages/MapPage';
import type { QuickBarConfig } from '../persistence/quickBarStore';
import type { ScriptPreset } from '../persistence/scriptStore';
import { AfterlifeModal } from './AfterlifeModal';
import { AppearanceModal } from './AppearanceModal';
import { CombatArena } from './CombatArena';
import { CommandDocsModal } from './CommandDocsModal';
import { DungeonModal } from './DungeonModal';
import { IdleModal } from './IdleModal';
import { ModalSheet } from './ModalSheet';
import { QuickBarEditor } from './QuickBarEditor';
import { ScriptDrawer, type ScriptRunResult } from './ScriptDrawer';
import { ShopModal } from './ShopModal';

export interface GameModalsProps {
  activeSession: GameSessionLike;
  player: PlayerView;
  map: AreaMapView;
  combat: CombatView | null;
  pvp?: PvpView | null;
  dungeon: DungeonView;
  idle: IdleView;
  quickConfig: QuickBarConfig;
  allScripts: ScriptPreset[];
  pinnedScriptIds: Set<string>;
  activeShopNpc?: RoomNpcView;
  currencyLabel?: string;
  debugEnabled: boolean;
  mapOpen: boolean;
  scriptOpen: boolean;
  docsOpen: boolean;
  quickEditorOpen: boolean;
  appearanceOpen: boolean;
  dungeonOpen: boolean;
  idleOpen: boolean;
  onCloseMap(): void;
  onCloseScript(): void;
  onCloseDocs(): void;
  onCloseQuickEditor(): void;
  onCloseShop(): void;
  onCloseAppearance(): void;
  onCloseDungeon(): void;
  onCloseIdle(): void;
  onOpenDocs(): void;
  onTravelTo(roomId: string): string | null;
  onTogglePinScript(preset: ScriptPreset): void;
  onScriptsChanged(): void;
  onExecuteCommand(input: string): string | null;
  onRunScript(preset: ScriptPreset): ScriptRunResult;
  onPinCommand(label: string, command: string): void;
  onUpdateQuickConfig(cfg: QuickBarConfig): void;
  onResetQuickConfig(): void;
  onBuy(npcId: string, itemId: string): string | null;
  onSell(npcId: string, itemId: string): string | null;
  onSwitchToScene(): void;
  dispatchRaw(cmd: Command): DispatchResult;
  dispatchWithFeedback(cmd: Command): DispatchResult;
}

/**
 * 统一承载主界面全部单层模态弹窗（全图/脚本/手册/功架编排/商铺/容貌/秘境/挂机/比斗/轮回）。
 */
export function GameModals({
  activeSession,
  player,
  map,
  combat,
  pvp = null,
  dungeon,
  idle,
  quickConfig,
  allScripts,
  pinnedScriptIds,
  activeShopNpc,
  currencyLabel,
  debugEnabled,
  mapOpen,
  scriptOpen,
  docsOpen,
  quickEditorOpen,
  appearanceOpen,
  dungeonOpen,
  idleOpen,
  onCloseMap,
  onCloseScript,
  onCloseDocs,
  onCloseQuickEditor,
  onCloseShop,
  onCloseAppearance,
  onCloseDungeon,
  onCloseIdle,
  onOpenDocs,
  onTravelTo,
  onTogglePinScript,
  onScriptsChanged,
  onExecuteCommand,
  onRunScript,
  onPinCommand,
  onUpdateQuickConfig,
  onResetQuickConfig,
  onBuy,
  onSell,
  onSwitchToScene,
  dispatchRaw,
  dispatchWithFeedback,
}: GameModalsProps) {
  const { manifest } = activeSession.bundle;
  const worldId = manifest.id;
  const terms = manifest.terms;
  const pvpBattle = pvp?.activeBattle ?? null;

  return (
    <>
      {mapOpen && (
        <ModalSheet
          ariaLabel="区域全图浮层"
          title={terms?.map ?? '区域全图'}
          className="map-modal"
          bodyClassName="modal-body-flush"
          onClose={onCloseMap}
        >
          <MapPage
            session={activeSession}
            currentMap={map}
            title={terms?.map ?? '地图'}
            onTravelTo={onTravelTo}
          />
        </ModalSheet>
      )}

      {scriptOpen && (
        <ScriptDrawer
          worldId={worldId}
          debugEnabled={debugEnabled}
          pinnedScriptIds={pinnedScriptIds}
          onTogglePin={onTogglePinScript}
          onScriptsChanged={onScriptsChanged}
          onOpenDocs={onOpenDocs}
          onClose={onCloseScript}
          onExecuteCommand={onExecuteCommand}
          onRunScript={onRunScript}
        />
      )}

      {docsOpen && (
        <CommandDocsModal
          debugEnabled={debugEnabled}
          onRunCommand={onExecuteCommand}
          onPinCommand={onPinCommand}
          onClose={onCloseDocs}
        />
      )}

      {quickEditorOpen && (
        <QuickBarEditor
          bundle={activeSession.bundle}
          config={quickConfig}
          scripts={allScripts}
          inventory={player.inventory}
          onChange={onUpdateQuickConfig}
          onOpenDocs={onOpenDocs}
          onReset={onResetQuickConfig}
          onClose={onCloseQuickEditor}
        />
      )}

      {activeShopNpc && (
        <ShopModal
          npc={activeShopNpc}
          inventory={player.inventory}
          money={player.money ?? 0}
          currencyLabel={currencyLabel}
          onBuy={onBuy}
          onSell={onSell}
          onClose={onCloseShop}
        />
      )}

      {appearanceOpen && player.appearance && (
        <AppearanceModal
          appearance={player.appearance}
          onSelect={(appearanceId) => {
            dispatchRaw({
              type: 'selectAppearance',
              playerId: activeSession.playerId,
              appearanceId,
            });
          }}
          onClose={onCloseAppearance}
        />
      )}

      {dungeonOpen && (
        <DungeonModal
          dungeon={dungeon}
          onEnter={(dungeonId) => {
            const res = dispatchWithFeedback({
              type: 'enterDungeon',
              playerId: activeSession.playerId,
              dungeonId,
            });
            if (res.ok) {
              onCloseDungeon();
              onSwitchToScene();
            }
          }}
          onLeave={() => {
            const res = dispatchWithFeedback({
              type: 'leaveDungeon',
              playerId: activeSession.playerId,
            });
            if (res.ok) {
              onCloseDungeon();
              onSwitchToScene();
            }
          }}
          onReset={() => {
            const res = dispatchWithFeedback({
              type: 'resetDungeon',
              playerId: activeSession.playerId,
            });
            if (res.ok) {
              onCloseDungeon();
              onSwitchToScene();
            }
          }}
          onClose={onCloseDungeon}
        />
      )}

      {idleOpen && (
        <IdleModal
          idle={idle}
          onStart={(activityId) =>
            dispatchWithFeedback({
              type: 'startIdle',
              playerId: activeSession.playerId,
              activityId,
            })
          }
          onStop={() =>
            dispatchWithFeedback({
              type: 'stopIdle',
              playerId: activeSession.playerId,
            })
          }
          onClose={onCloseIdle}
        />
      )}

      {combat && combat.active && (
        <CombatArena
          combat={combat}
          hasAfterlife={Boolean(manifest.lifecycle?.afterlife)}
          onAttack={() =>
            dispatchRaw({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'attack',
            })
          }
          onUseMove={(moveId) =>
            dispatchRaw({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'skill',
              moveId,
            })
          }
          onDefend={() =>
            dispatchRaw({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'defend',
            })
          }
          onUseItem={(itemId) =>
            dispatchRaw({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'item',
              itemId,
            })
          }
          onFlee={() =>
            dispatchRaw({
              type: 'combatTurn',
              playerId: activeSession.playerId,
              action: 'flee',
            })
          }
          onClose={() =>
            dispatchRaw({
              type: 'closeCombat',
              playerId: activeSession.playerId,
            })
          }
        />
      )}

      {pvpBattle && !(combat && combat.active) && (
        <CombatArena
          key={pvpBattle.battleId}
          combat={pvpBattle.combat}
          hasAfterlife={Boolean(manifest.lifecycle?.afterlife)}
          autoFightDefault={false}
          pvpMeta={{
            waitingForOpponent: pvpBattle.waitingForOpponent,
            replay: pvpBattle.replay,
            ...(pvpBattle.outcomeText ? { outcomeText: pvpBattle.outcomeText } : {}),
          }}
          onAttack={() =>
            dispatchWithFeedback({
              type: 'pvpAction',
              playerId: activeSession.playerId,
              action: 'attack',
            })
          }
          onUseMove={(moveId) =>
            dispatchWithFeedback({
              type: 'pvpAction',
              playerId: activeSession.playerId,
              action: 'skill',
              moveId,
            })
          }
          onDefend={() =>
            dispatchWithFeedback({
              type: 'pvpAction',
              playerId: activeSession.playerId,
              action: 'defend',
            })
          }
          onUseItem={() => {}}
          onFlee={() =>
            dispatchWithFeedback({
              type: 'pvpAction',
              playerId: activeSession.playerId,
              action: 'flee',
            })
          }
          onClose={() =>
            dispatchWithFeedback({
              type: 'closePvp',
              playerId: activeSession.playerId,
            })
          }
        />
      )}

      {player.afterlife?.active && !(combat && combat.active) && !pvpBattle && (
        <AfterlifeModal
          bundle={activeSession.bundle}
          playerName={player.name}
          afterlife={player.afterlife}
          profile={player.profile}
          seedBase={activeSession.getSeedBase()}
          onResolve={(optionId, rebirth) => {
            dispatchRaw({
              type: 'resolveAfterlife',
              playerId: activeSession.playerId,
              optionId,
              ...(rebirth
                ? {
                    rebirth: {
                      playerName: rebirth.playerName,
                      ...(rebirth.identity ? { identity: rebirth.identity } : {}),
                      ...(rebirth.originId ? { originId: rebirth.originId } : {}),
                      ...(rebirth.appearanceId
                        ? { appearanceId: rebirth.appearanceId }
                        : {}),
                      talentIds: rebirth.talentIds,
                      rolledStats: rebirth.rolledStats,
                    },
                  }
                : {}),
            });
            onSwitchToScene();
          }}
        />
      )}
    </>
  );
}
