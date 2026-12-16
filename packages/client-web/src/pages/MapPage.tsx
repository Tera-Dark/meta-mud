import { useState } from 'react';
import { type AreaMapView, getAreaMapView } from '@mud/engine-core';
import { MiniMap } from '../components/MiniMap';
import type { GameSession } from '../game/GameSession';

export interface MapPageProps {
  session: GameSession;
  currentMap: AreaMapView;
  title?: string;
  onTravelTo?(roomId: string): string | null;
}

export function MapPage({
  session,
  currentMap,
  title = '地图',
  onTravelTo,
}: MapPageProps) {
  const [selectedAreaId, setSelectedAreaId] = useState<string | null>(null);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [travelError, setTravelError] = useState<string | null>(null);

  const activeAreaId =
    selectedAreaId &&
    currentMap.areas.some((area) => area.id === selectedAreaId)
      ? selectedAreaId
      : currentMap.areaId;

  const displayedMap =
    activeAreaId === currentMap.areaId
      ? currentMap
      : getAreaMapView(session.engine, session.playerId, activeAreaId);

  const knownNodes = displayedMap.nodes.filter((n) => n.name !== '未知地点');
  const selectedNode =
    (selectedRoomId
      ? knownNodes.find((n) => n.id === selectedRoomId)
      : undefined) ??
    knownNodes.find((n) => n.current) ??
    knownNodes[0];

  const roomNameLookup = new Map(
    knownNodes.map((n) => [n.id, n.name] as const),
  );

  function handleSelectArea(areaId: string) {
    setSelectedAreaId(areaId);
    setSelectedRoomId(null);
    setTravelError(null);
  }

  return (
    <section className="panel-scroll" aria-label={title}>
      <div className="map-page-head">
        <div className="map-area-title-row">
          <h2 className="panel-heading map-area-heading">
            {displayedMap.areaName}
          </h2>
          <span className="map-progress-text">
            已探索 {displayedMap.visitedCount}/{displayedMap.totalCount} ·{' '}
            {displayedMap.explorationPercent}%
          </span>
        </div>

        <div
          className="map-progress-bar"
          role="progressbar"
          aria-label="区域探索度"
          aria-valuenow={displayedMap.explorationPercent}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="map-progress-fill"
            style={{ width: `${displayedMap.explorationPercent}%` }}
          />
        </div>

        {displayedMap.areaDescription && (
          <p className="area-desc">{displayedMap.areaDescription}</p>
        )}
      </div>

      {displayedMap.areas.length > 1 && (
        <div className="area-switcher" role="group" aria-label="切换区域">
          {displayedMap.areas.map((area) => (
            <button
              key={area.id}
              type="button"
              className={
                area.id === activeAreaId ? 'btn btn-sm btn-primary' : 'btn btn-sm'
              }
              aria-pressed={area.id === activeAreaId}
              onClick={() => handleSelectArea(area.id)}
            >
              {area.name} ({area.explorationPercent}%)
            </button>
          ))}
        </div>
      )}

      <MiniMap
        map={displayedMap}
        variant="full"
        selectedRoomId={selectedNode?.id}
        onSelectRoom={(roomId) => {
          setSelectedRoomId(roomId);
          setTravelError(null);
        }}
      />

      {selectedNode ? (
        <section className="map-room-detail" aria-label="地点详情">
          <div className="map-detail-head">
            <h3 className="map-detail-title">{selectedNode.name}</h3>
            <div className="map-detail-actions">
              {selectedNode.current ? (
                <span className="map-current-tag">当前所在</span>
              ) : (
                <>
                  {!selectedNode.visited && (
                    <span className="clue-category-tag">尚未亲临</span>
                  )}
                  {onTravelTo && (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => {
                        const err = onTravelTo(selectedNode.id);
                        setTravelError(err);
                      }}
                    >
                      前往此处
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
          {travelError && (
            <p className="command-error" role="status">
              {travelError}
            </p>
          )}
          {selectedNode.description && (
            <p className="entity-card-desc">{selectedNode.description}</p>
          )}
          {selectedNode.exits.length > 0 && (
            <div className="map-detail-exits">
              <span className="scene-row-label">已知通路：</span>
              <div className="modifier-tag-row">
                {selectedNode.exits.map((exit) => {
                  const destName = roomNameLookup.get(exit.to);
                  const label = destName ? `${exit.dir}·${destName}` : exit.dir;
                  return (
                    <span key={`${exit.dir}-${exit.to}`} className="modifier-tag">
                      {exit.locked ? `${label}（受阻）` : label}
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      ) : (
        <p className="empty-notice">此区域尚未踏足任何地点。</p>
      )}
    </section>
  );
}
