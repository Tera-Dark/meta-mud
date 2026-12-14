import { useState } from 'react';
import type { WorldBundle } from '@mud/engine-core';
import type {
  QuickBarConfig,
  QuickBarPosition,
  QuickButtonAction,
  QuickButtonColor,
  QuickButtonDef,
} from '../persistence/quickBarStore';
import type { ScriptPreset } from '../persistence/scriptStore';

export interface QuickBarEditorProps {
  bundle: WorldBundle;
  config: QuickBarConfig;
  scripts: readonly ScriptPreset[];
  onChange(next: QuickBarConfig): void;
  onReset(): void;
  onClose(): void;
}

const POSITION_OPTIONS: readonly { id: QuickBarPosition; label: string }[] = [
  { id: 'bottom', label: '日志上方（横排）' },
  { id: 'rail', label: '右侧贴边栏' },
  { id: 'hidden', label: '暂时隐藏' },
];

const BUILTIN_PRESETS: readonly {
  target: 'search' | 'look' | 'map' | 'quests' | 'clues' | 'scripts';
  label: string;
  color: QuickButtonColor;
}[] = [
  { target: 'search', label: '搜寻', color: 'accent' },
  { target: 'look', label: '环顾', color: 'ink' },
  { target: 'map', label: '全图', color: 'gold' },
  { target: 'quests', label: '任务', color: 'ink' },
  { target: 'clues', label: '线索', color: 'ink' },
  { target: 'scripts', label: '脚本', color: 'ink' },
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
  onClose,
}: QuickBarEditorProps) {
  const [cmdLabel, setCmdLabel] = useState('');
  const [cmdText, setCmdText] = useState('');
  const [cmdColor, setCmdColor] = useState<QuickButtonColor>('ink');
  const [error, setError] = useState<string | null>(null);

  const usableItems = Object.values(bundle.items).filter(
    (def) => def.use && def.use.length > 0,
  );

  function setPosition(position: QuickBarPosition) {
    onChange({ ...config, position });
  }

  function moveButton(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= config.buttons.length) {
      return;
    }
    const next = [...config.buttons];
    const [picked] = next.splice(index, 1);
    next.splice(nextIdx, 0, picked!);
    onChange({ ...config, buttons: next });
  }

  function removeButton(id: string) {
    onChange({
      ...config,
      buttons: config.buttons.filter((b) => b.id !== id),
    });
  }

  function addButton(def: QuickButtonDef) {
    setError(null);
    onChange({
      ...config,
      buttons: [...config.buttons, def],
    });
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
      color: cmdColor,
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
          <strong className="modal-title">编排快捷预设按钮</strong>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            完成
          </button>
        </div>

        <div className="modal-body">
          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">摆放位置</h3>
            <div className="prop-actions-row" role="group" aria-label="快捷栏摆放位置">
              {POSITION_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={config.position === opt.id}
                  className={
                    config.position === opt.id
                      ? 'btn btn-sm btn-primary'
                      : 'btn btn-sm'
                  }
                  onClick={() => setPosition(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </section>

          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">
              当前已摆放（{config.buttons.length}）
            </h3>
            {config.buttons.length === 0 ? (
              <p className="empty-hint">暂未摆放快捷按钮，可从下方一键添加。</p>
            ) : (
              <ul className="quick-editor-list">
                {config.buttons.map((btn, idx) => (
                  <li key={btn.id} className="quick-editor-item">
                    <div className="entity-card-title">
                      <span className={`quick-btn quick-btn-${btn.color}`}>
                        {btn.label}
                      </span>
                      <span className="clue-category-tag">
                        {actionLabel(btn.action)}
                      </span>
                    </div>
                    <div className="prop-actions-row">
                      <button
                        type="button"
                        className="btn btn-xs"
                        disabled={idx === 0}
                        aria-label={`上移 ${btn.label}`}
                        onClick={() => moveButton(idx, -1)}
                      >
                        上移
                      </button>
                      <button
                        type="button"
                        className="btn btn-xs"
                        disabled={idx === config.buttons.length - 1}
                        aria-label={`下移 ${btn.label}`}
                        onClick={() => moveButton(idx, 1)}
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
                ))}
              </ul>
            )}
          </section>

          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">一键添加常用功能</h3>
            <div className="prop-actions-row">
              {BUILTIN_PRESETS.map((item) => (
                <button
                  key={item.target}
                  type="button"
                  className="btn btn-sm"
                  onClick={() =>
                    addButton({
                      id: makeId(`qb-${item.target}`),
                      label: item.label,
                      color: item.color,
                      action: { kind: 'builtin', target: item.target },
                    })
                  }
                >
                  ＋ {item.label}
                </button>
              ))}
            </div>
          </section>

          {usableItems.length > 0 && (
            <section className="quick-editor-section">
              <h3 className="quick-editor-heading">一键添加行囊常用物品</h3>
              <div className="prop-actions-row">
                {usableItems.map((def) => (
                  <button
                    key={def.id}
                    type="button"
                    className="btn btn-sm"
                    onClick={() =>
                      addButton({
                        id: makeId('qb-item'),
                        label: def.name,
                        color: 'jade',
                        action: { kind: 'item', itemId: def.id },
                      })
                    }
                  >
                    ＋ {def.name}
                  </button>
                ))}
              </div>
            </section>
          )}

          {scripts.length > 0 && (
            <section className="quick-editor-section">
              <h3 className="quick-editor-heading">一键固定脚本预设</h3>
              <div className="prop-actions-row">
                {scripts.map((script) => {
                  const pinned = hasScriptButton(script.id);
                  return (
                    <button
                      key={script.id}
                      type="button"
                      className="btn btn-sm"
                      onClick={() =>
                        addButton({
                          id: makeId('qb-script'),
                          label: script.name,
                          color: 'gold',
                          action: { kind: 'script', scriptId: script.id },
                        })
                      }
                    >
                      {pinned ? `再添 ${script.name}` : `＋ ${script.name}`}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section className="quick-editor-section">
            <h3 className="quick-editor-heading">自定义单条指令按钮</h3>
            <form className="script-editor-form" onSubmit={handleAddCommand}>
              <div className="quick-cmd-fields">
                <input
                  type="text"
                  className="prop-code-input"
                  aria-label="按钮名称"
                  placeholder="短名（如：看碑）"
                  value={cmdLabel}
                  onChange={(e) => setCmdLabel(e.target.value)}
                />
                <input
                  type="text"
                  className="prop-code-input"
                  aria-label="绑定指令"
                  placeholder="指令（如：查看 青石古碑）"
                  value={cmdText}
                  onChange={(e) => setCmdText(e.target.value)}
                />
              </div>
              <div className="prop-actions-row">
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
                <button type="submit" className="btn btn-xs btn-primary">
                  添加按钮
                </button>
              </div>
              {error && <p className="command-error">{error}</p>}
            </form>
          </section>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-sm" onClick={onReset}>
            恢复默认
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
