import { useEffect, useState } from 'react';
import type {
  PlayerInventoryView,
  RoomItemView,
  RoomNpcView,
  RoomPropView,
} from '@mud/engine-core';
import { formatModifierTags } from '../utils/formatModifiers';
import { isProtectedQuestItem } from '../utils/itemTags';
import { ItemTitle } from './ItemTitle';
import { ModalSheet } from './ModalSheet';

export type EntityModalTarget =
  | { kind: 'npc'; npc: RoomNpcView }
  | { kind: 'prop'; prop: RoomPropView }
  | { kind: 'item'; item: RoomItemView };

export interface EntityDetailModalProps {
  target: EntityModalTarget;
  inventory: readonly PlayerInventoryView[];
  latestLogText?: string;
  onClose(): void;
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
}

/**
 * 场景实体的独立交互弹窗（人物 / 机关 / 地面物品），避免在场景区内部多层嵌套展开。
 */
export function EntityDetailModal({
  target,
  inventory,
  latestLogText,
  onClose,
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
}: EntityDetailModalProps) {
  const [codeAnswer, setCodeAnswer] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [snapshotLog, setSnapshotLog] = useState<string | undefined>(undefined);
  const [hasActed, setHasActed] = useState(false);

  const targetKey =
    target.kind === 'npc'
      ? `npc:${target.npc.id}`
      : target.kind === 'prop'
        ? `prop:${target.prop.id}`
        : `item:${target.item.item}`;

  useEffect(() => {
    setCodeAnswer('');
    setFeedback(null);
    setSnapshotLog(undefined);
    setHasActed(false);
  }, [targetKey]);

  const liveFeedback =
    hasActed && latestLogText && latestLogText !== snapshotLog
      ? latestLogText
      : feedback;

  function recordAction(fallbackMessage: string) {
    setSnapshotLog(latestLogText);
    setHasActed(true);
    setFeedback(fallbackMessage);
  }

  const giftableInventory = inventory.filter(
    (entry) => !isProtectedQuestItem(entry.tags),
  );

  if (target.kind === 'npc') {
    const { npc } = target;
    const affinityPct = Math.min(100, Math.max(0, npc.affinity));
    const cleanedGreeting = npc.greeting?.replace(/^[“"「]+|[”"」]+$/g, '');

    return (
      <ModalSheet
        ariaLabel={`${npc.name}详情`}
        title={npc.name}
        badge="人物"
        className="entity-modal"
        headerExtra={
          npc.title ? (
            <span className="npc-card-title">「{npc.title}」</span>
          ) : undefined
        }
        onClose={onClose}
      >
        <div className="entity-modal-meta">
          {npc.role && <span className="clue-category-tag">{npc.role}</span>}
          <span className="npc-affinity-badge">
            {npc.affinityLabel} {npc.affinity}
          </span>
          <span
            className="entity-affinity-track"
            aria-label={`好感度 ${npc.affinity}`}
          >
            <span
              className="entity-affinity-fill"
              style={{ width: `${affinityPct}%` }}
            />
          </span>
        </div>

        {cleanedGreeting && <p className="npc-greeting">“{cleanedGreeting}”</p>}

        <p className="entity-card-desc">{npc.description}</p>

        <div className="entity-modal-actions">
          {npc.hasDialogue && onTalk && (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                onClose();
                onTalk(npc.id);
              }}
            >
              交谈
            </button>
          )}
          {npc.hasShop && onOpenShop && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onClose();
                onOpenShop(npc.id);
              }}
            >
              买卖交易
            </button>
          )}
          {npc.canSpar && onStartCombat && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                onClose();
                onStartCombat(npc.id, 'spar');
              }}
            >
              切磋武艺
            </button>
          )}
          {npc.canFight && onStartCombat && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                onClose();
                onStartCombat(npc.id, 'real');
              }}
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
                onClick={() => {
                  onNpcAction(npc.id, act.id);
                  recordAction(`已尝试「${act.label}」。`);
                }}
              >
                {act.label}
                {act.locked ? '（未达条件）' : ''}
              </button>
            ))}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              onExamine(npc.id);
              recordAction(`已端详「${npc.name}」。`);
            }}
          >
            端详
          </button>
        </div>

        {npc.acceptsItems && onUseOn && (
          <div className="entity-modal-section">
            <span className="scene-row-label">出示物品：</span>
            {inventory.length > 0 ? (
              <div className="entity-modal-actions">
                {inventory.map((entry) => (
                  <button
                    key={entry.item}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onUseOn(entry.item, npc.id, 'npc');
                      recordAction(`已向「${npc.name}」出示「${entry.name}」。`);
                    }}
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
          <div className="entity-modal-section">
            <span className="scene-row-label">赠送礼物（增进好感）：</span>
            {giftableInventory.length > 0 ? (
              <div className="entity-modal-actions">
                {giftableInventory.map((entry) => (
                  <button
                    key={entry.item}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onGift(npc.id, entry.item);
                      recordAction(`已向「${npc.name}」赠予「${entry.name}」。`);
                    }}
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

        {liveFeedback && (
          <p className="entity-modal-feedback" role="status">
            {liveFeedback}
          </p>
        )}
      </ModalSheet>
    );
  }

  if (target.kind === 'prop') {
    const { prop } = target;

    function handleCodeSubmit(e: React.FormEvent) {
      e.preventDefault();
      const trimmed = codeAnswer.trim();
      if (!trimmed) {
        return;
      }
      onPuzzleAnswer?.(prop.id, trimmed);
      setCodeAnswer('');
      recordAction(`已提交口令「${trimmed}」。`);
    }

    return (
      <ModalSheet
        ariaLabel={`${prop.name}操作面板`}
        title={prop.name}
        badge="机关"
        className="entity-modal"
        headerExtra={
          prop.puzzle?.solved ? (
            <span className="quest-badge quest-badge-done">已解开</span>
          ) : prop.puzzle ? (
            <span className="chip-tag chip-tag-pending">待解</span>
          ) : undefined
        }
        onClose={onClose}
      >
        <p className="entity-card-desc">{prop.description}</p>

        {prop.actions.length > 0 && (
          <div className="entity-modal-actions">
            {prop.actions.map((act) => (
              <button
                key={act.id}
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onInteract?.(prop.id, act.id);
                  recordAction(`已触发「${act.label}」。`);
                }}
              >
                {act.label}
                {act.locked ? '（受阻）' : ''}
              </button>
            ))}
          </div>
        )}

        {prop.acceptsItems && onUseOn && (
          <div className="entity-modal-section">
            <span className="scene-row-label">使用行囊物品：</span>
            {inventory.length > 0 ? (
              <div className="entity-modal-actions">
                {inventory.map((entry) => (
                  <button
                    key={entry.item}
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      onUseOn(entry.item, prop.id, 'prop');
                      recordAction(`已对「${prop.name}」使用「${entry.name}」。`);
                    }}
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
                      onClick={() => {
                        onPuzzleStep?.(prop.id, opt);
                        recordAction(`已点击步骤「${opt}」。`);
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {liveFeedback && (
          <p className="entity-modal-feedback" role="status">
            {liveFeedback}
          </p>
        )}
      </ModalSheet>
    );
  }

  const { item } = target;
  const modTags = formatModifierTags(item.modifiers);

  return (
    <ModalSheet
      ariaLabel={`${item.name}详情`}
      title={
        <ItemTitle
          name={item.name}
          rarity={item.rarity}
          rarityName={item.rarityName}
          rarityColor={item.rarityColor}
        />
      }
      badge="器物"
      className="entity-modal"
      headerExtra={
        item.count > 1 ? (
          <span className="entity-card-count">×{item.count}</span>
        ) : undefined
      }
      onClose={onClose}
    >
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

      <div className="entity-modal-actions">
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            onTake(item.item);
            onClose();
          }}
        >
          拾取 {item.name}
        </button>
      </div>
    </ModalSheet>
  );
}
