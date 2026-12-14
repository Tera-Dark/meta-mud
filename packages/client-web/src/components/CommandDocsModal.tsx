import { useMemo, useState } from 'react';
import {
  COMMAND_DOCS,
  COMMAND_DOC_CATEGORIES,
  type CommandDocCategory,
  type CommandDocEntry,
} from '../systems/commandDocs';

export interface CommandDocsModalProps {
  debugEnabled: boolean;
  onRunCommand?(command: string): string | null;
  onPinCommand?(label: string, command: string): void;
  onClose(): void;
}

export function CommandDocsModal({
  debugEnabled,
  onRunCommand,
  onPinCommand,
  onClose,
}: CommandDocsModalProps) {
  const [activeCategory, setActiveCategory] = useState<'全部' | CommandDocCategory>('全部');
  const [query, setQuery] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COMMAND_DOCS.filter((entry) => {
      if (entry.requiresDebug && !debugEnabled) {
        return false;
      }
      if (activeCategory !== '全部' && entry.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        entry.title,
        entry.category,
        entry.syntax,
        entry.description,
        entry.aliases.join(' '),
        entry.examples.join(' '),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeCategory, debugEnabled, query]);

  function handleRunExample(example: string) {
    if (!onRunCommand) return;
    if (example.includes('\n') || example.startsWith('#')) {
      setFeedback({
        ok: true,
        message: '多行脚本范例请点击下方按钮「脚本预设 → 新建脚本」粘贴保存后一键运行。',
      });
      return;
    }
    const err = onRunCommand(example);
    if (err) {
      setFeedback({ ok: false, message: `试跑「${example}」：${err}` });
    } else {
      setFeedback({ ok: true, message: `已执行示例指令「${example}」。` });
    }
  }

  function handlePinExample(entry: CommandDocEntry, example: string) {
    if (!onPinCommand) return;
    if (example.includes('\n') || example.startsWith('#')) {
      setFeedback({
        ok: false,
        message: '多行脚本请先在「脚本 → 新建脚本」保存，再置入左侧快捷栏。',
      });
      return;
    }
    const shortLabel = entry.title.slice(0, 4);
    onPinCommand(shortLabel, example);
    setFeedback({
      ok: true,
      message: `已将「${example}」添加为左侧自定义快捷按钮。`,
    });
  }

  return (
    <div
      className="modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="指令参考手册"
    >
      <div className="modal-sheet docs-modal">
        <div className="modal-header">
          <div className="entity-card-title">
            <strong className="modal-title">江湖指令参考手册</strong>
            <span className="clue-category-tag">共 {filteredDocs.length} 条</span>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose}>
            关闭
          </button>
        </div>

        <div className="docs-toolbar">
          <input
            type="search"
            className="text-input docs-search-input"
            aria-label="搜索指令"
            placeholder="搜索指令关键词（例如：切磋、演练、买、绝招、脚本）..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />

          <div className="docs-category-tabs" role="tablist" aria-label="指令分类筛选">
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === '全部'}
              className={activeCategory === '全部' ? 'btn btn-xs btn-primary' : 'btn btn-xs'}
              onClick={() => setActiveCategory('全部')}
            >
              全部
            </button>
            {COMMAND_DOC_CATEGORIES.map((cat) => {
              if (cat === '调试指令' && !debugEnabled) return null;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat}
                  className={activeCategory === cat ? 'btn btn-xs btn-primary' : 'btn btn-xs'}
                  onClick={() => setActiveCategory(cat)}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {feedback && (
          <p
            className={feedback.ok ? 'docs-feedback' : 'docs-feedback docs-feedback-err'}
            role="status"
          >
            {feedback.message}
          </p>
        )}

        <div className="modal-body docs-list-body">
          {filteredDocs.length === 0 ? (
            <p className="empty-notice">未找到匹配的指令条目，请尝试更换搜索词。</p>
          ) : (
            <ul className="docs-list">
              {filteredDocs.map((entry) => (
                <li key={entry.id} className="docs-card">
                  <div className="docs-card-head">
                    <strong className="docs-card-title">{entry.title}</strong>
                    <span className="clue-category-tag">{entry.category}</span>
                  </div>

                  <div className="docs-syntax-row">
                    <code className="docs-syntax-code">{entry.syntax}</code>
                  </div>

                  {entry.aliases.length > 0 && (
                    <div className="docs-meta-line">
                      <span className="docs-meta-label">别名：</span>
                      <span>{entry.aliases.join(' · ')}</span>
                    </div>
                  )}

                  {entry.params && (
                    <div className="docs-meta-line">
                      <span className="docs-meta-label">参数：</span>
                      <span>{entry.params}</span>
                    </div>
                  )}

                  <p className="docs-desc">{entry.description}</p>

                  <div className="docs-examples">
                    {entry.examples.map((ex) => (
                      <div key={ex} className="docs-example-chip">
                        <code className="docs-example-code">{ex.replace(/\n/g, ' ; ')}</code>
                        {!ex.includes('\n') && onRunCommand && (
                          <button
                            type="button"
                            className="btn btn-xs"
                            aria-label={`试跑 ${ex}`}
                            onClick={() => handleRunExample(ex)}
                          >
                            试跑
                          </button>
                        )}
                        {!ex.includes('\n') && onPinCommand && (
                          <button
                            type="button"
                            className="btn btn-xs btn-primary"
                            aria-label={`设为快捷 ${ex}`}
                            onClick={() => handlePinExample(entry, ex)}
                          >
                            设为快捷
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}

          {!debugEnabled && (
            <p className="entity-card-hint">
              提示：若需查阅 `goto / give / setflag` 等创作者调试指令，请在底部「系统」页签开启调试模式。
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
