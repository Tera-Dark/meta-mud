import type { AreaMapView, MapNodeView } from '@mud/engine-core';

export interface MiniMapProps {
  map: AreaMapView;
  variant: 'compact' | 'full';
  selectedRoomId?: string;
  onSelectRoom?(roomId: string): void;
  onOpenFullMap?(): void;
}

const COMPACT_CELL = { w: 72, h: 42 };
const FULL_CELL = { w: 112, h: 64 };

/**
 * 区域缩略地图：底层 SVG 绘制通路连线，上层定位房间印章节点（遵循战争迷雾）。
 */
export function MiniMap({
  map,
  variant,
  selectedRoomId,
  onSelectRoom,
  onOpenFullMap,
}: MiniMapProps) {
  const cell = variant === 'compact' ? COMPACT_CELL : FULL_CELL;
  const nodes = map.nodes;

  let minX = 0;
  let maxX = 0;
  let minY = 0;
  let maxY = 0;
  if (nodes.length > 0) {
    minX = Math.min(...nodes.map((n) => n.x));
    maxX = Math.max(...nodes.map((n) => n.x));
    minY = Math.min(...nodes.map((n) => n.y));
    maxY = Math.max(...nodes.map((n) => n.y));
  }

  const cols = maxX - minX + 1;
  const rows = maxY - minY + 1;
  const padX = Math.round(cell.w / 2) + 8;
  const padY = Math.round(cell.h / 2) + 8;
  const width = Math.max(cell.w + 16, (cols - 1) * cell.w + padX * 2);
  const height = Math.max(cell.h + 16, (rows - 1) * cell.h + padY * 2);

  const toPixel = (x: number, y: number) => ({
    cx: padX + (x - minX) * cell.w,
    cy: padY + (y - minY) * cell.h,
  });

  // 合并双向边为单一连线（若任意方向已探明即标为 discovered）
  const edgeMap = new Map<
    string,
    { x1: number; y1: number; x2: number; y2: number; discovered: boolean }
  >();
  for (const edge of map.edges) {
    const key =
      edge.from < edge.to ? `${edge.from}--${edge.to}` : `${edge.to}--${edge.from}`;
    const p1 = toPixel(edge.fromX, edge.fromY);
    const p2 = toPixel(edge.toX, edge.toY);
    const prev = edgeMap.get(key);
    edgeMap.set(key, {
      x1: p1.cx,
      y1: p1.cy,
      x2: p2.cx,
      y2: p2.cy,
      discovered: Boolean(prev?.discovered || edge.discovered),
    });
  }

  return (
    <div
      className={
        variant === 'compact' ? 'minimap-wrap minimap-compact' : 'minimap-wrap minimap-full'
      }
    >
      {variant === 'compact' && (
        <div className="minimap-header">
          <span className="minimap-summary">
            {map.areaName} · 已探索 {map.visitedCount}/{map.totalCount} · {map.explorationPercent}%
          </span>
          {onOpenFullMap && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={onOpenFullMap}
            >
              展开全图
            </button>
          )}
        </div>
      )}

      <div className="minimap-viewport">
        <div
          className="minimap-stage"
          style={{ width: `${width}px`, height: `${height}px` }}
        >
          <svg
            className="minimap-lines"
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
          >
            {[...edgeMap.values()].map((line, index) => (
              <line
                key={index}
                x1={line.x1}
                y1={line.y1}
                x2={line.x2}
                y2={line.y2}
                className={
                  line.discovered
                    ? 'minimap-edge minimap-edge-discovered'
                    : 'minimap-edge minimap-edge-fog'
                }
              />
            ))}
          </svg>

          {nodes.map((node) => (
            <MapNodeBadge
              key={node.id}
              node={node}
              pos={toPixel(node.x, node.y)}
              variant={variant}
              selected={selectedRoomId === node.id}
              onSelect={onSelectRoom}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function MapNodeBadge({
  node,
  pos,
  variant,
  selected,
  onSelect,
}: {
  node: MapNodeView;
  pos: { cx: number; cy: number };
  variant: 'compact' | 'full';
  selected: boolean;
  onSelect?(roomId: string): void;
}) {
  const classes = ['minimap-node'];
  if (node.current) {
    classes.push('minimap-node-current');
  } else if (node.visited) {
    classes.push('minimap-node-visited');
  } else {
    classes.push('minimap-node-unknown');
  }
  if (selected && variant === 'full') {
    classes.push('minimap-node-selected');
  }

  const style = {
    left: `${pos.cx}px`,
    top: `${pos.cy}px`,
  };

  if (variant === 'full' && node.visited && onSelect) {
    return (
      <button
        type="button"
        className={classes.join(' ')}
        style={style}
        aria-pressed={selected}
        onClick={() => onSelect(node.id)}
      >
        {node.name}
      </button>
    );
  }

  return (
    <span
      className={classes.join(' ')}
      style={style}
      title={node.visited ? node.name : '未知地点'}
    >
      {node.visited ? node.name : '？'}
    </span>
  );
}
