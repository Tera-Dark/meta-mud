import { useState } from 'react';
import {
  type ScriptPreset,
  getBuiltinScripts,
  loadCustomScripts,
  saveCustomScripts,
} from '../persistence/scriptStore';
import { CommandBar } from './CommandBar';

export interface ScriptRunResult {
  ok: boolean;
  message: string;
}

export interface ScriptDrawerProps {
  worldId: string;
  debugEnabled: boolean;
  pinnedScriptIds?: ReadonlySet<string>;
  onTogglePin?(preset: ScriptPreset): void;
  onScriptsChanged?(): void;
  onOpenDocs?(): void;
  onClose(): void;
  onExecuteCommand(input: string): string | null;
  onRunScript(preset: ScriptPreset): ScriptRunResult;
}

type DrawerTab = 'presets' | 'single';

export function ScriptDrawer({
  worldId,
  debugEnabled,
  pinnedScriptIds,
  onTogglePin,
  onScriptsChanged,
  onOpenDocs,
  onClose,
  onExecuteCommand,
  onRunScript,
}: ScriptDrawerProps) {
  const [tab, setTab] = useState<DrawerTab>('presets');
  const [customScripts, setCustomScripts] = useState<ScriptPreset[]>(() =>
    loadCustomScripts(worldId),
  );
  const [showEditor, setShowEditor] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCommands, setDraftCommands] = useState('');
  const [feedback, setFeedback] = useState<ScriptRunResult | null>(null);

  const builtins = getBuiltinScripts(worldId);
  const allPresets = [...builtins, ...customScripts];

  function openCreateForm() {
    setEditingId(null);
    setDraftName('');
    setDraftCommands('');
    setShowEditor(true);
    setFeedback(null);
  }

  function openEditForm(preset: ScriptPreset) {
    setEditingId(preset.builtin ? null : preset.id);
    setDraftName(preset.builtin ? `${preset.name} 副本` : preset.name);
    setDraftCommands(preset.commands);
    setShowEditor(true);
    setFeedback(null);
  }

  function handleSaveScript(e: React.FormEvent) {
    e.preventDefault();
    const name = draftName.trim();
    const commands = draftCommands.trim();
    if (!name || !commands) {
      setFeedback({ ok: false, message: '请填写脚本名称与至少一条指令。' });
      return;
    }

    let next: ScriptPreset[];
    if (editingId) {
      next = customScripts.map((s) =>
        s.id === editingId ? { ...s, name, commands } : s,
      );
    } else {
      const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      next = [...customScripts, { id, name, commands }];
    }

    setCustomScripts(next);
    saveCustomScripts(worldId, next);
    onScriptsChanged?.();
    setShowEditor(false);
    setEditingId(null);
    setFeedback({ ok: true, message: `已保存脚本「${name}」。` });
  }

  function handleDeleteScript(preset: ScriptPreset) {
    const next = customScripts.filter((s) => s.id !== preset.id);
    setCustomScripts(next);
    saveCustomScripts(worldId, next);
    onScriptsChanged?.();
    setFeedback({ ok: true, message: `已删除脚本「${preset.name}」。` });
  }

  function handleRun(preset: ScriptPreset) {
    const res = onRunScript(preset);
    setFeedback(res);
  }

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="指令与脚本预设">
      <div className="modal-sheet script-drawer">
        <div className="modal-header">
          <strong className="modal-title">指令与脚本</strong>
          <div className="prop-actions-row">
            {onOpenDocs && (
              <button type="button" className="btn btn-sm" onClick={onOpenDocs}>
                指令手册
              </button>
            )}
            <button type="button" className="btn btn-sm" onClick={onClose}>
              关闭
            </button>
          </div>
        </div>

        <div className="drawer-subtabs" role="tablist" aria-label="高级交互模式">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'presets'}
            className={tab === 'presets' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
            onClick={() => setTab('presets')}
          >
            脚本预设
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'single'}
            className={tab === 'single' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
            onClick={() => setTab('single')}
          >
            单条指令
          </button>
        </div>

        <div className="modal-body">
          {tab === 'presets' && (
            <div className="script-presets-pane">
              <div className="script-toolbar">
                <span className="entity-card-hint">
                  按行顺序依次执行多条经典 MUD 指令（支持 # 注释）。
                </span>
                {!showEditor && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={openCreateForm}
                  >
                    新建脚本
                  </button>
                )}
              </div>

              {showEditor && (
                <form className="script-editor-form" onSubmit={handleSaveScript}>
                  <label className="script-field">
                    <span className="scene-row-label">脚本名称</span>
                    <input
                      type="text"
                      className="text-input"
                      aria-label="脚本名称"
                      placeholder="例如：广场探秘"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                    />
                  </label>
                  <label className="script-field">
                    <span className="scene-row-label">指令序列（每行一条）</span>
                    <textarea
                      className="script-textarea"
                      aria-label="指令序列"
                      rows={4}
                      placeholder={'例如：\n看\n搜\n北\n谈 店小二'}
                      value={draftCommands}
                      onChange={(e) => setDraftCommands(e.target.value)}
                    />
                  </label>
                  <div className="prop-actions-row">
                    <button type="submit" className="btn btn-sm btn-primary">
                      保存脚本
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setShowEditor(false)}
                    >
                      取消
                    </button>
                  </div>
                </form>
              )}

              <ul className="script-list">
                {allPresets.map((preset) => (
                  <li key={preset.id} className="script-card">
                    <div className="script-card-head">
                      <div className="entity-card-title">
                        <strong className="prop-card-name">{preset.name}</strong>
                        {preset.builtin && (
                          <span className="clue-category-tag">预设</span>
                        )}
                      </div>
                      <div className="prop-actions-row">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => handleRun(preset)}
                        >
                          运行
                        </button>
                        {onTogglePin && (
                          <button
                            type="button"
                            className={
                              pinnedScriptIds?.has(preset.id)
                                ? 'btn btn-sm btn-primary'
                                : 'btn btn-sm'
                            }
                            onClick={() => onTogglePin(preset)}
                          >
                            {pinnedScriptIds?.has(preset.id)
                              ? '已固定'
                              : '固定到快捷栏'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => openEditForm(preset)}
                        >
                          编辑
                        </button>
                        {!preset.builtin && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => handleDeleteScript(preset)}
                          >
                            删除
                          </button>
                        )}
                      </div>
                    </div>
                    <pre className="script-preview">{preset.commands}</pre>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {tab === 'single' && (
            <div className="script-single-pane">
              <p className="entity-card-desc">
                {debugEnabled
                  ? '调试模式已开启，可使用 goto / give / setflag 调试指令。'
                  : '普通模式，如需调试指令可前往「系统」页开启调试模式。'}
              </p>
              <CommandBar debug={debugEnabled} onExecute={onExecuteCommand} />
              <div className="prop-actions-row">
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const err = onExecuteCommand('看');
                    setFeedback(
                      err
                        ? { ok: false, message: err }
                        : { ok: true, message: '已执行「看」。' },
                    );
                  }}
                >
                  快捷：看
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    const err = onExecuteCommand('搜寻');
                    setFeedback(
                      err
                        ? { ok: false, message: err }
                        : { ok: true, message: '已执行「搜寻」。' },
                    );
                  }}
                >
                  快捷：搜寻
                </button>
              </div>
            </div>
          )}

          {feedback && (
            <p
              className={feedback.ok ? 'system-notice' : 'command-error'}
              role="status"
            >
              {feedback.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
