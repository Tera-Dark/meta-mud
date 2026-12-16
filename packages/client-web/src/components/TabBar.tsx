import type { OnboardingHighlight } from '@mud/engine-core';
import type {
  ResolvedSystemPage,
  SystemPageId,
} from '../systems/systemPages';

export type GameTab = SystemPageId;

export interface TabBarProps {
  activeTab: SystemPageId;
  onChange(tab: SystemPageId): void;
  pages: readonly ResolvedSystemPage[];
  badges?: Partial<Record<SystemPageId, number>>;
  highlightTarget?: OnboardingHighlight;
}

export function TabBar({
  activeTab,
  onChange,
  pages,
  badges,
  highlightTarget,
}: TabBarProps) {
  return (
    <nav
      className="tab-bar"
      aria-label="功能页签"
      style={{ gridTemplateColumns: `repeat(${pages.length}, 1fr)` }}
    >
      {pages.map((page) => {
        const active = activeTab === page.id;
        const badge = badges?.[page.id];
        const pulsed = !active && highlightTarget === page.id;
        return (
          <button
            key={page.id}
            type="button"
            className={`${active ? 'tab-btn tab-btn-active' : 'tab-btn'}${
              pulsed ? ' dock-btn-pulse' : ''
            }`}
            aria-pressed={active}
            onClick={() => onChange(page.id)}
          >
            <span className="tab-btn-label">{page.label}</span>
            {badge !== undefined && badge > 0 && (
              <span className="tab-badge" aria-label={`${page.label} ${badge} 项`}>
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
