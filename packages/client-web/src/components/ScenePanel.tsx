import type { CSSProperties } from 'react';
import type { OnboardingHighlight, RoomView } from '@mud/engine-core';
import type { RoomTransitionInfo } from '../game/useRoomTransition';
import { ItemTitle } from './ItemTitle';
import { SceneBackdrop } from './SceneBackdrop';

export type SelectedEntityKey = {
  kind: 'npc' | 'prop' | 'item' | 'player';
  id: string;
} | null;

export interface ScenePanelProps {
  room: RoomView;
  highlightTarget?: OnboardingHighlight;
  selectedEntity?: SelectedEntityKey;
  roomTransition?: RoomTransitionInfo | null;
  onSelectEntity(target: { kind: 'npc' | 'prop' | 'item' | 'player'; id: string }): void;
  onTake(itemId: string): void;
  terms?: Record<string, string>;
}

/**
 * M6 三段式上段：纯场景详情卡（场景标题、环境描述与实体弹窗入口芯片），严禁内部嵌大抽屉或罗盘。
 */
export function ScenePanel({
  room,
  highlightTarget,
  selectedEntity = null,
  roomTransition = null,
  onSelectEntity,
  onTake,
  terms,
}: ScenePanelProps) {
  const characterLabel = terms?.character ?? '人物';

  const onlinePlayers = room.players ?? [];
  const hasContent =
    room.npcs.length > 0 ||
    onlinePlayers.length > 0 ||
    room.props.length > 0 ||
    room.items.length > 0;

  const isEntering = Boolean(roomTransition && roomTransition.roomId === room.id);
  const motionStyle: CSSProperties | undefined = isEntering
    ? ({
        '--move-x': `${roomTransition!.dx * 22}px`,
        '--move-y': `${roomTransition!.dy * 16}px`,
        '--move-scale': roomTransition!.kind === 'compass' ? '1' : '0.975',
      } as CSSProperties)
    : undefined;

  return (
    <section className="scene-tier-detail" aria-label="当前场景">
      <SceneBackdrop backdrop={room.backdrop} />
      <div
        key={isEntering ? `${room.id}-${roomTransition!.seq}` : room.id}
        className={
          isEntering
            ? 'scene-detail-motion scene-detail-enter'
            : 'scene-detail-motion'
        }
        data-move-dir={
          isEntering ? (roomTransition!.dir ?? 'teleport') : undefined
        }
        style={motionStyle}
      >
        <div className="scene-title-block">
          <div className="scene-title-row">
            <h2 className="scene-title">{room.name}</h2>
            <span className="scene-area-badge">{room.areaName}</span>
          </div>
          <div className="scene-divider" aria-hidden="true" />
        </div>

        <p className="scene-desc">{room.description}</p>

      {hasContent && (
        <div
          className={
            highlightTarget === 'entities'
              ? 'scene-entities-bar onboarding-pulse'
              : 'scene-entities-bar'
          }
          aria-label="当前场景内容"
        >
          {room.npcs.length > 0 && (
            <div className="entity-chip-row">
              <span className="scene-row-label">{characterLabel}</span>
              <div className="entity-chip-list">
                {room.npcs.map((npc) => {
                  const isActive =
                    selectedEntity?.kind === 'npc' &&
                    selectedEntity.id === npc.id;
                  return (
                    <button
                      key={npc.id}
                      type="button"
                      aria-expanded={isActive}
                      className={
                        isActive ? 'entity-chip entity-chip-active' : 'entity-chip'
                      }
                      onClick={() => onSelectEntity({ kind: 'npc', id: npc.id })}
                    >
                      <span>{npc.name}</span>
                      {npc.hasShop && (
                        <span className="chip-tag chip-tag-done">商</span>
                      )}
                      {npc.hasDialogue && (
                        <span className="chip-tag">可谈</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {onlinePlayers.length > 0 && (
            <div className="entity-chip-row">
              <span className="scene-row-label">在线侠客</span>
              <div className="entity-chip-list">
                {onlinePlayers.map((op) => {
                  const isActive =
                    selectedEntity?.kind === 'player' &&
                    selectedEntity.id === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      aria-expanded={isActive}
                      className={
                        isActive
                          ? 'entity-chip entity-chip-active entity-chip-player'
                          : 'entity-chip entity-chip-player'
                      }
                      onClick={() =>
                        onSelectEntity({ kind: 'player', id: op.id })
                      }
                    >
                      <span className="player-online-dot" aria-hidden="true" />
                      <span>{op.name}</span>
                      {op.realmName && (
                        <span className="chip-tag">{op.realmName}</span>
                      )}
                      {op.activityLabel && (
                        <span className="chip-tag chip-tag-done">
                          {op.activityLabel}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {room.props.length > 0 && (
            <div className="entity-chip-row">
              <span className="scene-row-label">机关/物件</span>
              <div className="entity-chip-list">
                {room.props.map((prop) => {
                  const isActive =
                    selectedEntity?.kind === 'prop' &&
                    selectedEntity.id === prop.id;
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      aria-expanded={isActive}
                      className={
                        isActive ? 'entity-chip entity-chip-active' : 'entity-chip'
                      }
                      onClick={() => onSelectEntity({ kind: 'prop', id: prop.id })}
                    >
                      <span>{prop.name}</span>
                      {prop.puzzle && (
                        <span
                          className={
                            prop.puzzle.solved
                              ? 'chip-tag chip-tag-done'
                              : 'chip-tag chip-tag-pending'
                          }
                        >
                          {prop.puzzle.solved ? '已解' : '待解'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {room.items.length > 0 && (
            <div className="entity-chip-row">
              <span className="scene-row-label">地面物品</span>
              <div className="entity-chip-list">
                {room.items.map((item) => {
                  const isActive =
                    selectedEntity?.kind === 'item' &&
                    selectedEntity.id === item.item;
                  return (
                    <div
                      key={item.item}
                      className={
                        isActive
                          ? 'entity-chip-group entity-chip-group-active'
                          : 'entity-chip-group'
                      }
                    >
                      <button
                        type="button"
                        aria-expanded={isActive}
                        className="entity-chip-main"
                        onClick={() =>
                          onSelectEntity({ kind: 'item', id: item.item })
                        }
                      >
                        <ItemTitle
                          name={item.name}
                          rarity={item.rarity}
                          rarityName={item.rarityName}
                          rarityColor={item.rarityColor}
                        />
                        {item.count > 1 && (
                          <span className="entity-card-count">×{item.count}</span>
                        )}
                      </button>
                      <button
                        type="button"
                        className="chip-quick-take"
                        aria-label={`拾取 ${item.name}`}
                        onClick={() => onTake(item.item)}
                      >
                        拾取
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
      </div>
    </section>
  );
}
