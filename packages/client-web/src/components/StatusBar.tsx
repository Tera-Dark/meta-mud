import type { PlayerView, RoomView } from '@mud/engine-core';

export interface StatusBarProps {
  player: PlayerView;
  room: RoomView;
  currencyLabel?: string;
  menuOpen: boolean;
  onToggleMenu(): void;
}

export function StatusBar({
  player,
  room,
  currencyLabel,
  menuOpen,
  onToggleMenu,
}: StatusBarProps) {
  const resources = player.stats.filter((stat) => stat.kind === 'resource');

  return (
    <header className="status-bar" aria-label="角色状态栏">
      <div className="status-row status-row-top">
        <div className="status-identity">
          <span className="status-player-name">{player.name}</span>
          <div className="status-resources">
            {resources.map((stat) => {
              const current = Math.floor(Math.max(0, stat.value));
              const max = Math.floor(Math.max(0, stat.max ?? 0));
              const ratio = max > 0 ? Math.min(100, Math.max(0, (current / max) * 100)) : 0;

              return (
                <div key={stat.id} className="resource-item">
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
        </div>
        <button
          type="button"
          className="btn btn-sm status-menu-btn"
          aria-expanded={menuOpen}
          onClick={onToggleMenu}
        >
          系统
        </button>
      </div>

      <div className="status-row status-row-meta">
        <span>
          {room.areaName}·{room.name}
        </span>
        <span>
          第{player.time.day}日 {player.time.hourName}时
        </span>
        {player.money !== undefined && (
          <span>
            {currencyLabel ?? '银两'} {Math.floor(player.money)}
          </span>
        )}
      </div>
    </header>
  );
}
