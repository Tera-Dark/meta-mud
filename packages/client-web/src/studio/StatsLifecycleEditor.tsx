import { useState } from 'react';
import {
  collectArrayRecords,
  getManifestFileKey,
  readYamlSafe,
  writeYamlFile,
} from './studioHelpers';
import type { StudioTabProps } from './ManifestEditor';

export function StatsLifecycleEditor({ files, onChange }: StudioTabProps) {
  const manifestKey = getManifestFileKey(files);
  const manifest = readYamlSafe<Record<string, unknown>>(files, manifestKey) ?? {};
  const stats = Array.isArray(manifest.stats)
    ? (manifest.stats as Record<string, unknown>[])
    : [];
  const lifecycle =
    (manifest.lifecycle as Record<string, unknown> | undefined) ?? {};
  const birth = (lifecycle.birth as Record<string, unknown> | undefined) ?? null;
  const afterlife =
    (lifecycle.afterlife as Record<string, unknown> | undefined) ?? null;

  const [subTab, setSubTab] = useState<'stats' | 'birth' | 'afterlife'>('stats');
  const rooms = collectArrayRecords<Record<string, unknown>>(files, 'maps', 'rooms');

  function patchManifest(patch: Record<string, unknown>) {
    onChange(writeYamlFile(files, manifestKey, { ...manifest, ...patch }));
  }

  function updateStat(index: number, patch: Record<string, unknown>) {
    const next = [...stats];
    next[index] = { ...next[index], ...patch };
    patchManifest({ stats: next });
  }

  function addStat() {
    const id = `属性${stats.length + 1}`;
    patchManifest({
      stats: [
        ...stats,
        {
          id,
          name: id,
          kind: 'base',
          default: 10,
          min: 0,
          group: 'custom',
          groupLabel: '自定义数值',
          description: '自定义人物属性。',
          order: 90 + stats.length,
        },
      ],
    });
  }

  function deleteStat(index: number) {
    patchManifest({ stats: stats.filter((_, i) => i !== index) });
  }

  function enableBirth() {
    patchManifest({
      lifecycle: {
        ...lifecycle,
        birth: {
          realmName: '幽冥轮回司',
          realmIntro: '择定先天禀赋、出身与命格，再踏入新世界。',
          guideName: '司命使',
          guideLine: '先掷先天五维，满意后再行降临。',
          confirmLabel: '降临世界',
          rerollLabel: '重掷命格',
          defaultName: '无名旅人',
          identities: ['行者', '游子'],
          rollStats: stats
            .filter((s) => s.kind === 'base' && s.id !== manifest.currencyStat)
            .slice(0, 4)
            .map((s) => ({ stat: String(s.id), min: 7, max: 15 })),
          maxTalents: 2,
          origins: [
            {
              id: `origin.custom_${Date.now().toString(36)}`,
              name: '平凡出身',
              summary: '均衡开局',
              description: '出身普通但意志坚定。',
            },
          ],
          talents: [
            {
              id: `talent.custom_${Date.now().toString(36)}`,
              name: '敏锐直觉',
              description: '天生反应较常人更敏捷。',
            },
          ],
        },
      },
    });
  }

  function updateBirth(patch: Record<string, unknown>) {
    if (!birth) return;
    patchManifest({
      lifecycle: {
        ...lifecycle,
        birth: { ...birth, ...patch },
      },
    });
  }

  function enableAfterlife() {
    const startRoom =
      (manifest.start as Record<string, unknown> | undefined)?.room ??
      rooms[0]?.data.id ??
      'room.start';
    patchManifest({
      lifecycle: {
        ...lifecycle,
        afterlife: {
          realmName: '幽冥地府 · 鬼门关',
          realmIntro: '魂魄离体而至往生境，择一归途重返尘世或转世重修。',
          guideName: '黑白无常',
          guideLine: '一念还魂，一念转世，皆在汝心。',
          reviveOptions: [
            {
              id: 'opt.revive',
              label: '借魂还阳',
              description: '返回起点苏醒，保留全部物品与技艺。',
              mode: 'revive',
              room: String(startRoom),
              hpRatio: 0.65,
              energyRatio: 0.5,
            },
            {
              id: 'opt.reincarnate',
              label: '转世重修',
              description: '重回轮回司再次掷骰选出身，开启新一世。',
              mode: 'reincarnate',
              keepInventory: false,
              keepSkills: true,
            },
          ],
        },
      },
    });
  }

  function updateAfterlife(patch: Record<string, unknown>) {
    if (!afterlife) return;
    patchManifest({
      lifecycle: {
        ...lifecycle,
        afterlife: { ...afterlife, ...patch },
      },
    });
  }

  const origins = Array.isArray(birth?.origins)
    ? (birth.origins as Record<string, unknown>[])
    : [];
  const talents = Array.isArray(birth?.talents)
    ? (birth.talents as Record<string, unknown>[])
    : [];
  const rollStats = Array.isArray(birth?.rollStats)
    ? (birth.rollStats as Record<string, unknown>[])
    : [];
  const reviveOptions = Array.isArray(afterlife?.reviveOptions)
    ? (afterlife.reviveOptions as Record<string, unknown>[])
    : [];

  return (
    <div className="studio-pane">
      <div className="drawer-subtabs" role="tablist" aria-label="数值与生死系统">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'stats'}
          className={subTab === 'stats' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setSubTab('stats')}
        >
          人物数值体系（{stats.length}）
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'birth'}
          className={subTab === 'birth' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setSubTab('birth')}
        >
          诞生 / 轮回司
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'afterlife'}
          className={subTab === 'afterlife' ? 'btn btn-sm btn-primary' : 'btn btn-sm'}
          onClick={() => setSubTab('afterlife')}
        >
          死亡 / 地府往生
        </button>
      </div>

      {subTab === 'stats' && (
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">通用人物数值定义（支持公式与分组）</h3>
            <button type="button" className="btn btn-sm btn-primary" onClick={addStat}>
              + 新增属性
            </button>
          </div>
          <div className="studio-list">
            {stats.map((st, idx) => (
              <div key={`${String(st.id)}-${idx}`} className="studio-item-card">
                <div className="studio-item-head">
                  <strong>{String(st.name ?? st.id)}</strong>
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() => deleteStat(idx)}
                  >
                    删除
                  </button>
                </div>
                <div className="studio-form-grid">
                  <label className="studio-field">
                    <span>ID</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(st.id ?? '')}
                      onChange={(e) => updateStat(idx, { id: e.target.value })}
                    />
                  </label>
                  <label className="studio-field">
                    <span>显示名</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(st.name ?? '')}
                      onChange={(e) => updateStat(idx, { name: e.target.value })}
                    />
                  </label>
                  <label className="studio-field">
                    <span>类型</span>
                    <select
                      className="text-input"
                      value={String(st.kind ?? 'base')}
                      onChange={(e) => updateStat(idx, { kind: e.target.value })}
                    >
                      <option value="base">基础属性（base）</option>
                      <option value="resource">动态资源（resource）</option>
                      <option value="derived">公式派生（derived）</option>
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>所属分组</span>
                    <select
                      className="text-input"
                      value={String(st.group ?? 'primary')}
                      onChange={(e) => updateStat(idx, { group: e.target.value })}
                    >
                      <option value="primary">基础禀赋 (primary)</option>
                      <option value="vital">气血精元 (vital)</option>
                      <option value="combat">战斗攻防 (combat)</option>
                      <option value="progression">成长历练 (progression)</option>
                      <option value="economy">随身财货 (economy)</option>
                      <option value="social">人脉声望 (social)</option>
                      <option value="custom">自定义 (custom)</option>
                    </select>
                  </label>
                  {st.kind === 'base' && (
                    <label className="studio-field">
                      <span>初始默认值</span>
                      <input
                        type="number"
                        className="text-input"
                        value={Number(st.default ?? 0)}
                        onChange={(e) =>
                          updateStat(idx, { default: Number(e.target.value) || 0 })
                        }
                      />
                    </label>
                  )}
                  {st.kind === 'derived' && (
                    <label className="studio-field">
                      <span>派生公式</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(st.formula ?? '')}
                        onChange={(e) => updateStat(idx, { formula: e.target.value })}
                      />
                    </label>
                  )}
                  {st.kind === 'resource' && (
                    <label className="studio-field">
                      <span>上限公式 (max)</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(st.max ?? '100')}
                        onChange={(e) => updateStat(idx, { max: e.target.value })}
                      />
                    </label>
                  )}
                  <label className="studio-field">
                    <span>显示格式</span>
                    <select
                      className="text-input"
                      value={String(st.format ?? 'integer')}
                      onChange={(e) => updateStat(idx, { format: e.target.value })}
                    >
                      <option value="integer">整数</option>
                      <option value="decimal">小数</option>
                      <option value="percent">百分比 (%)</option>
                    </select>
                  </label>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {subTab === 'birth' && (
        <section className="studio-card">
          {!birth ? (
            <div className="studio-empty-box">
              <p>当前世界尚未开启「轮回诞生 / 先天掷骰」系统，新开局将只填写角色名。</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={enableBirth}
              >
                启用轮回司创角系统
              </button>
            </div>
          ) : (
            <div className="studio-list">
              <div className="studio-card-head">
                <h3 className="studio-card-title">轮回殿 / 创角掷骰配置</h3>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() =>
                    patchManifest({
                      lifecycle: { ...lifecycle, birth: undefined },
                    })
                  }
                >
                  关闭此系统
                </button>
              </div>
              <div className="studio-form-grid">
                <label className="studio-field">
                  <span>界域殿名</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(birth.realmName ?? '')}
                    onChange={(e) => updateBirth({ realmName: e.target.value })}
                  />
                </label>
                <label className="studio-field">
                  <span>引渡 NPC 称谓</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(birth.guideName ?? '')}
                    onChange={(e) => updateBirth({ guideName: e.target.value })}
                  />
                </label>
                <label className="studio-field">
                  <span>确认启程按钮文案</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(birth.confirmLabel ?? '')}
                    onChange={(e) => updateBirth({ confirmLabel: e.target.value })}
                  />
                </label>
                <label className="studio-field">
                  <span>最多可选天赋数</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    className="text-input"
                    value={Number(birth.maxTalents ?? 2)}
                    onChange={(e) =>
                      updateBirth({ maxTalents: Math.max(1, Number(e.target.value) || 1) })
                    }
                  />
                </label>
              </div>

              <label className="studio-field">
                <span>轮回殿开场简介</span>
                <textarea
                  rows={2}
                  className="script-textarea"
                  value={String(birth.realmIntro ?? '')}
                  onChange={(e) => updateBirth({ realmIntro: e.target.value })}
                />
              </label>

              <div className="studio-subhead">
                <strong>可掷骰先天属性（{rollStats.length}）</strong>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() => {
                    const baseStat =
                      stats.find((s) => s.kind === 'base')?.id ?? '力量';
                    updateBirth({
                      rollStats: [
                        ...rollStats,
                        { stat: String(baseStat), min: 7, max: 15 },
                      ],
                    });
                  }}
                >
                  + 添加掷骰项
                </button>
              </div>
              {rollStats.map((rs, idx) => (
                <div key={idx} className="studio-inline-row">
                  <select
                    className="text-input"
                    value={String(rs.stat ?? '')}
                    onChange={(e) => {
                      const next = [...rollStats];
                      next[idx] = { ...rs, stat: e.target.value };
                      updateBirth({ rollStats: next });
                    }}
                  >
                    {stats
                      .filter((s) => s.kind === 'base')
                      .map((s) => (
                        <option key={String(s.id)} value={String(s.id)}>
                          {String(s.name ?? s.id)}
                        </option>
                      ))}
                  </select>
                  <input
                    type="number"
                    className="text-input studio-input-xs"
                    value={Number(rs.min ?? 7)}
                    onChange={(e) => {
                      const next = [...rollStats];
                      next[idx] = { ...rs, min: Number(e.target.value) || 0 };
                      updateBirth({ rollStats: next });
                    }}
                  />
                  <span>~</span>
                  <input
                    type="number"
                    className="text-input studio-input-xs"
                    value={Number(rs.max ?? 15)}
                    onChange={(e) => {
                      const next = [...rollStats];
                      next[idx] = { ...rs, max: Number(e.target.value) || 1 };
                      updateBirth({ rollStats: next });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() =>
                      updateBirth({
                        rollStats: rollStats.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    删
                  </button>
                </div>
              ))}

              <div className="studio-subhead">
                <strong>出身背景（{origins.length}）</strong>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    updateBirth({
                      origins: [
                        ...origins,
                        {
                          id: `origin.o_${origins.length + 1}`,
                          name: `新出身 ${origins.length + 1}`,
                          summary: '自定义出身增益',
                          description: '一段独特的过往身世。',
                        },
                      ],
                    })
                  }
                >
                  + 新增出身
                </button>
              </div>
              {origins.map((orig, idx) => (
                <div key={`${String(orig.id)}-${idx}`} className="studio-item-card">
                  <div className="studio-item-head">
                    <strong>{String(orig.name)}</strong>
                    <button
                      type="button"
                      className="btn btn-xs btn-danger"
                      onClick={() =>
                        updateBirth({
                          origins: origins.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      删除
                    </button>
                  </div>
                  <div className="studio-form-grid">
                    <label className="studio-field">
                      <span>出身 ID</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(orig.id ?? '')}
                        onChange={(e) => {
                          const next = [...origins];
                          next[idx] = { ...orig, id: e.target.value };
                          updateBirth({ origins: next });
                        }}
                      />
                    </label>
                    <label className="studio-field">
                      <span>出身名称</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(orig.name ?? '')}
                        onChange={(e) => {
                          const next = [...origins];
                          next[idx] = { ...orig, name: e.target.value };
                          updateBirth({ origins: next });
                        }}
                      />
                    </label>
                    <label className="studio-field">
                      <span>摘要标签</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(orig.summary ?? '')}
                        onChange={(e) => {
                          const next = [...origins];
                          next[idx] = { ...orig, summary: e.target.value };
                          updateBirth({ origins: next });
                        }}
                      />
                    </label>
                  </div>
                  <label className="studio-field">
                    <span>出身详述</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(orig.description ?? '')}
                      onChange={(e) => {
                        const next = [...origins];
                        next[idx] = { ...orig, description: e.target.value };
                        updateBirth({ origins: next });
                      }}
                    />
                  </label>
                </div>
              ))}

              <div className="studio-subhead">
                <strong>先天天赋（{talents.length}）</strong>
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    updateBirth({
                      talents: [
                        ...talents,
                        {
                          id: `talent.t_${talents.length + 1}`,
                          name: `新天赋 ${talents.length + 1}`,
                          description: '与生俱来的特异禀赋。',
                        },
                      ],
                    })
                  }
                >
                  + 新增天赋
                </button>
              </div>
              {talents.map((tal, idx) => (
                <div key={`${String(tal.id)}-${idx}`} className="studio-inline-row">
                  <input
                    type="text"
                    className="text-input"
                    value={String(tal.name ?? '')}
                    onChange={(e) => {
                      const next = [...talents];
                      next[idx] = { ...tal, name: e.target.value };
                      updateBirth({ talents: next });
                    }}
                  />
                  <input
                    type="text"
                    className="text-input"
                    value={String(tal.description ?? '')}
                    onChange={(e) => {
                      const next = [...talents];
                      next[idx] = { ...tal, description: e.target.value };
                      updateBirth({ talents: next });
                    }}
                  />
                  <button
                    type="button"
                    className="btn btn-xs btn-danger"
                    onClick={() =>
                      updateBirth({
                        talents: talents.filter((_, i) => i !== idx),
                      })
                    }
                  >
                    删
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {subTab === 'afterlife' && (
        <section className="studio-card">
          {!afterlife ? (
            <div className="studio-empty-box">
              <p>当前世界未启用「地府往生境」，实战战败将直接原地回起点。</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={enableAfterlife}
              >
                启用幽冥往生系统
              </button>
            </div>
          ) : (
            <div className="studio-list">
              <div className="studio-card-head">
                <h3 className="studio-card-title">地府往生与轮回抉择</h3>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() =>
                    patchManifest({
                      lifecycle: { ...lifecycle, afterlife: undefined },
                    })
                  }
                >
                  关闭此系统
                </button>
              </div>
              <div className="studio-form-grid">
                <label className="studio-field">
                  <span>往生境名称</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(afterlife.realmName ?? '')}
                    onChange={(e) => updateAfterlife({ realmName: e.target.value })}
                  />
                </label>
                <label className="studio-field">
                  <span>接引使者</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(afterlife.guideName ?? '')}
                    onChange={(e) => updateAfterlife({ guideName: e.target.value })}
                  />
                </label>
              </div>
              <label className="studio-field">
                <span>接引说明</span>
                <textarea
                  rows={2}
                  className="script-textarea"
                  value={String(afterlife.realmIntro ?? '')}
                  onChange={(e) => updateAfterlife({ realmIntro: e.target.value })}
                />
              </label>

              <div className="studio-subhead">
                <strong>往生去向选项（{reviveOptions.length}）</strong>
              </div>
              {reviveOptions.map((opt, idx) => (
                <div key={`${String(opt.id)}-${idx}`} className="studio-item-card">
                  <div className="studio-form-grid">
                    <label className="studio-field">
                      <span>选项标题</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(opt.label ?? '')}
                        onChange={(e) => {
                          const next = [...reviveOptions];
                          next[idx] = { ...opt, label: e.target.value };
                          updateAfterlife({ reviveOptions: next });
                        }}
                      />
                    </label>
                    <label className="studio-field">
                      <span>模式</span>
                      <select
                        className="text-input"
                        value={String(opt.mode ?? 'revive')}
                        onChange={(e) => {
                          const next = [...reviveOptions];
                          next[idx] = { ...opt, mode: e.target.value };
                          updateAfterlife({ reviveOptions: next });
                        }}
                      >
                        <option value="revive">借魂还阳（revive）</option>
                        <option value="reincarnate">转世重修（reincarnate）</option>
                      </select>
                    </label>
                    {opt.mode === 'revive' && (
                      <label className="studio-field">
                        <span>还阳苏醒房间</span>
                        <select
                          className="text-input"
                          value={String(opt.room ?? '')}
                          onChange={(e) => {
                            const next = [...reviveOptions];
                            next[idx] = { ...opt, room: e.target.value };
                            updateAfterlife({ reviveOptions: next });
                          }}
                        >
                          {rooms.map((r) => (
                            <option key={String(r.data.id)} value={String(r.data.id)}>
                              {String(r.data.name ?? r.data.id)}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <label className="studio-field">
                      <span>描述说明</span>
                      <input
                        type="text"
                        className="text-input"
                        value={String(opt.description ?? '')}
                        onChange={(e) => {
                          const next = [...reviveOptions];
                          next[idx] = { ...opt, description: e.target.value };
                          updateAfterlife({ reviveOptions: next });
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
