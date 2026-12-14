import { useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import {
  type QuickBarConfig,
  type QuickButtonAction,
  type QuickButtonColor,
  type QuickButtonDef,
  reorderQuickButtons,
} from '../persistence/quickBarStore';
import type { ScriptPreset } from '../persistence/scriptStore';

export interface QuickBarEditorProps {
  bundle: WorldBundle;
  config: QuickBarConfig;
  scripts: readonly ScriptPreset[];
  onChange(next: QuickBarConfig): void;
  onReset(): void;
  onOpenDocs?(): void;
  onClose(): void;
}

const BUILTIN_PRESETS: readonly {
  target:
    | 'search'
    | 'look'
    | 'map'
    | 'docs'
    | 'skills'
    | 'quests'
    | 'clues'
    | 'scripts';
  label: string;
  color: QuickButtonColor;
}[] = [
  { target: 'map', label: '全图', color: 'gold' },
  { target: 'search', label: '搜寻', color: 'accent' },
  { target: 'look', label: '环顾', color: 'ink' },
  { target: 'scripts', label: '脚本', color: 'ink' },
  { target: 'docs', label: '指令手册', color: 'gold' },
  { target: 'skills', label: '武学', color: 'accent' },
  { target: 'quests', label: '任务', color: 'ink' },
  { target: 'clues', label: '线索', color: 'ink' },
];

const COLOR_OPTIONS: readonly { id: QuickButtonColor; label: string }[] = [
  { id: 'ink', label: '水墨' },
  { id: 'accent', label: '朱砂' },
  { id: 'jade', label: '青玉' },
  { id: 'gold', label: '鎏金' },
];

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function actionLabel(action: QuickButtonAction): string {
  switch (action.kind) {
    case 'builtin':
      return '功能';
    case 'item':
      return '物品';
    case 'script':
      return '脚本';
    case 'command':
      return '指令';
  }
}

export function QuickBarEditor({
  bundle,
  config,
  scripts,
  onChange,
  onReset,
  onOpenDocs,
  onClose,
}: QuickBarEditorProps) {
  const [cmdLabel, setCmdLabel] = useState('');
  const [cmdText, setCmdText] = useState('');
  const [cmdColor, setCmdColor] = useState<QuickButtonColor>('ink');
  const [pinOnCreate, setPinOnCreate] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const usableItems = Object.values(bundle.items).filter(
    (def) => def.use && def.use.length > 0,
  );

  function addButton(def: QuickButtonDef) {
    setError(null);
    const nextButtons = reorderQuickButtons(
      [...config.buttons, def],
      def.id,
      { targetPinned: def.pinned !== false },
    );
    onChange({
      ...config,
      buttons: nextButtons,
    });
  }

  function removeButton(id: string) {
    onChange({
      ...config,
      buttons: config.buttons.filter((b) => b.id !== id),
    });
  }

  function togglePinned(btn: QuickButtonDef) {
    const next = reorderQuickButtons(config.buttons, btn.id, {
      targetPinned: btn.pinned === false,
    });
    onChange({ ...config, buttons: next });
  }

  function moveButton(btn: QuickButtonDef, delta: -1 | 1) {
    const sameGroup = config.buttons.filter(
      (b) => (b.pinned !== false) === (btn.pinned !== false),
    );
    const idx = sameGroup.findIndex((b) => b.id === btn.id);
    const neighbor = sameGroup[idx + delta];
    if (!neighbor) return;
    const next = reorderQuickButtons(config.buttons, btn.id, {
      targetId: neighbor.id,
      targetPinned: btn.pinned !== false,
      insertAfter: delta > 0,
    });
    onChange({ ...config, buttons: next });
  }

  function hasScriptButton(scriptId: string): boolean {
    return config.buttons.some(
      (b) => b.action.kind === 'script' && b.action.scriptId === scriptId,
    );
  }

  function handleAddCommand(e: React.FormEvent) {
    e.preventDefault();
    const label = cmdLabel.trim();
    const command = cmdText.trim();
    if (!label || !command) {
      setError('请填写按钮短名称与要执行的指令。');
      return;
    }
    addButton({
      id: makeId('qb-cmd'),
      label,
      shortLabel: label.slice(0, 2),
      color: cmdColor,
      pinned: pinOnCreate,
      action: { kind: 'command', command },
    });
    setCmdLabel('');
    setCmdText('');
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="编排快捷按钮"
    >
      <div className="modal-sheet quick-editor-modal">
        <div className="modal-header">
          <strong className="modal-title">自定义快捷按钮</strong>
          <div className="prop-actions-row">
            {onOpenDocs && (
              <button type="button" className="btn btn-sm" onClick={onOpenDocs}>
                查指令手册
              </button>
            )}
            <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
              完成
            </button>
          </div>
        </div>

        <div className="modal-body">
          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">添加自定义指令按钮</h3>
            <form className="script-editor-form" onSubmit={handleAddCommand}>
              <div className="quick-cmd-row">
                <input
                  type="text"
                  className="text-input"
                  aria-label="快捷按钮名称"
                  placeholder="名称（如：练剑、打坐、买酒）"
                  value={cmdLabel}
                  onChange={(e) => setCmdLabel(e.target.value)}
                />
                <input
                  type="text"
                  className="text-input"
                  aria-label="快捷按钮指令"
                  placeholder="指令（如：演练 松风剑法）"
                  value={cmdText}
                  onChange={(e) => setCmdText(e.target.value)}
                />
              </div>

              <div className="quick-cmd-meta-row">
                <div className="prop-actions-row">
                  <span className="scene-row-label">底色：</span>
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={
                        cmdColor === c.id ? 'btn btn-xs btn-primary' : 'btn btn-xs'
                      }
                      onClick={() => setCmdColor(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <label className="quick-pin-check">
                  <input
                    type="checkbox"
                    checked={pinOnCreate}
                    onChange={(e) => setPinOnCreate(e.target.checked)}
                  />
                  <span>常驻左侧精选栏</span>
                </label>

                <button type="submit" className="btn btn-sm btn-primary">
                  添加按钮
                </button>
              </div>
            </form>
            {error && <p className="command-error">{error}</p>}
          </section>

          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">
              已配置按钮（{config.buttons.length}）
            </h3>
            {config.buttons.length === 0 ? (
              <p className="empty-hint">暂未摆放快捷按钮，可从下方一键添加。</p>
            ) : (
              <ul className="quick-editor-list">
                {config.buttons.map((btn) => {
                  const isPinned = btn.pinned !== false;
                  return (
                    <li key={btn.id} className="quick-editor-item">
                      <div className="quick-editor-item-info">
                        <span className={`quick-dot quick-btn-${btn.color}`} />
                        <strong>{btn.label}</strong>
                        <span className="clue-category-tag">
                          {actionLabel(btn.action)}
                        </span>
                        <span className="clue-category-tag">
                          {isPinned ? '精选' : '展开内'}
                        </span>
                      </div>
                      <div className="prop-actions-row">
                        <button
                          type="button"
                          className="btn btn-xs"
                          aria-label={isPinned ? `移出精选 ${btn.label}` : `置顶精选 ${btn.label}`}
                          onClick={() => togglePinned(btn)}
                        >
                          {isPinned ? '移出精选' : '置顶精选'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          aria-label={`上移 ${btn.label}`}
                          onClick={() => moveButton(btn, -1)}
                        >
                          上移
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs"
                          aria-label={`下移 ${btn.label}`}
                          onClick={() => moveButton(btn, 1)}
                        >
                          下移
                        </button>
                        <button
                          type="button"
                          className="btn btn-xs btn-danger"
                          aria-label={`移除 ${btn.label}`}
                          onClick={() => removeButton(btn.id)}
                        >
                          移除
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">快速添加常用功能 / 物品 / 脚本</h3>
            <div className="quick-preset-pool">
              {BUILTIN_PRESETS.map((preset) => (
                <button
                  key={preset.target}
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    addButton({
                      id: makeId(`qb-builtin-${preset.target}`),
                      label: preset.label,
                      shortLabel: preset.label.slice(0, 2),
                      color: preset.color,
                      pinned: true,
                      action: { kind: 'builtin', target: preset.target },
                    })
                  }
                >
                  + {preset.label}
                </button>
              ))}
              {usableItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    addButton({
                      id: makeId(`qb-item-${item.id}`),
                      label: item.name,
                      shortLabel: item.name.slice(0, 2),
                      color: 'jade',
                      pinned: true,
                      action: { kind: 'item', itemId: item.id },
                    })
                  }
                >
                  + {item.name}
                </button>
              ))}
              {scripts.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={hasScriptButton(s.id)}
                  className="btn btn-xs"
                  onClick={() =>
                    addButton({
                      id: makeId(`qb-script-${s.id}`),
                      label: s.name,
                      shortLabel: s.name.slice(0, 2),
                      color: 'gold',
                      pinned: true,
                      action: { kind: 'script', scriptId: s.id },
                    })
                  }
                >
                  + 脚本：{s.name}
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-sm" onClick={onReset}>
            恢复默认预设
          </button>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={onClose}
          >
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
