import { type ChangeEvent, useState } from 'react';
import { type GameState, loadSave } from '@mud/engine-core';
import type { GameSession } from '../game/GameSession';

export interface SystemMenuProps {
  session: GameSession;
  onImportState(state: GameState): Promise<void> | void;
  onBackToTitle(): Promise<void> | void;
  onClose(): void;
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

export function SystemMenu({
  session,
  onImportState,
  onBackToTitle,
  onClose,
}: SystemMenuProps) {
  const [error, setError] = useState<string | null>(null);
  const [pendingImport, setPendingImport] = useState<{
    state: GameState;
    warnings: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);

  function handleExport() {
    setError(null);
    const json = session.exportSave();
    const filename = `${session.bundle.manifest.name}-存档${session.slot}.json`;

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
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }

    setError(null);
    setPendingImport(null);

    try {
      const text = await readFileAsText(file);
      const loaded = loadSave(text, session.bundle);
      if (loaded.warnings.length > 0) {
        setPendingImport({ state: loaded.state, warnings: loaded.warnings });
        return;
      }
      setBusy(true);
      await onImportState(loaded.state);
      onClose();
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
    try {
      await onImportState(pendingImport.state);
      setPendingImport(null);
      onClose();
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
    <div className="menu-overlay" role="dialog" aria-modal="true" aria-label="系统菜单">
      <div className="menu-panel">
        <div className="menu-header">
          <h2 className="panel-heading">系统菜单</h2>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={onClose}
          >
            继续游戏
          </button>
        </div>

        <div className="menu-actions">
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={handleExport}
          >
            导出存档
          </button>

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

          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={handleExit}
          >
            返回标题
          </button>
        </div>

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
    </div>
  );
}
