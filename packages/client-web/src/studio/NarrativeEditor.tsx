import { useMemo, useState } from 'react';
import {
  appendArrayRecord,
  collectArrayRecords,
  deleteArrayRecord,
  replaceArrayRecord,
} from './studioHelpers';
import type { StudioTabProps } from './ManifestEditor';

export function NarrativeEditor({ files, onChange }: StudioTabProps) {
  const [tab, setTab] = useState<'dialogues' | 'quests' | 'clues' | 'events'>(
    'dialogues',
  );

  const dialogues = useMemo(
    () =>
      collectArrayRecords<Record<string, unknown>>(
        files,
        'dialogues',
        'dialogues',
      ),
    [files],
  );
  const quests = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'quests', 'quests'),
    [files],
  );
  const clues = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'clues', 'clues'),
    [files],
  );
  const events = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'events', 'events'),
    [files],
  );
  const rooms = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'maps', 'rooms'),
    [files],
  );

  return (
    <div className="studio-pane">
      <div className="drawer-subtabs" role="tablist" aria-label="叙事内容分类">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dialogues'}
          className={
            tab === 'dialogues' ? 'btn btn-sm btn-primary' : 'btn btn-sm'
          }
          onClick={() => setTab('dialogues')}
        >
          对话树（{dialogues.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'quests'}
          className={tab === 'quests' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setTab('quests')}
        >
          任务线（{quests.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'clues'}
          className={tab === 'clues' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setTab('clues')}
        >
          线索录（{clues.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'events'}
          className={tab === 'events' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setTab('events')}
        >
          触发事件（{events.length}）
        </button>
      </div>

      {tab === 'dialogues' && (
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">人物对话树</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const id = `dlg.c_${Date.now().toString(36).slice(-4)}`;
                onChange(
                  appendArrayRecord(
                    files,
                    'dialogues/core.yaml',
                    'dialogues',
                    {
                      id,
                      start: 'root',
                      nodes: [
                        {
                          id: 'root',
                          speaker: '新对话人物',
                          text: '少侠请坐，有话不妨直说。',
                          choices: [
                            { id: 'bye', text: '告辞' },
                          ],
                        },
                      ],
                    },
                    'dialogues',
                  ),
                );
              }}
            >
              + 新增对话树
            </button>
          </div>
          <div className="studio-list">
            {dialogues.map((d) => {
              const nodes = Array.isArray(d.data.nodes)
                ? (d.data.nodes as Record<string, unknown>[])
                : [];
              const firstNode = nodes[0];
              return (
                <div key={String(d.data.id)} className="studio-item-card">
                  <div className="studio-item-head">
                    <strong>{String(d.data.id)}</strong>
                    <button
                      type="button"
                      className="btn btn-xs btn-danger"
                      onClick={() =>
                        onChange(
                          deleteArrayRecord(files, d.file, 'dialogues', d.index),
                        )
                      }
                    >
                      删除
                    </button>
                  </div>
                  {firstNode && (
                    <div className="studio-form-grid">
                      <label className="studio-field">
                        <span>首节点说话人</span>
                        <input
                          type="text"
                          className="text-input"
                          value={String(firstNode.speaker ?? '')}
                          onChange={(e) => {
                            const nextNodes = [...nodes];
                            nextNodes[0] = {
                              ...firstNode,
                              speaker: e.target.value,
                            };
                            onChange(
                              replaceArrayRecord(
                                files,
                                d.file,
                                'dialogues',
                                d.index,
                                { ...d.data, nodes: nextNodes },
                              ),
                            );
                          }}
                        />
                      </label>
                      <label className="studio-field">
                        <span>首节点台词</span>
                        <input
                          type="text"
                          className="text-input"
                          value={String(firstNode.text ?? '')}
                          onChange={(e) => {
                            const nextNodes = [...nodes];
                            nextNodes[0] = { ...firstNode, text: e.target.value };
                            onChange(
                              replaceArrayRecord(
                                files,
                                d.file,
                                'dialogues',
                                d.index,
                                { ...d.data, nodes: nextNodes },
                              ),
                            );
                          }}
                        />
                      </label>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === 'quests' && (
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">任务定义</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const id = `quest.c_${Date.now().toString(36).slice(-4)}`;
                onChange(
                  appendArrayRecord(
                    files,
                    'quests/core.yaml',
                    'quests',
                    {
                      id,
                      title: '新江湖委托',
                      description: '一段待探索的委托剧情。',
                      stages: [
                        {
                          id: 'stage_1',
                          title: '查明踪迹',
                          description: '前往目的地调查。',
                          objectives: [
                            {
                              id: 'obj_1',
                              text: '触发关键标记',
                              doneIf: { flag: `${id}_done` },
                            },
                          ],
                        },
                      ],
                    },
                    'quests',
                  ),
                );
              }}
            >
              + 新增任务
            </button>
          </div>
          <div className="studio-list">
            {quests.map((q) => (
              <div key={String(q.data.id)} className="studio-item-card">
                <div className="studio-item-head">
                  <strong>
                    {String(q.data.title ?? q.data.id)} ({String(q.data.id)})
                  </strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() =>
                      onChange(deleteArrayRecord(files, q.file, 'quests', q.index))
                    }
                  >
                    删除
                  </button>
                </div>
                <div className="studio-form-grid">
                  <label className="studio-field">
                    <span>任务标题</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(q.data.title ?? '')}
                      onChange={(e) =>
                        onChange(
                          replaceArrayRecord(files, q.file, 'quests', q.index, {
                            ...q.data,
                            title: e.target.value,
                          }),
                        )
                      }
                    />
                  </label>
                  <label className="studio-field">
                    <span>任务描述</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(q.data.description ?? '')}
                      onChange={(e) =>
                        onChange(
                          replaceArrayRecord(files, q.file, 'quests', q.index, {
                            ...q.data,
                            description: e.target.value,
                          }),
                        )
                      }
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'clues' && (
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">线索图鉴</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const id = `clue.c_${Date.now().toString(36).slice(-4)}`;
                onChange(
                  appendArrayRecord(
                    files,
                    'clues/core.yaml',
                    'clues',
                    {
                      id,
                      title: '新传闻线索',
                      category: '世界风闻',
                      content: '记录重要谜题或剧情线索。',
                    },
                    'clues',
                  ),
                );
              }}
            >
              + 新增线索
            </button>
          </div>
          <div className="studio-list">
            {clues.map((c) => (
              <div key={String(c.data.id)} className="studio-item-card">
                <div className="studio-item-head">
                  <strong>
                    {String(c.data.title ?? c.data.id)} ({String(c.data.id)})
                  </strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() =>
                      onChange(deleteArrayRecord(files, c.file, 'clues', c.index))
                    }
                  >
                    删除
                  </button>
                </div>
                <div className="studio-form-grid">
                  <label className="studio-field">
                    <span>线索标题</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(c.data.title ?? '')}
                      onChange={(e) =>
                        onChange(
                          replaceArrayRecord(files, c.file, 'clues', c.index, {
                            ...c.data,
                            title: e.target.value,
                          }),
                        )
                      }
                    />
                  </label>
                  <label className="studio-field">
                    <span>分类</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(c.data.category ?? '')}
                      onChange={(e) =>
                        onChange(
                          replaceArrayRecord(files, c.file, 'clues', c.index, {
                            ...c.data,
                            category: e.target.value,
                          }),
                        )
                      }
                    />
                  </label>
                </div>
                <label className="studio-field">
                  <span>线索正文</span>
                  <textarea
                    rows={2}
                    className="script-textarea"
                    value={String(c.data.content ?? '')}
                    onChange={(e) =>
                      onChange(
                        replaceArrayRecord(files, c.file, 'clues', c.index, {
                          ...c.data,
                          content: e.target.value,
                        }),
                      )
                    }
                  />
                </label>
              </div>
            ))}
          </div>
        </section>
      )}

      {tab === 'events' && (
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">世界触发事件</h3>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const id = `evt.c_${Date.now().toString(36).slice(-4)}`;
                const firstRoom = String(rooms[0]?.data.id ?? 'room.start');
                onChange(
                  appendArrayRecord(
                    files,
                    'events/core.yaml',
                    'events',
                    {
                      id,
                      trigger: { type: 'enterRoom', room: firstRoom },
                      once: true,
                      effects: [
                        {
                          text: {
                            text: '微风拂过耳畔，你察觉此处似有不寻常气息。',
                            style: 'important',
                          },
                        },
                      ],
                    },
                    'events',
                  ),
                );
              }}
            >
              + 新增入室事件
            </button>
          </div>
          <div className="studio-list">
            {events.map((ev) => (
              <div key={String(ev.data.id)} className="studio-item-card">
                <div className="studio-item-head">
                  <strong>{String(ev.data.id)}</strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() =>
                      onChange(deleteArrayRecord(files, ev.file, 'events', ev.index))
                    }
                  >
                    删除
                  </button>
                </div>
                <p className="entity-card-desc">
                  触发器：{JSON.stringify(ev.data.trigger)}（可在「YAML扩展」中精细定制复合效果）
                </p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
