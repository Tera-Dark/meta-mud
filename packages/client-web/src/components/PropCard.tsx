import { useState } from 'react';
import type { PlayerInventoryView, RoomPropView } from '@mud/engine-core';

export interface PropCardProps {
  prop: RoomPropView;
  inventory: readonly PlayerInventoryView[];
  onInteract(propId: string, actionId: string): void;
  onUseOn(itemId: string, propId: string): void;
  onPuzzleStep(propId: string, step: string): void;
  onPuzzleAnswer(propId: string, answer: string): void;
}

export function PropCard({
  prop,
  inventory,
  onInteract,
  onUseOn,
  onPuzzleStep,
  onPuzzleAnswer,
}: PropCardProps) {
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [codeAnswer, setCodeAnswer] = useState<string>('');

  const resolvedItemId =
    selectedItemId && inventory.some((i) => i.item === selectedItemId)
      ? selectedItemId
      : (inventory[0]?.item ?? '');

  function handleCodeSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = codeAnswer.trim();
    if (!trimmed) {
      return;
    }
    onPuzzleAnswer(prop.id, trimmed);
    setCodeAnswer('');
  }

  return (
    <li className="entity-card prop-card">
      <div className="entity-card-head">
        <strong className="prop-card-name">{prop.name}</strong>
        {prop.puzzle?.solved && (
          <span className="quest-badge quest-badge-done">已解开</span>
        )}
      </div>

      <p className="entity-card-desc">{prop.description}</p>

      {prop.actions.length > 0 && (
        <div className="prop-actions-row">
          {prop.actions.map((act) => (
            <button
              key={act.id}
              type="button"
              className="btn btn-sm"
              onClick={() => onInteract(prop.id, act.id)}
            >
              {act.label}
              {act.locked ? '（受阻）' : ''}
            </button>
          ))}
        </div>
      )}

      {prop.acceptsItems && inventory.length > 0 && (
        <div className="prop-use-row">
          <select
            aria-label={`对${prop.name}使用物品`}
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
                onUseOn(resolvedItemId, prop.id);
              }
            }}
          >
            对其使用
          </button>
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
                    onClick={() => onPuzzleStep(prop.id, opt)}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
