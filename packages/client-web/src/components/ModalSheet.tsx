import { useEffect, useRef, type ReactNode } from 'react';

export interface ModalSheetProps {
  ariaLabel: string;
  title: ReactNode;
  badge?: string;
  headerExtra?: ReactNode;
  closeLabel?: string;
  className?: string;
  bodyClassName?: string;
  onClose(): void;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  ).filter((el) => el.getAttribute('aria-hidden') !== 'true');
}

/**
 * 元MUD 统一模态弹窗壳：支持遮罩点击、Escape 关闭、Tab 焦点陷阱、关闭后焦点还原与一致的卷轴顶栏层级。
 */
export function ModalSheet({
  ariaLabel,
  title,
  badge,
  headerExtra,
  closeLabel = '关闭',
  className,
  bodyClassName,
  onClose,
  children,
}: ModalSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousActive =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    const sheet = sheetRef.current;

    if (sheet) {
      const focusables = getFocusableElements(sheet);
      const firstTarget = focusables[0] ?? sheet;
      firstTarget.focus();
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && sheet) {
        const focusables = getFocusableElements(sheet);
        if (focusables.length === 0) {
          e.preventDefault();
          sheet.focus();
          return;
        }
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        const active = document.activeElement;
        if (e.shiftKey) {
          if (active === first || !sheet.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else if (active === last || !sheet.contains(active)) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (previousActive && previousActive.isConnected) {
        previousActive.focus();
      }
    };
  }, []);

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={sheetRef}
        tabIndex={-1}
        className={className ? `modal-sheet ${className}` : 'modal-sheet'}
      >
        <header className="modal-header">
          <div className="modal-title-wrap">
            {badge && <span className="modal-kind-badge">{badge}</span>}
            <strong className="modal-title">{title}</strong>
            {headerExtra}
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            {closeLabel}
          </button>
        </header>
        <div
          className={
            bodyClassName ? `modal-body ${bodyClassName}` : 'modal-body'
          }
        >
          {children}
        </div>
      </div>
    </div>
  );
}
