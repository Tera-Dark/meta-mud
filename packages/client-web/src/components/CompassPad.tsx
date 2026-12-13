import {
  COMPASS_DIRS,
  type CompassDir,
  type RoomExitView,
  isCompassDir,
} from '@mud/engine-core';

export interface CompassPadProps {
  roomName: string;
  exits: readonly RoomExitView[];
  onMove(dir: string): void;
  onLook(): void;
}

type GridSlot = CompassDir | 'CENTER';

const GRID_SLOTS: readonly GridSlot[] = [
  COMPASS_DIRS[0], // 西北
  COMPASS_DIRS[1], // 北
  COMPASS_DIRS[2], // 东北
  COMPASS_DIRS[3], // 西
  'CENTER',
  COMPASS_DIRS[4], // 东
  COMPASS_DIRS[5], // 西南
  COMPASS_DIRS[6], // 南
  COMPASS_DIRS[7], // 东南
];

/**
 * 经典 MUD 八方向移动罗盘（3×3 宫格）与非罗盘特殊通道。
 */
export function CompassPad({
  roomName,
  exits,
  onMove,
  onLook,
}: CompassPadProps) {
  const compassMap = new Map<CompassDir, RoomExitView>();
  const specialExits: RoomExitView[] = [];

  for (const exit of exits) {
    if (isCompassDir(exit.dir)) {
      compassMap.set(exit.dir, exit);
    } else {
      specialExits.push(exit);
    }
  }

  return (
    <div className="compass-block">
      <div className="compass-grid" role="group" aria-label="八方向移动罗盘">
        {GRID_SLOTS.map((slot) => {
          if (slot === 'CENTER') {
            return (
              <button
                key="CENTER"
                type="button"
                className="compass-btn compass-center"
                title="环顾当前场景"
                onClick={onLook}
              >
                <span className="compass-center-name">{roomName}</span>
              </button>
            );
          }

          const exit = compassMap.get(slot);
          if (!exit) {
            return (
              <button
                key={slot}
                type="button"
                className="compass-btn compass-btn-empty"
                disabled
                aria-label={`${slot}（无路）`}
              >
                <span className="compass-dir">{slot}</span>
              </button>
            );
          }

          return (
            <button
              key={slot}
              type="button"
              className={
                exit.locked
                  ? 'compass-btn compass-btn-active compass-btn-locked'
                  : 'compass-btn compass-btn-active'
              }
              title={
                exit.locked
                  ? `${slot}${exit.toName ? `·${exit.toName}` : ''}（受阻）`
                  : undefined
              }
              onClick={() => onMove(exit.dir)}
            >
              <span className="compass-dir">
                {exit.toName ? `${exit.dir}·${exit.toName}` : exit.dir}
              </span>
              {exit.locked && (
                <span className="compass-lock" aria-hidden="true">
                  锁
                </span>
              )}
            </button>
          );
        })}
      </div>

      {specialExits.length > 0 && (
        <div className="compass-special-row">
          <span className="scene-row-label">特殊通道：</span>
          <div className="scene-btn-group">
            {specialExits.map((exit) => (
              <button
                key={`${exit.dir}-${exit.to}`}
                type="button"
                className="btn btn-inline"
                onClick={() => onMove(exit.dir)}
              >
                {exit.toName ? `${exit.dir}·${exit.toName}` : exit.dir}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
