import type { Id, RoomDef, WorldBundle } from '../content/types';
import { requirePlayer, requireRoom } from '../engine/events';
import type { GameState } from '../state/types';
import { computeAreaLayout } from '../systems/mapLayout';
import { createReadonlyChecker } from './helpers';

export interface MapNodeExitView {
  dir: string;
  to: Id;
  locked?: boolean;
}

export interface MapNodeView {
  id: Id;
  name: string;
  x: number;
  y: number;
  visited: boolean;
  current: boolean;
  description?: string;
  exits: MapNodeExitView[];
}

export interface MapEdgeView {
  from: Id;
  to: Id;
  dir: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  discovered: boolean;
}

export interface AreaSummaryView {
  id: Id;
  name: string;
  description?: string;
  visitedCount: number;
  totalCount: number;
  explorationPercent: number;
}

export interface AreaMapView {
  areaId: Id;
  areaName: string;
  areaDescription?: string;
  currentRoomId: Id;
  nodes: MapNodeView[];
  edges: MapEdgeView[];
  visitedCount: number;
  totalCount: number;
  explorationPercent: number;
  areas: AreaSummaryView[];
}

function calcExplorationPercent(visitedCount: number, totalCount: number): number {
  if (totalCount === 0) {
    return 0;
  }
  return Math.round((visitedCount / totalCount) * 100);
}

/**
 * 构建指定玩家视野内（含战争迷雾规则）的区域缩略地图只读视图（无副作用）。
 */
export function getAreaMapView(
  src: { bundle: WorldBundle; state: GameState },
  playerId: Id,
  areaId?: Id,
): AreaMapView {
  const player = requirePlayer(src.state, playerId);
  const currentRoom = requireRoom(src.bundle, player.room);
  const targetAreaId = areaId ?? currentRoom.area;

  const targetArea = Object.hasOwn(src.bundle.areas, targetAreaId)
    ? src.bundle.areas[targetAreaId]
    : undefined;
  if (!targetArea) {
    throw new Error(`未知区域：${targetAreaId}`);
  }

  const check = createReadonlyChecker(src, playerId);
  const allRooms = Object.values(src.bundle.rooms);

  // 统计所有区域探索进度
  const areaRoomsById = new Map<Id, RoomDef[]>();
  for (const room of allRooms) {
    const list = areaRoomsById.get(room.area);
    if (list) {
      list.push(room);
    } else {
      areaRoomsById.set(room.area, [room]);
    }
  }

  const areas: AreaSummaryView[] = Object.values(src.bundle.areas)
    .filter((area) => !area.isDungeon || area.id === targetAreaId)
    .map((area) => {
      const roomsInArea = areaRoomsById.get(area.id) ?? [];
      const visitedCount = roomsInArea.filter((r) =>
        Object.hasOwn(player.visitedRooms, r.id),
      ).length;
      const totalCount = roomsInArea.length;
      const summary: AreaSummaryView = {
        id: area.id,
        name: area.name,
        visitedCount,
        totalCount,
        explorationPercent: calcExplorationPercent(visitedCount, totalCount),
      };
      if (area.description !== undefined) {
        summary.description = area.description;
      }
      return summary;
    },
  );

  const targetRooms = areaRoomsById.get(targetAreaId) ?? [];
  const targetRoomMap = new Map(targetRooms.map((r) => [r.id, r]));
  const anchorId =
    currentRoom.area === targetAreaId ? currentRoom.id : undefined;
  const layout = computeAreaLayout(src.bundle, targetAreaId, anchorId);

  const includedIds = new Set<Id>();
  const bfsQueue: Id[] = [];
  for (const room of targetRooms) {
    if (Object.hasOwn(player.visitedRooms, room.id) || room.id === currentRoom.id) {
      includedIds.add(room.id);
      bfsQueue.push(room.id);
    }
  }

  // 从已访问/当前房间出发沿当前可见出口全图扩散：展示完整区域拓扑，同时隐藏尚未解锁的密室
  while (bfsQueue.length > 0) {
    const roomId = bfsQueue.shift()!;
    const room = targetRoomMap.get(roomId);
    if (!room) {
      continue;
    }
    for (const exit of room.exits) {
      if (!targetRoomMap.has(exit.to) || includedIds.has(exit.to)) {
        continue;
      }
      if (exit.visibleIf && !check(exit.visibleIf)) {
        continue;
      }
      includedIds.add(exit.to);
      bfsQueue.push(exit.to);
    }
  }

  const revealAll = src.bundle.manifest.mapReveal !== 'fog';
  const edges: MapEdgeView[] = [];
  const visibleExitsByRoom = new Map<Id, MapNodeExitView[]>();

  for (const room of targetRooms) {
    if (!includedIds.has(room.id)) {
      continue;
    }
    const isVisited = Object.hasOwn(player.visitedRooms, room.id);
    const showDetails = revealAll || isVisited;
    const roomExits: MapNodeExitView[] = [];

    for (const exit of room.exits) {
      if (exit.visibleIf && !check(exit.visibleIf)) {
        continue;
      }

      if (showDetails) {
        const exitView: MapNodeExitView = {
          dir: exit.dir,
          to: exit.to,
        };
        if (exit.requires && !check(exit.requires)) {
          exitView.locked = true;
        }
        roomExits.push(exitView);
      }

      if (targetRoomMap.has(exit.to) && includedIds.has(exit.to)) {
        const fromPos = layout[room.id];
        const toPos = layout[exit.to];
        if (fromPos && toPos) {
          edges.push({
            from: room.id,
            to: exit.to,
            dir: exit.dir,
            fromX: fromPos.x,
            fromY: fromPos.y,
            toX: toPos.x,
            toY: toPos.y,
            discovered:
              revealAll ||
              (isVisited && Object.hasOwn(player.visitedRooms, exit.to)),
          });
        }
      }
    }

    if (showDetails) {
      visibleExitsByRoom.set(room.id, roomExits);
    }
  }

  const nodes: MapNodeView[] = [];
  for (const room of targetRooms) {
    if (!includedIds.has(room.id)) {
      continue;
    }
    const pos = layout[room.id] ?? { x: 0, y: 0 };
    const visited = Object.hasOwn(player.visitedRooms, room.id);
    if (revealAll || visited) {
      nodes.push({
        id: room.id,
        name: room.name,
        x: pos.x,
        y: pos.y,
        visited,
        current: room.id === currentRoom.id,
        description: room.description,
        exits: visibleExitsByRoom.get(room.id) ?? [],
      });
    } else {
      nodes.push({
        id: room.id,
        name: '未知地点',
        x: pos.x,
        y: pos.y,
        visited: false,
        current: false,
        exits: [],
      });
    }
  }

  const targetSummary = areas.find((a) => a.id === targetAreaId);
  const visitedCount = targetSummary?.visitedCount ?? 0;
  const totalCount = targetSummary?.totalCount ?? 0;

  const mapView: AreaMapView = {
    areaId: targetArea.id,
    areaName: targetArea.name,
    currentRoomId: currentRoom.id,
    nodes,
    edges,
    visitedCount,
    totalCount,
    explorationPercent: calcExplorationPercent(visitedCount, totalCount),
    areas,
  };
  if (targetArea.description !== undefined) {
    mapView.areaDescription = targetArea.description;
  }
  return mapView;
}
