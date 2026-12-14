import type { OnboardingHighlight, PlayerInventoryView } from '@mud/engine-core';
import type { QuickButtonDef } from '../persistence/quickBarStore';

export interface QuickActionBarProps {
  buttons: readonly QuickButtonDef[];
  inventory: readonly PlayerInventoryView[];
  highlightTarget?: OnboardingHighlight;
  feedback?: { ok: boolean; message: string } | null;
  onTrigger(button: QuickButtonDef): void;
  onOpenEditor(): void;
}

export function QuickActionBar({
  buttons,
  inventory,
  highlightTarget,
  feedback,
  onTrigger,
  onOpenEditor,
}: QuickActionBarProps) {
  const countMap = new Map<string, number>();
  for (const stack of inventory) {
    countMap.set(stack.item, stack.count);
  }

  return (
    <section
      className={
        highlightTarget === 'quickbar'
          ? 'quick-bar onboarding-pulse'
          : 'quick-bar'
      }
      aria-label="快捷预设按钮栏"
    >
      <div className="quick-bar-list">
        {buttons.map((btn) => {
          const itemCount =
            btn.action.kind === 'item'
              ? (countMap.get(btn.action.itemId) ?? 0)
              : null;
          const disabled = itemCount !== null && itemCount <= 0;
          const isHighlighted =
            btn.action.kind === 'builtin' &&
            ((highlightTarget === 'search' && btn.action.target === 'search') ||
              (highlightTarget === 'map' && btn.action.target === 'map') ||
              (highlightTarget === 'scripts' &&
                btn.action.target === 'scripts'));

          return (
            <button
              key={btn.id}
              type="button"
              disabled={disabled}
              className={`quick-btn quick-btn-${btn.color}${
                isHighlighted ? ' onboarding-pulse' : ''
              }`}
              onClick={() => onTrigger(btn)}
            >
              <span>{btn.label}</span>
              {itemCount !== null && (
                <span className="quick-btn-count">×{itemCount}</span>
              )}
            </button>
          );
        })}

        <button
          type="button"
          className="quick-btn quick-btn-edit"
          aria-label="编排快捷按钮"
          title="调整快捷按钮内容与摆放位置"
          onClick={onOpenEditor}
        >
          编排
        </button>
      </div>

      {feedback && (
        <p
          className={feedback.ok ? 'quick-bar-feedback' : 'command-error'}
          role="status"
        >
          {feedback.message}
        </p>
      )}
    </section>
  );
}
