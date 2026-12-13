export type GameTab = 'scene' | 'character' | 'inventory';

export interface TabBarProps {
  activeTab: GameTab;
  onChange(tab: GameTab): void;
  labels: {
    scene: string;
    character: string;
    inventory: string;
  };
}

export function TabBar({ activeTab, onChange, labels }: TabBarProps) {
  const tabs: { id: GameTab; label: string }[] = [
    { id: 'scene', label: labels.scene },
    { id: 'character', label: labels.character },
    { id: 'inventory', label: labels.inventory },
  ];

  return (
    <nav className="tab-bar" aria-label="功能页签">
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            className={active ? 'tab-btn tab-btn-active' : 'tab-btn'}
            aria-pressed={active}
            onClick={() => onChange(tab.id)}
          >
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}
