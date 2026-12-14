import type { OnboardingHighlight, PlayerInventoryView } from '@mud/engine-core';
import type { QuickButtonDef } from '../persistence/quickBarStore';

export interface SideRailProps {
  mapOpen: boolean;
  scriptOpen: boolean;
  searchable: boolean;
  highlightTarget?: OnboardingHighlight;
  showQuickRail?: boolean;
  quickButtons?: readonly QuickButtonDef[];
  inventory?: readonly PlayerInventoryView[];
  onTriggerQuickButton?(button: QuickButtonDef): void;
  onOpenQuickEditor?(): void;
  onToggleMap(): void;
  onSearch(): void;
  onLook(): void;
  onToggleScript(): void;
}

export function SideRail({
  mapOpen,
  scriptOpen,
  searchable,
  highlightTarget,
  showQuickRail = false,
  quickButtons = [],
  inventory = [],
  onTriggerQuickButton,
  onOpenQuickEditor,
  onToggleMap,
  onSearch,
  onLook,
  onToggleScript,
}: SideRailProps) {
  const countMap = new Map<string, number>();
  for (const stack of inventory) {
    countMap.set(stack.item, stack.count);
  }

  return (
    <aside className="side-rail" aria-label="快捷功能栏">
      <button
        type="button"
        className={`${mapOpen ? 'side-rail-btn side-rail-btn-active' : 'side-rail-btn'}${
          highlightTarget === 'map' ? ' onboarding-pulse' : ''
        }`}
        aria-pressed={mapOpen}
        aria-label="全图"
        title="查看区域全图"
        onClick={onToggleMap}
      >
        <span className="side-rail-text">全图</span>
      </button>

      <button
        type="button"
        className={`side-rail-btn${
          highlightTarget === 'search' ? ' onboarding-pulse' : ''
        }`}
        aria-label="搜寻四周"
        title="搜寻当前场景"
        onClick={onSearch}
      >
        <span className="side-rail-text">搜寻</span>
        {searchable && (
          <span className="side-rail-dot" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        className="side-rail-btn"
        aria-label="环顾"
        title="环顾四周"
        onClick={onLook}
      >
        <span className="side-rail-text">环顾</span>
      </button>

      <button
        type="button"
        className={`${scriptOpen ? 'side-rail-btn side-rail-btn-active' : 'side-rail-btn'}${
          highlightTarget === 'scripts' ? ' onboarding-pulse' : ''
        }`}
        aria-pressed={scriptOpen}
        aria-label="脚本"
        title="指令与脚本预设"
        onClick={onToggleScript}
      >
        <span className="side-rail-text">脚本</span>
      </button>

      {showQuickRail && onTriggerQuickButton && (
        <>
          <div className="side-rail-divider" aria-hidden="true" />
          <div
            className={`side-rail-custom-list${
              highlightTarget === 'quickbar' ? ' onboarding-pulse' : ''
            }`}
            aria-label="侧边快捷预设按钮"
          >
            {quickButtons.map((btn) => {
              const itemCount =
                btn.action.kind === 'item'
                  ? (countMap.get(btn.action.itemId) ?? 0)
                  : null;
              const disabled = itemCount !== null && itemCount <= 0;
              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={disabled}
                  title={btn.label}
                  className={`side-rail-btn side-rail-custom-btn quick-btn-${btn.color}`}
                  onClick={() => onTriggerQuickButton(btn)}
                >
                  <span className="side-rail-text">{btn.label.slice(0, 3)}</span>
                </button>
              );
            })}
            {onOpenQuickEditor && (
              <button
                type="button"
                className="side-rail-btn side-rail-custom-edit"
                aria-label="编排快捷按钮"
                title="调整快捷按钮"
                onClick={onOpenQuickEditor}
              >
                <span className="side-rail-text">编排</span>
              </button>
            )}
          </div>
        </>
      )}
    </aside>
  );
}
