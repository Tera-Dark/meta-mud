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
const DEFAULT_INK_TEMPLATE = `# id: dlg.story_ink
# start: intro
# speaker: 江湖说书人

=== intro ===
炉火微明，说书人正要开讲，只见 {{player.name}} 步入茶馆。
* [抱拳落座听书] ~ setFlag heard_ink_story = true -> branch_listen
+ [拱手问候便告辞] -> END

=== branch_listen ===
“今日说的正是当年奇遇……”
+ [继续倾听后续] {flag:heard_ink_story} -> END
`;

function createDefaultBodyForPath(trimmed: string): string {
  if (trimmed.toLowerCase().endsWith('.ink')) {
    return DEFAULT_INK_TEMPLATE;
  }
  return trimmed.startsWith('items/')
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
}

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
    const lower = trimmed.toLowerCase();
    if (!lower.endsWith('.yaml') && !lower.endsWith('.yml') && !lower.endsWith('.ink')) {
      trimmed = `${trimmed}.yaml`;
    }
    if (Object.hasOwn(files, trimmed)) {
      setSelectedFile(trimmed);
      setNewPath('');
      return;
    }

    onChange({ ...files, [trimmed]: createDefaultBodyForPath(trimmed) });
    setSelectedFile(trimmed);
    setNewPath('');
  }

  function handleCreateInkScript() {
    let candidate = 'dialogues/story.ink';
    let idx = 2;
    while (Object.hasOwn(files, candidate)) {
      candidate = `dialogues/story_${idx}.ink`;
      idx += 1;
    }
    const stem = candidate
      .split('/')
      .pop()!
      .replace(/\.ink$/i, '');
    const content = DEFAULT_INK_TEMPLATE.replace('dlg.story_ink', `dlg.${stem}`);
    onChange({ ...files, [candidate]: content });
    setSelectedFile(candidate);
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
        <button
          type="button"
          className="btn btn-xs"
          style={{ width: '100%', marginBottom: 8 }}
          onClick={handleCreateInkScript}
        >
          + .ink 剧情脚本
        </button>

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
