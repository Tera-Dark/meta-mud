import { useEffect, useRef, useState } from 'react';
import type { OnboardingHighlight, PlayerInventoryView } from '@mud/engine-core';
import {
  type QuickBarConfig,
  type QuickButtonDef,
  getShortDockLabel,
  reorderQuickButtons,
} from '../persistence/quickBarStore';

export interface LeftOverlayDockProps {
  config: QuickBarConfig;
  mapOpen: boolean;
  scriptOpen: boolean;
  docsOpen: boolean;
  searchable: boolean;
  highlightTarget?: OnboardingHighlight;
  inventory?: readonly PlayerInventoryView[];
  onTriggerButton(button: QuickButtonDef): void;
  onUpdateConfig(next: QuickBarConfig): void;
  onResetConfig(): void;
  onOpenEditor(): void;
  onOpenDocs(): void;
}

interface DragState {
  id: string;
  startX: number;
  startY: number;
  active: boolean;
  overId: string | null;
  overZone: 'pinned' | 'unpinned' | null;
}

export function LeftOverlayDock({
  config,
  mapOpen,
  scriptOpen,
  docsOpen,
  searchable,
  highlightTarget,
  inventory = [],
  onTriggerButton,
  onUpdateConfig,
  onResetConfig,
  onOpenEditor,
  onOpenDocs,
}: LeftOverlayDockProps) {
  const [expanded, setExpanded] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickRef = useRef(false);
  const configRef = useRef(config);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const minimal = config.collapsedMinimal === true;
  const pinnedButtons = config.buttons.filter((b) => b.pinned !== false);
  const unpinnedButtons = config.buttons.filter((b) => b.pinned === false);

  const countMap = new Map<string, number>();
  for (const stack of inventory) {
    countMap.set(stack.item, stack.count);
  }

  useEffect(() => {
    if (!dragState) return;

    function handlePointerMove(e: PointerEvent) {
      const current = dragRef.current;
      if (!current) return;

      const dx = e.clientX - current.startX;
      const dy = e.clientY - current.startY;
      const movedEnough = current.active || Math.hypot(dx, dy) > 6;
      if (movedEnough) {
        suppressClickRef.current = true;
      }

      let overId: string | null = current.overId;
      let overZone: 'pinned' | 'unpinned' | null = current.overZone;

      if (typeof document.elementsFromPoint === 'function') {
        const hitElements = document.elementsFromPoint(e.clientX, e.clientY);
        const tileEl = hitElements.find((el) =>
          el instanceof HTMLElement && el.dataset.btnId,
        ) as HTMLElement | undefined;
        const zoneEl = hitElements.find((el) =>
          el instanceof HTMLElement && el.dataset.dropZone,
        ) as HTMLElement | undefined;

        overId = tileEl?.dataset.btnId ?? null;
        const rawZone = zoneEl?.dataset.dropZone;
        overZone =
          rawZone === 'pinned' || rawZone === 'unpinned' ? rawZone : overZone;
      }

      const next: DragState = {
        ...current,
        active: movedEnough,
        overId,
        overZone,
      };
      dragRef.current = next;
      setDragState(next);
    }

    function handlePointerUp() {
      const current = dragRef.current;
      dragRef.current = null;
      setDragState(null);

      if (current && current.active && (current.overId || current.overZone)) {
        const latestConfig = configRef.current;
        const targetBtn = current.overId
          ? latestConfig.buttons.find((b) => b.id === current.overId)
          : undefined;
        const targetPinned =
          current.overZone !== null
            ? current.overZone === 'pinned'
            : targetBtn
              ? targetBtn.pinned !== false
              : true;

        const nextButtons = reorderQuickButtons(latestConfig.buttons, current.id, {
          targetId: current.overId ?? undefined,
          targetPinned,
        });
        onUpdateConfig({ ...latestConfig, buttons: nextButtons });
      }

      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, [Boolean(dragState), onUpdateConfig]);

  function startPointerDrag(
    e: React.PointerEvent<HTMLElement>,
    btnId: string,
    zone: 'pinned' | 'unpinned',
  ) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('[data-no-drag="true"]')) return;
    const initial: DragState = {
      id: btnId,
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      overId: btnId,
      overZone: zone,
    };
    dragRef.current = initial;
    setDragState(initial);
  }

  function isButtonActive(btn: QuickButtonDef): boolean {
    if (btn.action.kind !== 'builtin') return false;
    if (btn.action.target === 'map') return mapOpen;
    if (btn.action.target === 'scripts') return scriptOpen;
    if (btn.action.target === 'docs') return docsOpen;
    return false;
  }

  function isButtonHighlighted(btn: QuickButtonDef): boolean {
    if (!highlightTarget) return false;
    if (btn.action.kind !== 'builtin') return false;
    return (
      (highlightTarget === 'search' && btn.action.target === 'search') ||
      (highlightTarget === 'map' && btn.action.target === 'map') ||
      (highlightTarget === 'scripts' && btn.action.target === 'scripts')
    );
  }

  function getItemCount(btn: QuickButtonDef): number | null {
    if (btn.action.kind !== 'item') return null;
    return countMap.get(btn.action.itemId) ?? 0;
  }

  function moveStep(btnId: string, delta: -1 | 1) {
    const target = config.buttons.find((b) => b.id === btnId);
    if (!target) return;
    const isPinned = target.pinned !== false;
    const group = isPinned ? pinnedButtons : unpinnedButtons;
    const idx = group.findIndex((b) => b.id === btnId);
    const swapIdx = idx + delta;
    if (swapIdx < 0 || swapIdx >= group.length) return;
    const neighbor = group[swapIdx]!;
    const next = reorderQuickButtons(config.buttons, btnId, {
      targetId: neighbor.id,
      targetPinned: isPinned,
      insertAfter: delta > 0,
    });
    onUpdateConfig({ ...config, buttons: next });
  }

  function togglePinned(btnId: string) {
    const target = config.buttons.find((b) => b.id === btnId);
    if (!target) return;
    const nextPinned = target.pinned === false;
    const next = reorderQuickButtons(config.buttons, btnId, {
      targetPinned: nextPinned,
    });
    onUpdateConfig({ ...config, buttons: next });
  }

  function removeButton(btnId: string) {
    onUpdateConfig({
      ...config,
      buttons: config.buttons.filter((b) => b.id !== btnId),
    });
  }

  function handleTileActivate(btn: QuickButtonDef) {
    if (suppressClickRef.current) return;
    if (editMode) return;
    onTriggerButton(btn);
    setExpanded(false);
  }

  function renderExpandedGroup(
    title: string,
    zone: 'pinned' | 'unpinned',
    list: readonly QuickButtonDef[],
    emptyHint: string,
  ) {
    const zoneHot = dragState?.active && dragState.overZone === zone;

    return (
      <section
        className={
          zoneHot ? 'left-dock-group left-dock-group-drop' : 'left-dock-group'
        }
        data-drop-zone={zone}
      >
        <div className="left-dock-group-head">
          <h3 className="left-dock-group-title">{title}</h3>
          <span className="left-dock-group-count">{list.length}</span>
        </div>

        {list.length === 0 ? (
          <p className="left-dock-empty">{emptyHint}</p>
        ) : (
          <div className="left-dock-grid">
            {list.map((btn, idx) => {
              const itemCount = getItemCount(btn);
              const disabled = !editMode && itemCount !== null && itemCount <= 0;
              const isDragging = dragState?.active && dragState.id === btn.id;
              const isDropTarget =
                dragState?.active &&
                dragState.overId === btn.id &&
                dragState.id !== btn.id;
              const isSearch =
                btn.action.kind === 'builtin' && btn.action.target === 'search';

              return (
                <div
                  key={btn.id}
                  data-btn-id={btn.id}
                  className={`dock-tile quick-btn-${btn.color}${
                    editMode ? ' dock-tile-editing' : ''
                  }${isDragging ? ' dock-tile-dragging' : ''}${
                    isDropTarget ? ' dock-tile-drop-target' : ''
                  }`}
                  onPointerDown={
                    editMode
                      ? (e) => startPointerDrag(e, btn.id, zone)
                      : undefined
                  }
                >
                  <button
                    type="button"
                    className="dock-tile-trigger"
                    disabled={disabled}
                    onClick={() => handleTileActivate(btn)}
                  >
                    <span className="dock-tile-label">{btn.label}</span>
                    {itemCount !== null && (
                      <span className="dock-tile-sub">余 {itemCount}</span>
                    )}
                    {isSearch && searchable && (
                      <span className="side-rail-dot" aria-hidden="true" />
                    )}
                  </button>

                  {editMode ? (
                    <div className="dock-tile-edit-bar" data-no-drag="true">
                      <button
                        type="button"
                        className="dock-mini-btn"
                        aria-label={`前移 ${btn.label}`}
                        disabled={idx === 0}
                        onClick={() => moveStep(btn.id, -1)}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        className="dock-mini-btn"
                        aria-label={`后移 ${btn.label}`}
                        disabled={idx === list.length - 1}
                        onClick={() => moveStep(btn.id, 1)}
                      >
                        →
                      </button>
                      <button
                        type="button"
                        className="dock-mini-btn"
                        aria-label={
                          zone === 'pinned'
                            ? `移出精选 ${btn.label}`
                            : `置顶精选 ${btn.label}`
                        }
                        onClick={() => togglePinned(btn.id)}
                      >
                        {zone === 'pinned' ? '出' : '顶'}
                      </button>
                      <button
                        type="button"
                        className="dock-mini-btn dock-mini-del"
                        aria-label={`删除 ${btn.label}`}
                        onClick={() => removeButton(btn.id)}
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <span
                      className="dock-tile-grip"
                      title="按住拖动排序"
                      onPointerDown={(e) => startPointerDrag(e, btn.id, zone)}
                    >
                      ⋮⋮
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <>
      {/* 平时收起：左侧紧贴边的精选悬浮快捷条（极简收起时不占内容区宽） */}
      <aside
        className={minimal ? 'left-dock left-dock-minimal' : 'left-dock'}
        aria-label="快捷功能栏"
      >
        <button
          type="button"
          className="left-dock-expand-btn"
          aria-expanded={expanded}
          aria-label="展开左侧功能栏"
          title="展开全部快捷按钮与拖动编排"
          onClick={() => setExpanded(true)}
        >
          <span>»</span>
          {minimal && <span className="left-dock-tab-word">快捷</span>}
        </button>

        {!minimal && (
          <div className="left-dock-pinned-list">
            {pinnedButtons.map((btn) => {
              const active = isButtonActive(btn);
              const highlighted = isButtonHighlighted(btn);
              const itemCount = getItemCount(btn);
              const disabled = itemCount !== null && itemCount <= 0;
              const isSearch =
                btn.action.kind === 'builtin' && btn.action.target === 'search';

              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={disabled}
                  title={btn.label}
                  aria-label={isSearch ? '搜寻四周' : btn.label}
                  aria-pressed={active || undefined}
                  className={`left-dock-btn quick-btn-${btn.color}${
                    active ? ' left-dock-btn-active' : ''
                  }${highlighted ? ' onboarding-pulse' : ''}`}
                  onClick={() => onTriggerButton(btn)}
                >
                  <span className="left-dock-text">{getShortDockLabel(btn)}</span>
                  {itemCount !== null && (
                    <span className="left-dock-count">×{itemCount}</span>
                  )}
                  {isSearch && searchable && (
                    <span className="side-rail-dot" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          className="left-dock-min-btn"
          aria-label={minimal ? '显示精选快捷栏' : '收窄快捷栏'}
          title={minimal ? '显示精选按钮' : '极简折叠，让出全部屏幕'}
          onClick={() =>
            onUpdateConfig({ ...config, collapsedMinimal: !minimal })
          }
        >
          {minimal ? '显' : '缩'}
        </button>
      </aside>

      {/* 展开态：直接覆在主游戏画面左上方的悬浮抽屉，不挤占正文排版 */}
      {expanded && (
        <div className="left-overlay-layer">
          <div
            className="left-overlay-scrim"
            aria-hidden="true"
            onClick={() => {
              setEditMode(false);
              setExpanded(false);
            }}
          />
          <section
            className="left-overlay-panel"
            role="region"
            aria-label="左侧展开面板"
          >
            <header className="left-overlay-head">
              <div className="left-overlay-title-row">
                <strong className="left-overlay-title">快捷功能台</strong>
                <button
                  type="button"
                  aria-pressed={editMode}
                  className={
                    editMode ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                  }
                  onClick={() => setEditMode((v) => !v)}
                >
                  {editMode ? '完成拖动' : '拖动编排'}
                </button>
              </div>
              <button
                type="button"
                className="btn btn-xs"
                aria-label="收起左侧功能栏"
                onClick={() => {
                  setEditMode(false);
                  setExpanded(false);
                }}
              >
                收起 «
              </button>
            </header>

            {editMode && (
              <p className="left-overlay-tip">
                像手机桌面一样按住按钮拖动排序，或点击底部「顶/出」调整是否留在平时精选栏。
              </p>
            )}

            <div className="left-overlay-scroll">
              {renderExpandedGroup(
                '收起时精选（高频）',
                'pinned',
                pinnedButtons,
                '可将下方常用功能拖入或点「顶」加入精选。',
              )}

              {renderExpandedGroup(
                '更多功能与自定义',
                'unpinned',
                unpinnedButtons,
                '暂无折叠功能；点击底部「+ 自定义按钮」可随时添加。',
              )}
            </div>

            <footer className="left-overlay-footer">
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setExpanded(false);
                  onOpenEditor();
                }}
              >
                + 自定义按钮
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setExpanded(false);
                  onOpenDocs();
                }}
              >
                指令手册
              </button>
              <button
                type="button"
                className="btn btn-xs"
                onClick={onResetConfig}
              >
                恢复默认
              </button>
            </footer>
          </section>
        </div>
      )}
    </>
  );
}
