import type { AreaMapView, RoomView } from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { CompassPad } from './CompassPad';
import { ItemTitle } from './ItemTitle';
import { MiniMap } from './MiniMap';

export interface ScenePanelProps {
  room: RoomView;
  map: AreaMapView;
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onOpenFullMap(): void;
  terms?: Record<string, string>;
}

export function ScenePanel({
  room,
  map,
  onMove,
  onLook,
  onExamine,
  onTake,
  onOpenFullMap,
  terms,
}: ScenePanelProps) {
  const characterLabel = terms?.character ?? '人物';

  return (
    <section className="scene-panel" aria-label="当前场景">
      <div className="scene-title-block">
        <div className="scene-title-row">
          <h2 className="scene-title">{room.name}</h2>
          <span className="scene-area-badge">{room.areaName}</span>
        </div>
        <div className="scene-divider" aria-hidden="true" />
      </div>

      <p className="scene-desc">{room.description}</p>

      <div className="scene-spatial-grid">
        <CompassPad
          roomName={room.name}
          exits={room.exits}
          onMove={onMove}
          onLook={onLook}
        />
        <MiniMap
          map={map}
          variant="compact"
          onOpenFullMap={onOpenFullMap}
        />
      </div>

      {(room.npcs.length > 0 || room.items.length > 0) && (
        <div className="scene-interactions">
          {room.npcs.length > 0 && (
            <div className="scene-entity-group">
              <span className="scene-row-label">{characterLabel}</span>
              <ul className="entity-card-list">
                {room.npcs.map((npc) => (
                  <li key={npc.id} className="entity-card">
                    <div className="entity-card-head">
                      <button
                        type="button"
                        className="btn btn-sm npc-action-btn"
                        onClick={() => onExamine(npc.id)}
                      >
                        {npc.name}
                      </button>
                      <span className="entity-card-hint">点击端详</span>
                    </div>
                    <p className="entity-card-desc">{npc.description}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {room.items.length > 0 && (
            <div className="scene-entity-group">
              <span className="scene-row-label">地面物品</span>
              <ul className="entity-card-list">
                {room.items.map((item) => {
                  const modTags = formatModifierTags(item.modifiers);
                  return (
                    <li key={item.item} className="entity-card">
                      <div className="entity-card-head">
                        <div className="entity-card-title">
                          <ItemTitle
                            name={item.name}
                            rarity={item.rarity}
                            rarityName={item.rarityName}
                            rarityColor={item.rarityColor}
                          />
                          {item.count > 1 && (
                            <span className="entity-card-count">×{item.count}</span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => onTake(item.item)}
                        >
                          拾取 {item.name}
                        </button>
                      </div>
                      <p className="entity-card-desc">{item.description}</p>
                      {modTags.length > 0 && (
                        <div className="modifier-tag-row">
                          {modTags.map((tag) => (
                            <span key={tag} className="modifier-tag">
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
