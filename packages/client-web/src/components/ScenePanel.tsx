import { useState } from 'react';
import type {
  AreaMapView,
  PlayerInventoryView,
  RoomNpcView,
  RoomView,
} from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { CompassPad } from './CompassPad';
import { ItemTitle } from './ItemTitle';
import { MiniMap } from './MiniMap';
import { PropCard } from './PropCard';

export interface ScenePanelProps {
  room: RoomView;
  map: AreaMapView;
  inventory?: readonly PlayerInventoryView[];
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onOpenFullMap(): void;
  onSearch?(): void;
  onTalk?(npcId: string): void;
  onInteract?(propId: string, actionId: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
  onPuzzleStep?(propId: string, step: string): void;
  onPuzzleAnswer?(propId: string, answer: string): void;
  terms?: Record<string, string>;
}

function NpcCard({
  npc,
  inventory,
  onExamine,
  onTalk,
  onUseOn,
}: {
  npc: RoomNpcView;
  inventory: readonly PlayerInventoryView[];
  onExamine(id: string): void;
  onTalk?(id: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
}) {
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const resolvedItemId =
    selectedItemId && inventory.some((i) => i.item === selectedItemId)
      ? selectedItemId
      : (inventory[0]?.item ?? '');

  return (
    <li className="entity-card">
      <div className="entity-card-head">
        <button
          type="button"
          className="btn btn-sm npc-action-btn"
          onClick={() => onExamine(npc.id)}
        >
          {npc.name}
        </button>
        <div className="entity-card-actions">
          {npc.hasDialogue && onTalk && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => onTalk(npc.id)}
            >
              交谈
            </button>
          )}
          <span className="entity-card-hint">点击名称端详</span>
        </div>
      </div>
      <p className="entity-card-desc">{npc.description}</p>
      {npc.acceptsItems && onUseOn && inventory.length > 0 && (
        <div className="prop-use-row">
          <select
            aria-label={`向${npc.name}出示物品`}
            className="prop-select"
            value={resolvedItemId}
            onChange={(e) => setSelectedItemId(e.target.value)}
          >
            {inventory.map((entry) => (
              <option key={entry.item} value={entry.item}>
                {entry.name} ×{entry.count}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              if (resolvedItemId) {
                onUseOn(resolvedItemId, npc.id, 'npc');
              }
            }}
          >
            出示物品
          </button>
        </div>
      )}
    </li>
  );
}

export function ScenePanel({
  room,
  map,
  inventory = [],
  onMove,
  onLook,
  onExamine,
  onTake,
  onOpenFullMap,
  onSearch,
  onTalk,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
  terms,
}: ScenePanelProps) {
  const characterLabel = terms?.character ?? '人物';

  return (
    <section className="scene-panel" aria-label="当前场景">
      <div className="scene-title-block">
        <div className="scene-title-row">
          <h2 className="scene-title">{room.name}</h2>
          <div className="scene-title-right">
            {onSearch && (
              <button
                type="button"
                className={room.searchable ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
                onClick={onSearch}
              >
                搜寻四周
              </button>
            )}
            <span className="scene-area-badge">{room.areaName}</span>
          </div>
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

      {(room.npcs.length > 0 || room.props.length > 0 || room.items.length > 0) && (
        <div className="scene-interactions">
          {room.npcs.length > 0 && (
            <div className="scene-entity-group">
              <span className="scene-row-label">{characterLabel}</span>
              <ul className="entity-card-list">
                {room.npcs.map((npc) => (
                  <NpcCard
                    key={npc.id}
                    npc={npc}
                    inventory={inventory}
                    onExamine={onExamine}
                    onTalk={onTalk}
                    onUseOn={onUseOn}
                  />
                ))}
              </ul>
            </div>
          )}

          {room.props.length > 0 && (
            <div className="scene-entity-group">
              <span className="scene-row-label">场景物件</span>
              <ul className="entity-card-list">
                {room.props.map((prop) => (
                  <PropCard
                    key={prop.id}
                    prop={prop}
                    inventory={inventory}
                    onInteract={(propId, actionId) => onInteract?.(propId, actionId)}
                    onUseOn={(itemId, propId) => onUseOn?.(itemId, propId, 'prop')}
                    onPuzzleStep={(propId, step) => onPuzzleStep?.(propId, step)}
                    onPuzzleAnswer={(propId, answer) => onPuzzleAnswer?.(propId, answer)}
                  />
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
