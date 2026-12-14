import { useState } from 'react';
import type { WorldError, WorldFiles } from '@mud/content-schema';

export interface RawYamlEditorProps {
  files: WorldFiles;
  errors: readonly WorldError[];
  onChange(nextFiles: WorldFiles): void;
}

/**
 * 自由扩展多文件 YAML 源码编辑器：支持新建任意目录/扩展文件与实时双向同步。
 */
export function RawYamlEditor({ files, errors, onChange }: RawYamlEditorProps) {
  const fileNames = Object.keys(files).sort();
  const [selectedFile, setSelectedFile] = useState<string>(
    () => fileNames[0] ?? 'world.yaml',
  );
  const [newPath, setNewPath] = useState('');

  const activeFile = Object.hasOwn(files, selectedFile)
    ? selectedFile
    : fileNames[0] ?? 'world.yaml';
  const activeText = files[activeFile] ?? '';

  function handleCreateFile(e: React.FormEvent) {
    e.preventDefault();
    let trimmed = newPath.trim().replace(/\\/g, '/').replace(/^\/+/, '');
    if (!trimmed) return;
    if (!trimmed.endsWith('.yaml') && !trimmed.endsWith('.yml')) {
      trimmed = `${trimmed}.yaml`;
    }
    if (Object.hasOwn(files, trimmed)) {
      setSelectedFile(trimmed);
      setNewPath('');
      return;
    }

    const defaultBody = trimmed.startsWith('items/')
      ? 'items: []\n'
      : trimmed.startsWith('npcs/')
        ? 'npcs: []\n'
        : trimmed.startsWith('skills/')
          ? 'skills: []\n'
          : trimmed.startsWith('maps/')
            ? 'area:\n  id: area.extra\n  name: 扩展区域\nrooms: []\n'
            : trimmed.startsWith('quests/')
              ? 'quests: []\n'
              : trimmed.startsWith('clues/')
                ? 'clues: []\n'
                : trimmed.startsWith('dialogues/')
                  ? 'dialogues: []\n'
                  : 'events: []\n';

    onChange({ ...files, [trimmed]: defaultBody });
    setSelectedFile(trimmed);
    setNewPath('');
  }

  return (
    <div className="studio-split-pane">
      <aside className="studio-list-col">
        <form className="studio-new-file-form" onSubmit={handleCreateFile}>
          <input
            type="text"
            className="text-input"
            aria-label="新建 YAML 文件路径"
            placeholder="如 items/extra.yaml"
            value={newPath}
            onChange={(e) => setNewPath(e.target.value)}
          />
          <button type="submit" className="btn btn-xs btn-primary">
            + 扩展文件
          </button>
        </form>

        <ul className="studio-entity-list" aria-label="世界文件树">
          {fileNames.map((fn) => {
            const hasErr = errors.some((er) => er.file === fn);
            return (
              <li key={fn}>
                <button
                  type="button"
                  className={
                    fn === activeFile
                      ? 'studio-list-btn studio-list-active'
                      : 'studio-list-btn'
                  }
                  onClick={() => setSelectedFile(fn)}
                >
                  <strong>{fn}</strong>
                  {hasErr && <span className="studio-err-dot">错</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="studio-right-col">
        <section className="studio-card studio-yaml-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">源码自由扩展：{activeFile}</h3>
            {activeFile !== 'world.yaml' && activeFile !== 'world.yml' && (
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={() => {
                  const next = { ...files };
                  delete next[activeFile];
                  onChange(next);
                  setSelectedFile('world.yaml');
                }}
              >
                删除文件
              </button>
            )}
          </div>
          <textarea
            className="studio-yaml-textarea"
            aria-label={`编辑 ${activeFile}`}
            spellCheck={false}
            value={activeText}
            onChange={(e) =>
              onChange({
                ...files,
                [activeFile]: e.target.value,
              })
            }
          />
        </section>
      </div>
    </div>
  );
}
