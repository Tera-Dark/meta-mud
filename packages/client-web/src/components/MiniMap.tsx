import type { AreaMapView, MapNodeView } from '@mud/engine-core';

export interface MiniMapProps {
  map: AreaMapView;
  variant: 'compact' | 'full';
  selectedRoomId?: string;
  onSelectRoom?(roomId: string): void;
  onOpenFullMap?(): void;
}

const COMPACT_CELL = { w: 96, h: 48 };
const FULL_CELL = { w: 120, h: 66 };

/**
 * 全图自适应区域缩略图：按区域全部可见节点边界缩放进容器，无需滚动即可总览全图拓扑。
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
  const padX = Math.round(cell.w * 0.56);
  const padY = Math.round(cell.h * 0.62);
  const width = Math.max(cell.w + 24, (cols - 1) * cell.w + padX * 2);
  const height = Math.max(cell.h + 24, (rows - 1) * cell.h + padY * 2);

  const toCoord = (x: number, y: number) => ({
    cx: padX + (x - minX) * cell.w,
    cy: padY + (y - minY) * cell.h,
  });

  // 合并双向边为单一连线（两端均已探明才显示实线）
  const edgeMap = new Map<
    string,
    { x1: number; y1: number; x2: number; y2: number; discovered: boolean }
  >();
  for (const edge of map.edges) {
    const key =
      edge.from < edge.to ? `${edge.from}--${edge.to}` : `${edge.to}--${edge.from}`;
    const p1 = toCoord(edge.fromX, edge.fromY);
    const p2 = toCoord(edge.toX, edge.toY);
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
      aria-label={variant === 'compact' ? '场景全图缩略图' : '区域全图'}
    >
      {variant === 'compact' && (
        <div className="minimap-header">
          <span className="minimap-summary">
            {map.areaName}全图 · 已探索 {map.visitedCount}/{map.totalCount} · {map.explorationPercent}%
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
          className="minimap-canvas"
          style={{ aspectRatio: `${width} / ${height}` }}
        >
          <svg
            className="minimap-lines"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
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

          {nodes.map((node) => {
            const { cx, cy } = toCoord(node.x, node.y);
            return (
              <MapNodeBadge
                key={node.id}
                node={node}
                leftPct={(cx / width) * 100}
                topPct={(cy / height) * 100}
                variant={variant}
                selected={selectedRoomId === node.id}
                onSelect={onSelectRoom}
              />
            );
          })}
        </div>
      </div>

      {variant === 'full' && (
        <div className="minimap-legend" aria-hidden="true">
          <span className="legend-item">
            <i className="legend-dot legend-dot-current" />
            当前
          </span>
          <span className="legend-item">
            <i className="legend-dot legend-dot-visited" />
            已探访
          </span>
          <span className="legend-item">
            <i className="legend-dot legend-dot-unknown" />
            未踏足
          </span>
        </div>
      )}
    </div>
  );
}

function MapNodeBadge({
  node,
  leftPct,
  topPct,
  variant,
  selected,
  onSelect,
}: {
  node: MapNodeView;
  leftPct: number;
  topPct: number;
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
    left: `${leftPct}%`,
    top: `${topPct}%`,
  };

  const isKnown = node.name !== '未知地点';

  if (variant === 'full' && isKnown && onSelect) {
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
      title={isKnown ? node.name : '未知地点'}
    >
      {isKnown ? node.name : '？'}
    </span>
  );
}
