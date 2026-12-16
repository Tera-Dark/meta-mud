import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { OnboardingHighlight, PlayerInventoryView } from '@mud/engine-core';
import {
  type QuickBarConfig,
  type QuickButtonColor,
  type QuickButtonDef,
  getShortDockLabel,
  reorderQuickButtons,
} from '../persistence/quickBarStore';

export interface LeftOverlayDockProps {
  config: QuickBarConfig;
  mapOpen: boolean;
  dungeonOpen?: boolean;
  idleOpen?: boolean;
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
  label: string;
  color: QuickButtonColor;
  itemCount: number | null;
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  active: boolean;
  previewButtons: QuickButtonDef[];
  hoverZone: 'pinned' | 'unpinned' | null;
}

function sameButtonOrder(
  a: readonly QuickButtonDef[],
  b: readonly QuickButtonDef[],
): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.id !== b[i]!.id || (a[i]!.pinned !== false) !== (b[i]!.pinned !== false)) {
      return false;
    }
  }
  return true;
}

export function LeftOverlayDock({
  config,
  mapOpen,
  dungeonOpen = false,
  idleOpen = false,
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
  const tileRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const minimal = config.collapsedMinimal === true;
  const displayedButtons = dragState?.active
    ? dragState.previewButtons
    : config.buttons;

  const collapsedPinnedButtons = config.buttons.filter((b) => b.pinned !== false);
  const pinnedButtons = displayedButtons.filter((b) => b.pinned !== false);
  const unpinnedButtons = displayedButtons.filter((b) => b.pinned === false);

  const countMap = new Map<string, number>();
  for (const stack of inventory) {
    countMap.set(stack.item, stack.count);
  }

  function snapshotTileRects() {
    const map = new Map<string, DOMRect>();
    for (const [id, el] of tileRefs.current.entries()) {
      if (el && typeof el.getBoundingClientRect === 'function') {
        map.set(id, el.getBoundingClientRect());
      }
    }
    prevRectsRef.current = map;
  }

  // FLIP 实时挤位动画：当预览顺序改变时，将其余瓷砖从旧位置平滑滑移至新位置
  useLayoutEffect(() => {
    const prevRects = prevRectsRef.current;
    if (prevRects.size === 0) return;
    prevRectsRef.current = new Map();

    const activeDragId = dragRef.current?.id;
    for (const [id, el] of tileRefs.current.entries()) {
      if (!el || id === activeDragId) continue;
      const oldRect = prevRects.get(id);
      if (!oldRect) continue;
      const newRect = el.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;

      el.style.transition = 'none';
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
      void el.offsetWidth;
      window.requestAnimationFrame(() => {
        el.style.transition = 'transform 220ms cubic-bezier(0.2, 0.85, 0.3, 1)';
        el.style.transform = '';
      });
    }
  }, [displayedButtons]);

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

      let targetId: string | undefined;
      let insertAfter = false;
      let hoverZone = current.hoverZone;
      let nextPreview = current.previewButtons;

      if (movedEnough && typeof document.elementsFromPoint === 'function') {
        const hitElements = document.elementsFromPoint(e.clientX, e.clientY);
        const tileEl = hitElements.find(
          (el) =>
            el instanceof HTMLElement &&
            el.dataset.btnId &&
            el.dataset.btnId !== current.id,
        ) as HTMLElement | undefined;
        const zoneEl = hitElements.find(
          (el) => el instanceof HTMLElement && el.dataset.dropZone,
        ) as HTMLElement | undefined;

        const rawZone = zoneEl?.dataset.dropZone;
        if (rawZone === 'pinned' || rawZone === 'unpinned') {
          hoverZone = rawZone;
        }

        if (tileEl?.dataset.btnId) {
          targetId = tileEl.dataset.btnId;
          const tileRect = tileEl.getBoundingClientRect();
          insertAfter = e.clientX > tileRect.left + tileRect.width / 2;
          const targetObj = current.previewButtons.find(
            (b) => b.id === targetId,
          );
          if (targetObj) {
            hoverZone = targetObj.pinned !== false ? 'pinned' : 'unpinned';
          }
        }

        if (hoverZone) {
          const candidate = reorderQuickButtons(
            current.previewButtons,
            current.id,
            {
              targetId,
              targetPinned: hoverZone === 'pinned',
              insertAfter,
            },
          );
          if (!sameButtonOrder(candidate, current.previewButtons)) {
            snapshotTileRects();
            nextPreview = candidate;
          }
        }
      }

      const next: DragState = {
        ...current,
        active: movedEnough,
        pointerX: e.clientX,
        pointerY: e.clientY,
        hoverZone,
        previewButtons: nextPreview,
      };
      dragRef.current = next;
      setDragState(next);
    }

    function handlePointerUp() {
      const current = dragRef.current;
      dragRef.current = null;
      setDragState(null);

      if (current && current.active) {
        const latestConfig = configRef.current;
        if (!sameButtonOrder(current.previewButtons, latestConfig.buttons)) {
          onUpdateConfig({
            ...latestConfig,
            buttons: current.previewButtons,
          });
        }
      }

      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 40);
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        dragRef.current = null;
        prevRectsRef.current = new Map();
        setDragState(null);
      }
    }

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [Boolean(dragState), onUpdateConfig]);

  function startPointerDrag(
    e: React.PointerEvent<HTMLElement>,
    btn: QuickButtonDef,
    zone: 'pinned' | 'unpinned',
  ) {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement).closest('[data-no-drag="true"]')) return;

    const tileEl = tileRefs.current.get(btn.id);
    const rect = tileEl?.getBoundingClientRect();
    const width = rect?.width ?? 78;
    const height = rect?.height ?? 56;
    const offsetX = rect ? e.clientX - rect.left : width / 2;
    const offsetY = rect ? e.clientY - rect.top : height / 2;

    const initial: DragState = {
      id: btn.id,
      label: btn.label,
      color: btn.color,
      itemCount:
        btn.action.kind === 'item'
          ? (countMap.get(btn.action.itemId) ?? 0)
          : null,
      startX: e.clientX,
      startY: e.clientY,
      pointerX: e.clientX,
      pointerY: e.clientY,
      offsetX,
      offsetY,
      width,
      height,
      active: false,
      previewButtons: configRef.current.buttons.slice(),
      hoverZone: zone,
    };
    dragRef.current = initial;
    setDragState(initial);
  }

  function isButtonActive(btn: QuickButtonDef): boolean {
    if (btn.action.kind !== 'builtin') return false;
    if (btn.action.target === 'map') return mapOpen;
    if (btn.action.target === 'dungeon') return dungeonOpen;
    if (btn.action.target === 'idle') return idleOpen;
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
      (highlightTarget === 'scripts' && btn.action.target === 'scripts') ||
      (highlightTarget === 'skills' && btn.action.target === 'skills')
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
    snapshotTileRects();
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
    snapshotTileRects();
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
    const zoneHot = dragState?.active && dragState.hoverZone === zone;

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
              const isDraggedPlaceholder =
                dragState?.active && dragState.id === btn.id;
              const isSearch =
                btn.action.kind === 'builtin' && btn.action.target === 'search';

              return (
                <div
                  key={btn.id}
                  ref={(el) => {
                    if (el) {
                      tileRefs.current.set(btn.id, el);
                    } else {
                      tileRefs.current.delete(btn.id);
                    }
                  }}
                  data-btn-id={btn.id}
                  className={
                    isDraggedPlaceholder
                      ? 'dock-tile dock-tile-placeholder'
                      : `dock-tile quick-btn-${btn.color}${
                          editMode ? ' dock-tile-editing' : ''
                        }`
                  }
                  onPointerDown={
                    editMode
                      ? (e) => startPointerDrag(e, btn, zone)
                      : undefined
                  }
                >
                  {isDraggedPlaceholder ? (
                    <div className="dock-tile-placeholder-inner" aria-hidden="true">
                      <span>放置</span>
                    </div>
                  ) : (
                    <>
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
                          onPointerDown={(e) => startPointerDrag(e, btn, zone)}
                        >
                          ⋮⋮
                        </span>
                      )}
                    </>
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
            {collapsedPinnedButtons.map((btn) => {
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
                像手机桌面一样按住按钮拖动，其余按钮会实时让位预览；松手即保存。
              </p>
            )}

            <div className="left-overlay-scroll">
              {renderExpandedGroup(
                '收起时精选（高频）',
                'pinned',
                pinnedButtons,
                '可将下方常用功能直接拖入此区作为精选。',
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

          {dragState?.active && (
            <div
              className={`dock-drag-ghost quick-btn-${dragState.color}`}
              aria-hidden="true"
              style={{
                left: dragState.pointerX - dragState.offsetX,
                top: dragState.pointerY - dragState.offsetY,
                width: dragState.width,
                height: dragState.height,
              }}
            >
              <span className="dock-tile-label">{dragState.label}</span>
              {dragState.itemCount !== null && (
                <span className="dock-tile-sub">余 {dragState.itemCount}</span>
              )}
            </div>
          )}
        </div>
      )}
    </>
  );
}
