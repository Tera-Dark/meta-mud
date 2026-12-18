export { nextRandom, randomInt } from './rng';
export type { RngHolder } from './rng';
export {
  EXPR_FUNCTIONS,
  ExprEvalError,
  ExprSyntaxError,
  compileExpr,
  evalExpr,
} from './expr';
export type { BinaryOp, CompiledExpr, ExprNode, UnaryOp } from './expr';
export type {
  AppearanceDef,
  AreaDef,
  BackdropDef,
  BackdropKind,
  BirthOriginDef,
  BirthStatRollDef,
  BirthTalentDef,
  AfterlifeOptionDef,
  ClueDef,
  CombatConfigDef,
  Condition,
  ConditionalText,
  DialogueChoiceDef,
  DialogueDef,
  DialogueNodeDef,
  DungeonDef,
  Effect,
  EventTrigger,
  ExitDef,
  FlagValue,
  Id,
  IdleActivityDef,
  IdleDropEntry,
  IdleSkillXpReward,
  InventoryConfig,
  ItemCategory,
  ItemDef,
  ItemStack,
  ModifierDef,
  MoveAnimKind,
  NpcActionDef,
  NpcCombatDef,
  NpcDef,
  NpcGiftPrefDef,
  NpcScheduleDef,
  NpcShopDef,
  NpcShopItemDef,
  OnboardingDef,
  OnboardingHighlight,
  OnboardingStepDef,
  PortraitPresetId,
  PropActionDef,
  PropDef,
  PropPuzzleDef,
  QuestDef,
  QuestObjectiveDef,
  QuestStageDef,
  RarityDef,
  RealmTierDef,
  RoomDef,
  SkillDef,
  SkillModifierDef,
  SkillMoveDef,
  SkillSlotDef,
  SkillSystemConfig,
  SkillTierDef,
  SlotDef,
  StatDef,
  StatFormat,
  StatGroupId,
  StatusBlockedAction,
  StatusEffectDef,
  ThemeDef,
  UseItemReactionDef,
  WeaponType,
  WorldAfterlifeDef,
  WorldBirthDef,
  WorldBundle,
  WorldEventDef,
  WorldLifecycleDef,
  WorldManifest,
  WorldProgressionDef,
} from './content/types';
export { LOG_LIMIT } from './state/types';
export type {
  ActiveDialogueState,
  ActiveDungeonState,
  ActiveIdleState,
  AfterlifeState,
  CombatChargeState,
  CombatExchangeStep,
  CombatLogEntry,
  CombatState,
  DungeonRecord,
  GameState,
  LogEntry,
  LogStyle,
  PlayerClueRecord,
  PlayerOriginProfile,
  PlayerQuestRecord,
  PlayerSkillRecord,
  PlayerState,
  PlayerStatusRecord,
  PvpActionInput,
  PvpBattleState,
  PvpFighterSnapshot,
  PvpReplayFrame,
  WorldState,
} from './state/types';
export {
  createInitialWorldState,
  createNewGame,
  createPlayerState,
} from './state/newGame';
export type { NewGameOptions, NewPlayerOptions } from './state/newGame';
export { rollBirthStats } from './systems/lifecycle';
export type { BirthRollResult, RebirthInput } from './systems/lifecycle';
export {
  collectModifierSources,
  collectModifiers,
  getStat,
  getStatBreakdown,
  getStatMax,
} from './systems/stats';
export type { StatBreakdown, StatModifierSource } from './systems/stats';
export { getGameTime } from './systems/time';
export type { GameTime } from './systems/time';
export {
  addToStacks,
  canFitItems,
  countInventorySlots,
  countItem,
  getInventoryCapacity,
  removeFromStacks,
  resolveItemCategory,
} from './systems/inventory';
export type { InventoryCapacityInfo } from './systems/inventory';
export {
  resolveActiveCombatSkill,
  resolveEffectiveSkillMaxLevel,
  resolvePlayerWeapon,
  resolveSkillTier,
} from './systems/skills';
export {
  applyPlayerStatus,
  checkActionBlockedByStatus,
  clearPlayerStatus,
  computeStatusDamageMultiplier,
  computeStatusReflectRatio,
  expirePlayerStatuses,
  findStatusDef,
  processStatusTicks,
} from './systems/status';
export {
  DEFAULT_PUBLIC_RESPAWN_TICKS,
  respawnPublicRoomItems,
} from './systems/respawn';
export {
  COMPASS_DIRS,
  DIR_OFFSETS,
  computeAreaLayout,
  isCompassDir,
} from './systems/mapLayout';
export type { CompassDir } from './systems/mapLayout';
export { renderTemplate, resolveRoomDescription } from './systems/template';
export { getRoomVisibleNpcs } from './systems/npcs';
export { findPathToRoom } from './systems/pathfinding';
export type { PathfindResult } from './systems/pathfinding';
export { builtinCommands } from './commands';
export type { Command } from './commands/types';
export { parseTextCommand } from './commands/parseText';
export type { ParseTextResult } from './commands/parseText';
export type { RarityView, StatModifierView } from './view/helpers';
export { getAreaMapView } from './view/mapView';
export type {
  AreaMapView,
  AreaSummaryView,
  MapEdgeView,
  MapNodeExitView,
  MapNodeView,
} from './view/mapView';
export { getRoomView } from './view/roomView';
export type {
  RoomExitView,
  RoomItemView,
  RoomNpcView,
  RoomPlayerView,
  RoomPropActionView,
  RoomPropPuzzleView,
  RoomPropView,
  RoomShopItemView,
  RoomView,
} from './view/roomView';
export { getPlayerView } from './view/playerView';
export type {
  AppearanceItemView,
  PlayerAppearanceView,
  PlayerEquipmentView,
  PlayerInventoryView,
  PlayerRealmView,
  PlayerStatView,
  PlayerStatusView,
  PlayerView,
  RealmTierView,
} from './view/playerView';
export type {
  BreakthroughEvaluation,
  RealmCostCheck,
  RealmRequirementCheck,
} from './systems/progression';
export { getQuestView } from './view/questView';
export type {
  QuestItemView,
  QuestObjectiveView,
  QuestView,
} from './view/questView';
export { getClueView } from './view/clueView';
export type { ClueItemView, ClueView } from './view/clueView';
export { getDialogueView } from './view/dialogueView';
export type {
  ActiveDialogueView,
  DialogueChoiceView,
} from './view/dialogueView';
export { getOnboardingView } from './view/onboardingView';
export type {
  OnboardingStepView,
  OnboardingView,
} from './view/onboardingView';
export { getSkillView } from './view/skillView';
export type {
  EquippedSkillSlotView,
  LearnedSkillView,
  SkillComprehendView,
  SkillMoveView,
  SkillView,
} from './view/skillView';
export {
  checkAndCompleteActiveDungeon,
  enterDungeon,
  findDungeonDef,
  isRoomInDungeonArea,
  isSameVisibleInstance,
  leaveDungeon,
  resetActiveDungeon,
} from './systems/dungeon';
export {
  findIdleActivityDef,
  processAllPlayersIdleTick,
  settleIdleCycles,
  startIdleActivity,
  stopIdleActivity,
} from './systems/idle';
export { getDungeonView } from './view/dungeonView';
export type {
  ActiveDungeonView,
  DungeonItemView,
  DungeonView,
} from './view/dungeonView';
export { getIdleView } from './view/idleView';
export type {
  ActiveIdleView,
  IdleActivityView,
  IdleView,
} from './view/idleView';
export { getCombatView } from './view/combatView';
export type {
  CombatActiveMoveView,
  CombatConsumableView,
  CombatFighterView,
  CombatView,
} from './view/combatView';
export { getPvpView } from './view/pvpView';
export type {
  PvpActiveBattleView,
  PvpInviteView,
  PvpView,
} from './view/pvpView';
export {
  checkCommandStateGuard,
  evaluateAccessLock,
} from './engine/cmdGuard';
export {
  applyEvent,
  getPropStateValue,
  getRoomStacks,
} from './engine/events';
export type { GameEvent } from './engine/events';
export type {
  CommandContext,
  CommandHandler,
  ConditionHandler,
  EffectContext,
  EffectHandler,
  EvalContext,
} from './engine/context';
export type {
  DamageHookPayload,
  EngineHooks,
  EnginePlugin,
} from './engine/plugin';
export { Engine } from './engine/engine';
export type { DispatchResult, EngineOptions } from './engine/engine';
export { builtinConditions } from './rules/conditions';
export { builtinEffects } from './rules/effects';
export {
  createExprResolver,
  evalScopedExpr,
  flagToNumber,
  isGlobalFlag,
  readFlag,
} from './rules/exprScope';
export {
  PLAYER_SAVE_FORMAT,
  SAVE_FORMAT,
  SAVE_FORMAT_VERSION,
  SaveLoadError,
  WORLD_SAVE_FORMAT,
  loadPlayerSave,
  loadSave,
  loadWorldSave,
  serializePlayerSave,
  serializeSave,
  serializeWorldSave,
} from './save/save';
export type {
  LoadPlayerSaveResult,
  LoadSaveResult,
  LoadWorldSaveResult,
  PlayerSaveEnvelope,
  SaveEnvelope,
  SaveMeta,
  SplitSaveMeta,
  WorldSaveEnvelope,
} from './save/save';
