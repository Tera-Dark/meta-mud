import type { Id, RoomDef, WorldBundle } from '../content/types';

export const COMPASS_DIRS = [
  '西北',
  '北',
  '东北',
  '西',
  '东',
  '西南',
  '南',
  '东南',
] as const;

export type CompassDir = (typeof COMPASS_DIRS)[number];

export const DIR_OFFSETS: Record<CompassDir, readonly [number, number]> = {
  西北: [-1, -1],
  北: [0, -1],
  东北: [1, -1],
  西: [-1, 0],
  东: [1, 0],
  西南: [-1, 1],
  南: [0, 1],
  东南: [1, 1],
};

export function isCompassDir(dir: string): dir is CompassDir {
  return Object.hasOwn(DIR_OFFSETS, dir);
}

function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

function findNearestFreeCell(
  targetX: number,
  targetY: number,
  occupied: Set<string>,
): { x: number; y: number } {
  if (!occupied.has(coordKey(targetX, targetY))) {
    return { x: targetX, y: targetY };
  }
  for (let radius = 1; radius <= 64; radius += 1) {
    for (let dy = -radius; dy <= radius; dy += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        if (Math.abs(dx) !== radius && Math.abs(dy) !== radius) {
          continue;
        }
        const x = targetX + dx;
        const y = targetY + dy;
        if (!occupied.has(coordKey(x, y))) {
          return { x, y };
        }
      }
    }
  }
  throw new Error('区域地图网格空间不足，无法自动布局房间');
}

/**
 * 为指定区域内的全部房间计算二维整数网格坐标（不重叠）。
 * 优先保留房间的显式 pos，其余房间沿罗盘出口自动推导并避让冲突。
 */
export function computeAreaLayout(
  bundle: WorldBundle,
  areaId: Id,
  anchorRoomId?: Id,
): Record<Id, { x: number; y: number }> {
  const areaRooms: RoomDef[] = Object.values(bundle.rooms).filter(
    (r) => r.area === areaId,
  );
  const layout: Record<Id, { x: number; y: number }> = Object.create(null);
  if (areaRooms.length === 0) {
    return layout;
  }

  const areaRoomMap = new Map<Id, RoomDef>(areaRooms.map((r) => [r.id, r]));
  const occupied = new Set<string>();
  const queue: Id[] = [];

  for (const room of areaRooms) {
    if (room.pos) {
      layout[room.id] = { x: room.pos.x, y: room.pos.y };
      occupied.add(coordKey(room.pos.x, room.pos.y));
      queue.push(room.id);
    }
  }

  const placeRoom = (roomId: Id, wantX: number, wantY: number): void => {
    const cell = findNearestFreeCell(wantX, wantY, occupied);
    layout[roomId] = cell;
    occupied.add(coordKey(cell.x, cell.y));
    queue.push(roomId);
  };

  const runBfs = (): void => {
    while (queue.length > 0) {
      const currentId = queue.shift()!;
      const current = areaRoomMap.get(currentId);
      const currentPos = layout[currentId];
      if (!current || !currentPos) {
        continue;
      }

      for (const exit of current.exits) {
        const target = areaRoomMap.get(exit.to);
        if (!target || Object.hasOwn(layout, target.id)) {
          continue;
        }
        if (isCompassDir(exit.dir)) {
          const [dx, dy] = DIR_OFFSETS[exit.dir];
          placeRoom(target.id, currentPos.x + dx, currentPos.y + dy);
        } else {
          // 非罗盘出口（如上/下）顺延至邻近空位，保持同区可见且不重叠
          placeRoom(target.id, currentPos.x, currentPos.y + 1);
        }
      }
    }
  };

  runBfs();

  if (anchorRoomId && areaRoomMap.has(anchorRoomId) && !Object.hasOwn(layout, anchorRoomId)) {
    placeRoom(anchorRoomId, 0, 0);
    runBfs();
  }

  for (const room of areaRooms) {
    if (!Object.hasOwn(layout, room.id)) {
      placeRoom(room.id, 0, 0);
      runBfs();
    }
  }

  return layout;
}
