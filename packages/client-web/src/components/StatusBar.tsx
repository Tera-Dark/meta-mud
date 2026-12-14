import type {
  ActiveDialogueView,
  CombatView,
  PlayerView,
  RoomView,
} from '@mud/engine-core';
import type { ActiveChannelState } from '../game/useActionChannel';

export interface StatusBarProps {
  player: PlayerView;
  room: RoomView;
  currencyLabel?: string;
  channel?: ActiveChannelState | null;
  dialogue?: ActiveDialogueView | null;
  combat?: CombatView | null;
  onCancelChannel?(): void;
  onOpenMap(): void;
}

export function StatusBar({
  player,
  room,
  currencyLabel,
  channel = null,
  dialogue = null,
  combat = null,
  onCancelChannel,
  onOpenMap,
}: StatusBarProps) {
  const resources = player.stats.filter((stat) => stat.kind === 'resource');

  let activityText = `闲庭信步 · ${room.areaName}·${room.name}`;
  let activityTone: 'idle' | 'channel' | 'dialogue' | 'combat' | 'charge' = 'idle';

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
          <span className="status-player-name">{player.name}</span>
          <button
            type="button"
            className="status-location-btn"
            title="查看区域地图"
            onClick={onOpenMap}
          >
            {room.areaName}·{room.name}
          </button>
        </div>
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
    </header>
  );
}
