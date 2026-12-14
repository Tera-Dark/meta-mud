import { useState } from 'react';
import type {
  OnboardingHighlight,
  PlayerInventoryView,
  RoomItemView,
  RoomNpcView,
  RoomPropView,
  RoomView,
} from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { CompassPad } from './CompassPad';
import { ItemTitle } from './ItemTitle';

export interface ScenePanelProps {
  room: RoomView;
  inventory?: readonly PlayerInventoryView[];
  highlightTarget?: OnboardingHighlight;
  onMove(dir: string): void;
  onLook(): void;
  onExamine(targetId: string): void;
  onTake(itemId: string): void;
  onTalk?(npcId: string): void;
  onNpcAction?(npcId: string, actionId: string): void;
  onOpenShop?(npcId: string): void;
  onGift?(npcId: string, itemId: string): void;
  onStartCombat?(npcId: string, mode: 'spar' | 'real'): void;
  onInteract?(propId: string, actionId: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
  onPuzzleStep?(propId: string, step: string): void;
  onPuzzleAnswer?(propId: string, answer: string): void;
  terms?: Record<string, string>;
}

type SelectedTarget = {
  roomId: string;
  kind: 'npc' | 'prop' | 'item';
  id: string;
} | null;

function PropDetailCard({
  prop,
  inventory,
  onClose,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
}: {
  prop: RoomPropView;
  inventory: readonly PlayerInventoryView[];
  onClose(): void;
  onInteract?(propId: string, actionId: string): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
  onPuzzleStep?(propId: string, step: string): void;
  onPuzzleAnswer?(propId: string, answer: string): void;
}) {
  const [codeAnswer, setCodeAnswer] = useState('');

  function handleCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = codeAnswer.trim();
    if (!trimmed) {
      return;
    }
    onPuzzleAnswer?.(prop.id, trimmed);
    setCodeAnswer('');
  }

  return (
    <div className="entity-drawer-card" role="region" aria-label={`${prop.name}操作面板`}>
      <div className="entity-drawer-head">
        <div className="entity-card-title">
          <strong className="prop-card-name">{prop.name}</strong>
          {prop.puzzle?.solved && (
            <span className="quest-badge quest-badge-done">已解开</span>
          )}
        </div>
        <button type="button" className="btn btn-xs" onClick={onClose}>
          收起
        </button>
      </div>

      <p className="entity-card-desc">{prop.description}</p>

      {prop.actions.length > 0 && (
        <div className="prop-actions-row">
          {prop.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              className="btn btn-sm"
              onClick={() => onInteract?.(prop.id, act.id)}
            >
              {act.label}
              {act.locked ? '（受阻）' : ''}
            </button>
          ))}
        </div>
      )}

      {prop.acceptsItems && onUseOn && (
        <div className="prop-use-buttons">
          <span className="scene-row-label">使用行囊物品：</span>
          {inventory.length > 0 ? (
            <div className="prop-actions-row">
              {inventory.map((entry) => (
                <button
                  key={entry.item}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onUseOn(entry.item, prop.id, 'prop')}
                >
                  用 {entry.name}
                </button>
              ))}
            </div>
          ) : (
            <span className="entity-card-hint">行囊暂无可用物品</span>
          )}
        </div>
      )}

      {prop.puzzle && !prop.puzzle.solved && (
        <div className="prop-puzzle-box">
          {prop.puzzle.prompt && (
            <p className="prop-puzzle-prompt">{prop.puzzle.prompt}</p>
          )}

          {prop.puzzle.kind === 'code' && (
            <form className="prop-code-form" onSubmit={handleCodeSubmit}>
              <input
                type="text"
                className="prop-code-input"
                aria-label={`${prop.name}口令输入`}
                placeholder="输入口令…"
                value={codeAnswer}
                onChange={(e) => setCodeAnswer(e.target.value)}
              />
              <button type="submit" className="btn btn-sm btn-primary">
                试答
              </button>
            </form>
          )}

          {prop.puzzle.kind === 'sequence' && (
            <div className="prop-sequence-box">
              {prop.puzzle.progress.length > 0 && (
                <p className="prop-sequence-progress">
                  已按：{prop.puzzle.progress.join(' → ')}
                </p>
              )}
              <div className="prop-sequence-options">
                {(prop.puzzle.options ?? []).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => onPuzzleStep?.(prop.id, opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function NpcDetailCard({
  npc,
  inventory,
  onClose,
  onExamine,
  onTalk,
  onNpcAction,
  onOpenShop,
  onGift,
  onStartCombat,
  onUseOn,
}: {
  npc: RoomNpcView;
  inventory: readonly PlayerInventoryView[];
  onClose(): void;
  onExamine(id: string): void;
  onTalk?(id: string): void;
  onNpcAction?(npcId: string, actionId: string): void;
  onOpenShop?(npcId: string): void;
  onGift?(npcId: string, itemId: string): void;
  onStartCombat?(npcId: string, mode: 'spar' | 'real'): void;
  onUseOn?(itemId: string, targetId: string, targetKind: 'prop' | 'npc'): void;
}) {
  return (
    <div className="entity-drawer-card" role="region" aria-label={`${npc.name}详情`}>
      <div className="entity-drawer-head">
        <div className="entity-card-title">
          <strong className="prop-card-name">{npc.name}</strong>
          {npc.title && <span className="npc-card-title">「{npc.title}」</span>}
          {npc.role && <span className="clue-category-tag">{npc.role}</span>}
          <span className="npc-affinity-badge">
            {npc.affinityLabel} {npc.affinity}
          </span>
        </div>
        <button type="button" className="btn btn-xs" onClick={onClose}>
          收起
        </button>
      </div>

      {npc.greeting && <p className="npc-greeting">“{npc.greeting}”</p>}

      <p className="entity-card-desc">{npc.description}</p>

      <div className="prop-actions-row">
        {npc.hasDialogue && onTalk && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => onTalk(npc.id)}
          >
            交谈
          </button>
        )}
        {npc.hasShop && onOpenShop && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onOpenShop(npc.id)}
          >
            买卖交易
          </button>
        )}
        {npc.canSpar && onStartCombat && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onStartCombat(npc.id, 'spar')}
          >
            切磋武艺
          </button>
        )}
        {npc.canFight && onStartCombat && (
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => onStartCombat(npc.id, 'real')}
          >
            出手较量
          </button>
        )}
        {onNpcAction &&
          npc.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              className="btn btn-sm"
              onClick={() => onNpcAction(npc.id, act.id)}
            >
              {act.label}
              {act.locked ? '（未达条件）' : ''}
            </button>
          ))}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => onExamine(npc.id)}
        >
          端详
        </button>
      </div>

      {npc.acceptsItems && onUseOn && (
        <div className="prop-use-buttons">
          <span className="scene-row-label">出示物品：</span>
          {inventory.length > 0 ? (
            <div className="prop-actions-row">
              {inventory.map((entry) => (
                <button
                  key={entry.item}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onUseOn(entry.item, npc.id, 'npc')}
                >
                  出示 {entry.name}
                </button>
              ))}
            </div>
          ) : (
            <span className="entity-card-hint">行囊暂无可出示物品</span>
          )}
        </div>
      )}

      {npc.acceptsGifts && onGift && (
        <div className="prop-use-buttons">
          <span className="scene-row-label">赠送礼物（增进好感）：</span>
          {inventory.length > 0 ? (
            <div className="prop-actions-row">
              {inventory.map((entry) => (
                <button
                  key={entry.item}
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onGift(npc.id, entry.item)}
                >
                  赠予 {entry.name}
                </button>
              ))}
            </div>
          ) : (
            <span className="entity-card-hint">行囊暂无可赠送物品</span>
          )}
        </div>
      )}
    </div>
  );
}

function ItemDetailCard({
  item,
  onClose,
  onTake,
}: {
  item: RoomItemView;
  onClose(): void;
  onTake(id: string): void;
}) {
  const modTags = formatModifierTags(item.modifiers);

  return (
    <div className="entity-drawer-card" role="region" aria-label={`${item.name}详情`}>
      <div className="entity-drawer-head">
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
        <button type="button" className="btn btn-xs" onClick={onClose}>
          收起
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

      <div className="prop-actions-row">
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => onTake(item.item)}
        >
          拾取 {item.name}
        </button>
      </div>
    </div>
  );
}

export function ScenePanel({
  room,
  inventory = [],
  highlightTarget,
  onMove,
  onLook,
  onExamine,
  onTake,
  onTalk,
  onNpcAction,
  onOpenShop,
  onGift,
  onStartCombat,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
  terms,
}: ScenePanelProps) {
  const [selection, setSelection] = useState<SelectedTarget>(null);
  const characterLabel = terms?.character ?? '人物';

  const activeSelection =
    selection && selection.roomId === room.id ? selection : null;

  const selectedNpc =
    activeSelection?.kind === 'npc'
      ? room.npcs.find((n) => n.id === activeSelection.id)
      : undefined;
  const selectedProp =
    activeSelection?.kind === 'prop'
      ? room.props.find((p) => p.id === activeSelection.id)
      : undefined;
  const selectedItem =
    activeSelection?.kind === 'item'
      ? room.items.find((i) => i.item === activeSelection.id)
      : undefined;

  function toggleSelection(kind: 'npc' | 'prop' | 'item', id: string) {
    setSelection((prev) =>
      prev && prev.roomId === room.id && prev.kind === kind && prev.id === id
        ? null
        : { roomId: room.id, kind, id },
    );
  }

  const hasContent =
    room.npcs.length > 0 || room.props.length > 0 || room.items.length > 0;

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
                  const isActive = selectedNpc?.id === npc.id;
                  return (
                    <button
                      key={npc.id}
                      type="button"
                      aria-expanded={isActive}
                      className={
                        isActive ? 'entity-chip entity-chip-active' : 'entity-chip'
                      }
                      onClick={() => toggleSelection('npc', npc.id)}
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

          {room.props.length > 0 && (
            <div className="entity-chip-row">
              <span className="scene-row-label">机关/物件</span>
              <div className="entity-chip-list">
                {room.props.map((prop) => {
                  const isActive = selectedProp?.id === prop.id;
                  return (
                    <button
                      key={prop.id}
                      type="button"
                      aria-expanded={isActive}
                      className={
                        isActive ? 'entity-chip entity-chip-active' : 'entity-chip'
                      }
                      onClick={() => toggleSelection('prop', prop.id)}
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
                  const isActive = selectedItem?.item === item.item;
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
                        onClick={() => toggleSelection('item', item.item)}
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

          {selectedNpc && (
            <NpcDetailCard
              npc={selectedNpc}
              inventory={inventory}
              onClose={() => setSelection(null)}
              onExamine={onExamine}
              onTalk={onTalk}
              onNpcAction={onNpcAction}
              onOpenShop={onOpenShop}
              onGift={onGift}
              onStartCombat={onStartCombat}
              onUseOn={onUseOn}
            />
          )}

          {selectedProp && (
            <PropDetailCard
              prop={selectedProp}
              inventory={inventory}
              onClose={() => setSelection(null)}
              onInteract={onInteract}
              onUseOn={onUseOn}
              onPuzzleStep={onPuzzleStep}
              onPuzzleAnswer={onPuzzleAnswer}
            />
          )}

          {selectedItem && (
            <ItemDetailCard
              item={selectedItem}
              onClose={() => setSelection(null)}
              onTake={onTake}
            />
          )}
        </div>
      )}

      <CompassPad
        roomName={room.name}
        exits={room.exits}
        highlighted={highlightTarget === 'compass'}
        onMove={onMove}
        onLook={onLook}
      />
    </section>
  );
}
