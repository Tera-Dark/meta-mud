import type {
  ResolvedSystemPage,
  SystemPageId,
} from '../systems/systemPages';

export type GameTab = SystemPageId;

export interface TabBarProps {
  activeTab: SystemPageId;
  onChange(tab: SystemPageId): void;
  pages: readonly ResolvedSystemPage[];
}

export function TabBar({ activeTab, onChange, pages }: TabBarProps) {
  return (
    <nav
      className="tab-bar"
      aria-label="功能页签"
      style={{ gridTemplateColumns: `repeat(${pages.length}, 1fr)` }}
    >
      {pages.map((page) => {
        const active = activeTab === page.id;
        return (
          <button
            key={page.id}
            type="button"
            className={active ? 'tab-btn tab-btn-active' : 'tab-btn'}
            aria-pressed={active}
            onClick={() => onChange(page.id)}
          >
            {page.label}
          </button>
        );
      })}
    </nav>
  );
}
