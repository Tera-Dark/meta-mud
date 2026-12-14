import { useEffect, type ReactNode } from 'react';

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

/**
 * 元MUD 统一模态弹窗壳：支持遮罩点击、Escape 关闭与一致的卷轴顶栏层级。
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
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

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
      <div className={className ? `modal-sheet ${className}` : 'modal-sheet'}>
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
