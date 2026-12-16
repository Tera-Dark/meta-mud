import type {
  OnboardingHighlight,
  OnboardingView,
  PlayerInventoryView,
  QuestView,
} from '@mud/engine-core';
import type { QuickBarConfig, QuickButtonDef } from '../persistence/quickBarStore';

export interface DesktopCommandRailProps {
  config: QuickBarConfig;
  mapOpen: boolean;
  dungeonOpen?: boolean;
  idleOpen?: boolean;
  scriptOpen: boolean;
  docsOpen: boolean;
  searchable: boolean;
  highlightTarget?: OnboardingHighlight;
  inventory?: readonly PlayerInventoryView[];
  quests: QuestView;
  onboardingView: OnboardingView;
  onboardingDismissed: boolean;
  onTriggerButton(button: QuickButtonDef): void;
  onOpenMap(): void;
  onOpenScripts(): void;
  onOpenDocs(): void;
  onOpenEditor(): void;
  onOpenQuestsTab(): void;
  onDismissOnboarding?(): void;
}

/**
 * 电脑端左侧常驻指挥栏：快捷功架、实时任务/指引追踪与键盘快捷键速查。
 */
export function DesktopCommandRail({
  config,
  mapOpen,
  dungeonOpen = false,
  idleOpen = false,
  scriptOpen,
  docsOpen,
  searchable,
  highlightTarget,
  inventory = [],
  quests,
  onboardingView,
  onboardingDismissed,
  onTriggerButton,
  onOpenMap,
  onOpenScripts,
  onOpenDocs,
  onOpenEditor,
  onOpenQuestsTab,
  onDismissOnboarding,
}: DesktopCommandRailProps) {
  const inventoryCounts = new Map<string, number>();
  for (const slot of inventory) {
    inventoryCounts.set(
      slot.item,
      (inventoryCounts.get(slot.item) ?? 0) + slot.count,
    );
  }

  const activeOnboarding =
    onboardingView.enabled && !onboardingDismissed && !onboardingView.allDone
      ? onboardingView.currentStep
      : undefined;

  const primaryQuest = quests.active[0];

  return (
    <aside className="desktop-left-rail" aria-label="电脑端常驻功架与指引">
      <section className="desktop-rail-card" aria-label="快捷功架">
        <div className="desktop-rail-card-head">
          <strong>快捷功架</strong>
          <button
            type="button"
            className="btn btn-xs"
            onClick={onOpenEditor}
          >
            编排
          </button>
        </div>

        <div className="desktop-tool-strip">
          <button
            type="button"
            className={
              mapOpen
                ? 'btn btn-xs btn-primary'
                : `btn btn-xs${highlightTarget === 'map' ? ' dock-btn-pulse' : ''}`
            }
            onClick={onOpenMap}
          >
            全图 <kbd className="quick-shortcut-kbd">M</kbd>
          </button>
          <button
            type="button"
            className={scriptOpen ? 'btn btn-xs btn-primary' : 'btn btn-xs'}
            onClick={onOpenScripts}
          >
            脚本
          </button>
          <button
            type="button"
            className={docsOpen ? 'btn btn-xs btn-primary' : 'btn btn-xs'}
            onClick={onOpenDocs}
          >
            手册
          </button>
        </div>

        <div className="desktop-quick-grid">
          {config.buttons
            .filter(
              (btn) =>
                !(
                  btn.action.kind === 'builtin' &&
                  (btn.action.target === 'map' ||
                    btn.action.target === 'scripts' ||
                    btn.action.target === 'docs')
                ),
            )
            .map((btn) => {
            const isSearch =
              btn.action.kind === 'builtin' && btn.action.target === 'search';
            const isSkills =
              btn.action.kind === 'builtin' && btn.action.target === 'skills';
            const isDungeon =
              btn.action.kind === 'builtin' && btn.action.target === 'dungeon';
            const isIdle =
              btn.action.kind === 'builtin' && btn.action.target === 'idle';
            const activeFlag = (isDungeon && dungeonOpen) || (isIdle && idleOpen);
            const itemCount =
              btn.action.kind === 'item'
                ? (inventoryCounts.get(btn.action.itemId) ?? 0)
                : null;
            const disabled = itemCount !== null && itemCount <= 0;
            const pulsed =
              (isSearch && highlightTarget === 'search') ||
              (isSkills && highlightTarget === 'skills');

            return (
              <button
                key={btn.id}
                type="button"
                disabled={disabled}
                aria-pressed={activeFlag || undefined}
                className={`desktop-quick-btn quick-btn-${btn.color}${
                  activeFlag ? ' desktop-quick-btn-active' : ''
                }${pulsed ? ' dock-btn-pulse' : ''}`}
                onClick={() => onTriggerButton(btn)}
              >
                <span className="desktop-quick-label">{btn.label}</span>
                {isSearch && (
                  <kbd className="quick-shortcut-kbd" aria-hidden="true">
                    F
                  </kbd>
                )}
                {isSearch && searchable && (
                  <span className="side-rail-dot" aria-hidden="true" />
                )}
                {itemCount !== null && (
                  <span className="quick-btn-count">×{itemCount}</span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      <section className="desktop-rail-card" aria-label="任务与指引追踪">
        <div className="desktop-rail-card-head">
          <strong>江湖追踪</strong>
          <button
            type="button"
            className="btn btn-xs"
            onClick={onOpenQuestsTab}
          >
            全部 ({quests.active.length})
          </button>
        </div>

        {activeOnboarding && (
          <div className="desktop-track-guide">
            <div className="desktop-track-guide-head">
              <span className="desktop-track-tag">
                初入江湖 {onboardingView.completedCount + 1}/
                {onboardingView.totalSteps}
              </span>
              {onDismissOnboarding && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={onDismissOnboarding}
                >
                  跳过引导
                </button>
              )}
            </div>
            <strong>{activeOnboarding.title}</strong>
            <p>{activeOnboarding.hint}</p>
          </div>
        )}

        {primaryQuest ? (
          <div className="desktop-track-quest">
            <div className="desktop-track-quest-head">
              <strong>{primaryQuest.title}</strong>
              <span>{primaryQuest.stageTitle}</span>
            </div>
            {primaryQuest.objectives.length > 0 ? (
              <ul className="desktop-track-obj-list">
                {primaryQuest.objectives.map((obj) => (
                  <li
                    key={obj.id}
                    className={obj.done ? 'obj-done' : undefined}
                  >
                    <span>{obj.done ? '✓' : '○'}</span>
                    <span>{obj.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="desktop-track-desc">
                {primaryQuest.stageDescription}
              </p>
            )}
          </div>
        ) : (
          !activeOnboarding && (
            <p className="desktop-track-empty">
              暂无进行中任务，可四处游历、搜寻或与镇中人物交谈打听。
            </p>
          )
        )}
      </section>

      <section className="desktop-rail-card desktop-hotkey-card" aria-label="键盘快捷键">
        <div className="desktop-rail-card-head">
          <strong>键盘操控</strong>
        </div>
        <div className="desktop-hotkey-list">
          <span>
            <kbd>WASD</kbd> / <kbd>↑↓←→</kbd> 移步
          </span>
          <span>
            <kbd>F</kbd> 搜寻 · <kbd>L</kbd> 环顾
          </span>
          <span>
            <kbd>M</kbd> 全图 · <kbd>1-6</kbd> 右栏切页
          </span>
        </div>
      </section>
    </aside>
  );
}
