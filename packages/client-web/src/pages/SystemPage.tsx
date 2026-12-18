import { type ChangeEvent, useState } from 'react';
import { type GameState, loadSave } from '@mud/engine-core';
import type { GameSessionLike } from '../game/sessionTypes';

export interface SystemPageProps {
  session: GameSessionLike;
  title?: string;
  debugEnabled?: boolean;
  showOnboardingRestart?: boolean;
  onToggleDebug?(enabled: boolean): void;
  onOpenScripts?(): void;
  onOpenQuickEditor?(): void;
  onOpenDocs?(): void;
  onRestartOnboarding?(): void;
  onTestAfterlife?(): void;
  onImportState(state: GameState): Promise<void> | void;
  onBackToTitle(): Promise<void> | void;
}

function readFileAsText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = () => {
      reject(new Error('读取存档文件失败'));
    };
    reader.readAsText(file);
  });
}

export function SystemPage({
  session,
  title = '系统',
  debugEnabled = session.debug,
  showOnboardingRestart = false,
  onToggleDebug,
  onOpenScripts,
  onOpenQuickEditor,
  onOpenDocs,
  onRestartOnboarding,
  onTestAfterlife,
  onImportState,
  onBackToTitle,
}: SystemPageProps) {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    state: GameState;
    warnings: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  const { manifest } = session.bundle;

  async function handleSaveNow() {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await session.saveNow();
      setNotice(
        session.mode === 'remote'
          ? '联机进度已由服务器实时托管保存。'
          : `已保存至存档位 ${session.slot}。`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : '保存存档失败');
    } finally {
      setBusy(false);
    }
  }

  function handleExport() {
    setError(null);
    setNotice(null);
    const json = session.exportSave();
    const filename = `${manifest.name}-存档${session.slot}.json`;

    if (typeof URL.createObjectURL !== 'function') {
      return;
    }

    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setNotice(`已导出 ${filename}。`);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    setError(null);
    setNotice(null);
    setPendingImport(null);
    setBusy(true);

    try {
      const text = await readFileAsText(file);
      const loaded = loadSave(text, session.bundle);
      if (loaded.warnings.length > 0) {
        setPendingImport({ state: loaded.state, warnings: loaded.warnings });
        return;
      }
      await onImportState(loaded.state);
      setNotice('存档已成功导入。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入存档失败');
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmImport() {
    if (!pendingImport) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onImportState(pendingImport.state);
      setPendingImport(null);
      setNotice('存档已成功导入。');
    } catch (err) {
      setError(err instanceof Error ? err.message : '导入存档失败');
    } finally {
      setBusy(false);
    }
  }

  async function handleExit() {
    setBusy(true);
    try {
      await onBackToTitle();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel-scroll" aria-label={title}>
      <div className="panel-section">
        <h2 className="panel-heading">世界卷宗</h2>
        <div className="system-card">
          <div className="system-world-head">
            <strong className="system-world-name">{manifest.name}</strong>
            <span className="system-world-ver">v{manifest.version}</span>
          </div>
          {manifest.description && (
            <p className="entity-card-desc">{manifest.description}</p>
          )}
          <p className="system-slot-meta">
            {session.mode === 'remote' && session.onlineStatus
              ? `当前使用：联机服务器（${session.onlineStatus.username} · 在线 ${session.onlineStatus.onlineCount} 人）`
              : `当前使用：存档位 ${session.slot}`}
          </p>
        </div>
      </div>

      {(onOpenScripts ||
        onOpenQuickEditor ||
        (showOnboardingRestart && onRestartOnboarding) ||
        onToggleDebug) && (
        <div className="panel-section">
          <h2 className="panel-heading">快捷与高级功能</h2>
          <div className="system-toggle-list">
            {(onOpenScripts ||
              onOpenQuickEditor ||
              (showOnboardingRestart && onRestartOnboarding)) && (
              <div className="prop-actions-row">
                {onOpenQuickEditor && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onOpenQuickEditor}
                  >
                    编排快捷按钮
                  </button>
                )}
                {onOpenScripts && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onOpenScripts}
                  >
                    打开指令与脚本预设
                  </button>
                )}
                {onOpenDocs && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onOpenDocs}
                  >
                    查阅指令参考手册
                  </button>
                )}
                {showOnboardingRestart && onRestartOnboarding && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={onRestartOnboarding}
                  >
                    重新开启新手引导
                  </button>
                )}
              </div>
            )}
            {onToggleDebug && (
              <label className="system-toggle-item">
                <input
                  type="checkbox"
                  checked={debugEnabled}
                  onChange={(e) => onToggleDebug(e.target.checked)}
                />
                <span>开启调试模式（允许 goto、give、setflag 指令）</span>
              </label>
            )}
            {debugEnabled && onTestAfterlife && (
              <div className="system-btn-row">
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={onTestAfterlife}
                >
                  模拟陨落（测试地府）
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="panel-section">
        <h2 className="panel-heading">存档与设置</h2>
        <div className="menu-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={handleSaveNow}
          >
            立即存档
          </button>

          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={handleExport}
          >
            导出存档
          </button>

          {session.mode !== 'remote' && (
            <label className="btn menu-upload-label">
              <span>导入存档</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                disabled={busy}
                onChange={handleFileChange}
              />
            </label>
          )}

          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={handleExit}
          >
            返回标题
          </button>
        </div>

        {notice && (
          <p className="system-notice" role="status">
            {notice}
          </p>
        )}

        {error && (
          <p className="menu-error" role="alert">
            {error}
          </p>
        )}

        {pendingImport && (
          <div className="warning-box">
            <p className="warning-title">导入存档提示：</p>
            <ul className="warning-list">
              {pendingImport.warnings.map((warning, idx) => (
                <li key={idx}>{warning}</li>
              ))}
            </ul>
            <div className="warning-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={handleConfirmImport}
              >
                确认导入
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => setPendingImport(null)}
              >
                取消
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
