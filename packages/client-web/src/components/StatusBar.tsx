import type {
  ActiveDialogueView,
  ActiveDungeonView,
  ActiveIdleView,
  CombatView,
  PlayerView,
  PvpInviteView,
  RoomView,
} from '@mud/engine-core';
import type { OnlineStatusInfo } from '../game/sessionTypes';
import type { ActiveChannelState } from '../game/useActionChannel';
import { PortraitAvatar } from './PortraitAvatar';

export interface StatusBarProps {
  player: PlayerView;
  room: RoomView;
  currencyLabel?: string;
  channel?: ActiveChannelState | null;
  dialogue?: ActiveDialogueView | null;
  combat?: CombatView | null;
  activeIdle?: ActiveIdleView | null;
  activeDungeon?: ActiveDungeonView | null;
  onlineStatus?: OnlineStatusInfo;
  pvpInvites?: PvpInviteView[];
  roomTransitionSeq?: number;
  onCancelChannel?(): void;
  onStopIdle?(): void;
  onOpenIdle?(): void;
  onOpenDungeon?(): void;
  onResetDungeon?(): void;
  onLeaveDungeon?(): void;
  onAcceptPvp?(battleId: string): void;
  onDeclinePvp?(battleId: string): void;
  onOpenMap(): void;
  onOpenAppearance?(): void;
  onOpenCharacter?(): void;
  showLayoutToggle?: boolean;
  isDesktop?: boolean;
  onToggleLayoutPref?(): void;
}

function formatCountdown(ticks: number): string {
  const safe = Math.max(0, Math.floor(ticks));
  const min = Math.floor(safe / 60);
  const sec = safe % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function StatusBar({
  player,
  room,
  currencyLabel,
  channel = null,
  dialogue = null,
  combat = null,
  activeIdle = null,
  activeDungeon = null,
  onlineStatus,
  pvpInvites = [],
  roomTransitionSeq = 0,
  onCancelChannel,
  onStopIdle,
  onOpenIdle,
  onOpenDungeon,
  onResetDungeon,
  onLeaveDungeon,
  onAcceptPvp,
  onDeclinePvp,
  onOpenMap,
  onOpenAppearance,
  onOpenCharacter,
  showLayoutToggle = false,
  isDesktop = false,
  onToggleLayoutPref,
}: StatusBarProps) {
  const resources = player.stats.filter((stat) => stat.kind === 'resource');
  const activeStatuses = player.statuses ?? [];

  let activityText = `闲庭信步 · ${room.areaName}·${room.name}`;
  let activityTone: 'idle' | 'channel' | 'dialogue' | 'combat' | 'charge' | 'afk' =
    'idle';

  if (channel) {
    activityText = `正在${channel.label}中…`;
    activityTone = 'channel';
  } else if (combat && combat.active && combat.outcome === 'ongoing') {
    if (combat.playerCharge) {
      activityText = `正蓄力「${combat.playerCharge.moveName}」中（抗打断 ${combat.playerCharge.damageTaken}/${combat.playerCharge.interruptThreshold}）`;
      activityTone = 'charge';
    } else if (combat.enemyCharge) {
      activityText = `与${combat.enemy.name}交手中 · 对方蓄力「${combat.enemyCharge.moveName}」（破招 ${combat.enemyCharge.damageTaken}/${combat.enemyCharge.interruptThreshold}）`;
      activityTone = 'charge';
    } else {
      activityText = `正与「${combat.enemy.name}」${
        combat.mode === 'spar' ? '切磋武艺' : '生死较量'
      }中`;
      activityTone = 'combat';
    }
  } else if (dialogue) {
    activityText = `正与「${dialogue.speaker}」交谈中`;
    activityTone = 'dialogue';
  } else if (activeIdle) {
    activityText = `挂机中：「${activeIdle.name}」· 已结 ${activeIdle.totalCycles} 轮（下轮 ${activeIdle.ticksToNextCycle}s）`;
    activityTone = 'afk';
  }

  return (
    <header className="status-bar" aria-label="角色状态栏">
      <div
        className={`activity-banner activity-banner-${activityTone}`}
        role="region"
        aria-label="当前活动状态"
      >
        <div className="activity-banner-main">
          <span className="activity-dot" aria-hidden="true" />
          <span className="activity-text">{activityText}</span>
        </div>

        {channel ? (
          <div className="activity-channel-box">
            <div
              className="activity-channel-track"
              role="progressbar"
              aria-label={`读条进度：${channel.label}`}
              aria-valuenow={channel.progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="activity-channel-fill"
                style={{ width: `${channel.progress}%` }}
              />
            </div>
            <span className="activity-channel-time">
              {((channel.totalMs - channel.elapsedMs) / 1000).toFixed(1)}s
            </span>
            {onCancelChannel && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={onCancelChannel}
              >
                取消
              </button>
            )}
          </div>
        ) : activeIdle && activityTone === 'afk' ? (
          <div className="activity-channel-box">
            <div
              className="activity-channel-track"
              role="progressbar"
              aria-label={`挂机进度：${activeIdle.name}`}
              aria-valuenow={activeIdle.progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="activity-channel-fill activity-idle-fill"
                style={{ width: `${activeIdle.progressPercent}%` }}
              />
            </div>
            {onOpenIdle && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={onOpenIdle}
              >
                详情
              </button>
            )}
            {onStopIdle && (
              <button
                type="button"
                className="btn btn-xs btn-primary"
                onClick={onStopIdle}
              >
                收功
              </button>
            )}
          </div>
        ) : (
          <div className="status-meta-chips">
            <span>
              第{player.time.day}日 {player.time.hourName}时
            </span>
            {player.money !== undefined && (
              <span>
                {currencyLabel ?? '银两'} {Math.floor(player.money)}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="status-row status-row-top">
        <div className="status-identity">
          {player.appearance?.current && (
            <button
              type="button"
              className="status-avatar-btn"
              title="查看或切换容貌形象"
              aria-label="切换容貌形象"
              onClick={onOpenAppearance}
              disabled={!onOpenAppearance}
            >
              <PortraitAvatar
                preset={player.appearance.current.preset}
                image={player.appearance.current.image}
                name={player.appearance.current.name}
                size="sm"
                accentColor={player.appearance.current.accentColor}
              />
            </button>
          )}
          <span className="status-player-name">{player.name}</span>
          {player.realm && (
            <span className="status-realm-badge">
              {player.realm.current.name}
            </span>
          )}
          <button
            key={roomTransitionSeq}
            type="button"
            className={
              roomTransitionSeq > 0
                ? 'status-location-btn status-location-arrive'
                : 'status-location-btn'
            }
            title="查看区域地图"
            onClick={onOpenMap}
          >
            {room.areaName}·{room.name}
          </button>
        </div>
        {showLayoutToggle && onToggleLayoutPref && (
          <button
            type="button"
            className="btn btn-xs"
            onClick={onToggleLayoutPref}
          >
            {isDesktop ? '切为手机竖屏' : '切为电脑横屏'}
          </button>
        )}
      </div>

      {resources.length > 0 && (
        <div className="status-resources">
          {resources.map((stat, idx) => {
            const current = Math.floor(Math.max(0, stat.value));
            const max = Math.floor(Math.max(0, stat.max ?? 0));
            const ratio =
              max > 0 ? Math.min(100, Math.max(0, (current / max) * 100)) : 0;

            return (
              <div
                key={stat.id}
                className={`resource-item resource-item-${idx % 3}`}
              >
                <span className="resource-label">{stat.name}</span>
                <div
                  className="resource-bar"
                  role="progressbar"
                  aria-label={stat.name}
                  aria-valuenow={current}
                  aria-valuemin={0}
                  aria-valuemax={max}
                >
                  <div
                    className="resource-bar-fill"
                    style={{ width: `${ratio}%` }}
                  />
                </div>
                <span className="resource-value">
                  {current}/{max}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {activeDungeon && (
        <div className="status-effects-strip" aria-label="秘境标识">
          <div className="dungeon-status-pill">
            <button
              type="button"
              className="dungeon-status-link"
              onClick={onOpenDungeon}
            >
              ⚔ 秘境：{activeDungeon.name}（
              {activeDungeon.clearedInRun ? '已破关' : '探索中'}）
            </button>
            {onResetDungeon && (
              <button
                type="button"
                className="btn btn-xs"
                onClick={onResetDungeon}
              >
                重置
              </button>
            )}
            {onLeaveDungeon && (
              <button
                type="button"
                className="btn btn-xs btn-primary"
                onClick={onLeaveDungeon}
              >
                撤离
              </button>
            )}
          </div>
        </div>
      )}

      {activeStatuses.length > 0 && (
        <div className="status-effects-strip" aria-label="异常与增益状态">
          {activeStatuses.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`status-effect-chip status-effect-${st.severity}`}
              style={
                st.badgeColor
                  ? { borderColor: st.badgeColor, color: st.badgeColor }
                  : undefined
              }
              title={st.cureHint ?? st.description}
              onClick={onOpenCharacter}
            >
              <span>⚠ {st.name}</span>
              <strong className="status-effect-timer">
                {formatCountdown(st.remainingTicks)}
              </strong>
              {st.cureHint && (
                <span className="status-effect-cure">· 找郎中诊治</span>
              )}
            </button>
          ))}
        </div>
      )}
      {pvpInvites.length > 0 && (
        <div className="pvp-invite-strip" role="region" aria-label="切磋邀战通知">
          {pvpInvites.map((inv) => (
            <div key={inv.battleId} className="pvp-invite-item">
              <span>
                ⚔ 「{inv.fromName}」向你发起
                {inv.mode === 'real' ? '生死对决' : '比武切磋'}邀请
              </span>
              <div className="pvp-invite-actions">
                {onAcceptPvp && (
                  <button
                    type="button"
                    className="btn btn-xs btn-primary"
                    onClick={() => onAcceptPvp(inv.battleId)}
                  >
                    应战
                  </button>
                )}
                {onDeclinePvp && (
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() => onDeclinePvp(inv.battleId)}
                  >
                    婉拒
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {onlineStatus &&
        (onlineStatus.connectionState === 'reconnecting' ||
          onlineStatus.connectionState === 'kicked' ||
          onlineStatus.connectionState === 'disconnected') && (
          <div className="online-alert-strip" role="alert">
            <span>
              {onlineStatus.connectionState === 'kicked'
                ? onlineStatus.kickedReason ?? '账号已在别处登录，当前会话已断开。'
                : '联机连接已中断，正在尝试重新连接服务器…'}
            </span>
          </div>
        )}
    </header>
  );
}
