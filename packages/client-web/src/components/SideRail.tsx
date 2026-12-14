export interface SideRailProps {
  mapOpen: boolean;
  scriptOpen: boolean;
  searchable: boolean;
  onToggleMap(): void;
  onSearch(): void;
  onLook(): void;
  onToggleScript(): void;
}

export function SideRail({
  mapOpen,
  scriptOpen,
  searchable,
  onToggleMap,
  onSearch,
  onLook,
  onToggleScript,
}: SideRailProps) {
  return (
    <aside className="side-rail" aria-label="快捷功能栏">
      <button
        type="button"
        className={mapOpen ? 'side-rail-btn side-rail-btn-active' : 'side-rail-btn'}
        aria-pressed={mapOpen}
        aria-label="全图"
        title="查看区域全图"
        onClick={onToggleMap}
      >
        <span className="side-rail-text">全图</span>
      </button>

      <button
        type="button"
        className="side-rail-btn"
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
        className={
          scriptOpen ? 'side-rail-btn side-rail-btn-active' : 'side-rail-btn'
        }
        aria-pressed={scriptOpen}
        aria-label="脚本"
        title="指令与脚本预设"
        onClick={onToggleScript}
      >
        <span className="side-rail-text">脚本</span>
      </button>
    </aside>
  );
}
