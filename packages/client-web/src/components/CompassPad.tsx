import type { CSSProperties } from 'react';
import {
  COMPASS_DIRS,
  type CompassDir,
  type RoomExitView,
  isCompassDir,
} from '@mud/engine-core';
import type {
  BlockedMoveInfo,
  RoomTransitionInfo,
} from '../game/useRoomTransition';

export interface CompassPadProps {
  roomName: string;
  exits: readonly RoomExitView[];
  highlighted?: boolean;
  roomTransition?: RoomTransitionInfo | null;
  blockedMove?: BlockedMoveInfo | null;
  onMove(dir: string): void;
  onLook(): void;
  onOpenMap?(): void;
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

const GRID_CENTERS: readonly { x: number; y: number }[] = [
  { x: 50, y: 35 },
  { x: 150, y: 35 },
  { x: 250, y: 35 },
  { x: 50, y: 105 },
  { x: 150, y: 105 },
  { x: 250, y: 105 },
  { x: 50, y: 175 },
  { x: 150, y: 175 },
  { x: 250, y: 175 },
];

/**
 * M6 三段式中段：固定锚定的八方小地图缩影，支持快速全图跳转。
 */
export function CompassPad({
  roomName,
  exits,
  highlighted = false,
  roomTransition = null,
  blockedMove = null,
  onMove,
  onLook,
  onOpenMap,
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

  const cameraStyle: CSSProperties | undefined = roomTransition
    ? ({
        '--cam-x': `${roomTransition.dx * 24}px`,
        '--cam-y': `${roomTransition.dy * 18}px`,
      } as CSSProperties)
    : undefined;

  return (
    <section className="scene-tier-map" aria-label="小地图缩影">
      <div className="scene-tier-map-head">
        <div className="scene-tier-map-title-group">
          <span className="scene-tier-kicker">八方微图</span>
          {roomTransition && (
            <span
              key={roomTransition.seq}
              className="compass-travel-toast"
              aria-live="polite"
            >
              {roomTransition.label}
            </span>
          )}
        </div>
        {onOpenMap && (
          <button
            type="button"
            className="scene-tier-map-btn"
            aria-label="打开全图"
            onClick={onOpenMap}
          >
            全图 ↗
          </button>
        )}
      </div>

      <div
        className={
          highlighted ? 'scene-map-stage onboarding-pulse' : 'scene-map-stage'
        }
      >
        <div
          key={roomTransition ? roomTransition.seq : 'init'}
          className={
            roomTransition
              ? 'scene-map-camera compass-camera-glide'
              : 'scene-map-camera'
          }
          style={cameraStyle}
        >
          <svg
            className="scene-map-svg"
            viewBox="0 0 300 210"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            {GRID_SLOTS.map((slot, idx) => {
              if (slot === 'CENTER') {
                return null;
              }
              const exit = compassMap.get(slot);
              if (!exit) {
                return null;
              }
              const pt = GRID_CENTERS[idx]!;
              const isOpenKnown = Boolean(exit.toName) && !exit.locked;
              return (
                <line
                  key={`line-${slot}`}
                  x1={150}
                  y1={105}
                  x2={pt.x}
                  y2={pt.y}
                  className={
                    isOpenKnown
                      ? 'scene-map-line scene-map-line-open'
                      : 'scene-map-line scene-map-line-dashed'
                  }
                />
              );
            })}
          </svg>

          <div className="compass-grid" role="group" aria-label="八方向移动罗盘">
            {GRID_SLOTS.map((slot) => {
              if (slot === 'CENTER') {
                return (
                  <button
                    key="CENTER"
                    type="button"
                    className={
                      roomTransition
                        ? 'compass-btn compass-center compass-center-arrive'
                        : 'compass-btn compass-center'
                    }
                    aria-label={`当前 ${roomName}`}
                    title="环顾当前场景"
                    onClick={onLook}
                  >
                    <span className="compass-dir-sub">当前</span>
                    <span className="compass-room-name">{roomName}</span>
                  </button>
                );
              }

              const exit = compassMap.get(slot);
              if (!exit) {
                return (
                  <div
                    key={slot}
                    className="scene-map-spacer"
                    aria-hidden="true"
                  />
                );
              }

              const isBlocked = Boolean(
                blockedMove && blockedMove.dir === exit.dir,
              );

              return (
                <button
                  key={slot}
                  type="button"
                  className={[
                    'compass-btn',
                    'compass-btn-active',
                    exit.locked ? 'compass-btn-locked' : '',
                    isBlocked
                      ? `compass-btn-blocked compass-btn-blocked-${blockedMove!.seq % 2}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  aria-label={`${slot} ${exit.toName ?? '未知'}`}
                  title={
                    exit.locked
                      ? `${slot}·${exit.toName ?? '未知地点'}（受阻）`
                      : `${slot} 前往 ${exit.toName ?? '未知地点'}`
                  }
                  onClick={() => onMove(exit.dir)}
                >
                <span className="compass-dir-sub">
                  <span>{exit.dir}</span>
                  {exit.locked && (
                    <span className="compass-lock" aria-hidden="true">
                      锁
                    </span>
                  )}
                  {exit.toName &&
                    (exit.hasShop || exit.hasPuzzle || exit.hasItems) && (
                      <span className="compass-hints" aria-hidden="true">
                        {exit.hasShop && (
                          <span className="compass-hint-dot compass-hint-shop">
                            商
                          </span>
                        )}
                        {exit.hasPuzzle && (
                          <span className="compass-hint-dot compass-hint-puzzle">
                            谜
                          </span>
                        )}
                        {exit.hasItems && (
                          <span className="compass-hint-dot compass-hint-item">
                            物
                          </span>
                        )}
                      </span>
                    )}
                </span>
                <span
                  className={
                    exit.toName
                      ? exit.visited === false
                        ? 'compass-room-name compass-room-unvisited'
                        : 'compass-room-name'
                      : 'compass-room-name compass-room-unknown'
                  }
                >
                  {exit.toName ?? '未知'}
                </span>
              </button>
              );
            })}
          </div>
        </div>
      </div>

      {specialExits.length > 0 && (
        <div className="compass-special-row">
          <span className="scene-row-label">暗道/出入口</span>
          <div className="scene-btn-group">
            {specialExits.map((exit) => {
              const isBlocked = Boolean(
                blockedMove && blockedMove.dir === exit.dir,
              );
              return (
                <button
                  key={`${exit.dir}-${exit.to}`}
                  type="button"
                  className={
                    isBlocked
                      ? `btn btn-sm scene-map-special-btn compass-btn-blocked compass-btn-blocked-${blockedMove!.seq % 2}`
                      : 'btn btn-sm scene-map-special-btn'
                  }
                  onClick={() => onMove(exit.dir)}
                >
                  {exit.dir}·{exit.toName ?? '未知'}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
