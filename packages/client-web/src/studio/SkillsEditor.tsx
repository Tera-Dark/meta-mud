import { useMemo, useState } from 'react';
import {
  appendArrayRecord,
  collectArrayRecords,
  deleteArrayRecord,
  getManifestFileKey,
  readYamlSafe,
  replaceArrayRecord,
} from './studioHelpers';
import type { StudioTabProps } from './ManifestEditor';

export function SkillsEditor({ files, onChange }: StudioTabProps) {
  const skills = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'skills', 'skills'),
    [files],
  );
  const manifest =
    readYamlSafe<Record<string, unknown>>(files, getManifestFileKey(files)) ?? {};
  const skillSlots = Array.isArray(manifest.skillSlots)
    ? (manifest.skillSlots as Record<string, unknown>[])
    : [];

  const [selectedId, setSelectedId] = useState<string>(() =>
    String(skills[0]?.data.id ?? ''),
  );
  const active =
    skills.find((s) => String(s.data.id) === selectedId) ?? skills[0];

  function patchActive(patch: Record<string, unknown>) {
    if (!active) return;
    onChange(
      replaceArrayRecord(files, active.file, 'skills', active.index, {
        ...active.data,
        ...patch,
      }),
    );
  }

  function handleAddSkill() {
    const id = `skill.c_${Date.now().toString(36).slice(-5)}`;
    const slot = String(skillSlots[0]?.id ?? 'unarmed');
    onChange(
      appendArrayRecord(
        files,
        'skills/core.yaml',
        'skills',
        {
          id,
          name: '自创功法',
          slot,
          weaponTypes: ['unarmed'],
          description: '新创立的武学/技艺流派。',
          maxLevel: 60,
          moves: [
            {
              id: `move.${id}_1`,
              name: '起手式',
              minLevel: 1,
              type: 'attack',
              power: 1.1,
              anim: 'palm',
              text: '{attacker}沉心聚势，一记「{move}」攻向{defender}！',
            },
            {
              id: `move.${id}_burst`,
              name: '破空蓄力斩',
              minLevel: 1,
              type: 'active',
              power: 2.3,
              cost: 20,
              cooldown: 3,
              chargeTurns: 1,
              interruptThreshold: 16,
              anim: 'charge',
              text: '{attacker}蓄势已圆，威力沛然直破{defender}防线！',
            },
          ],
        },
        'skills',
      ),
    );
    setSelectedId(id);
  }

  const moves = Array.isArray(active?.data.moves)
    ? (active!.data.moves as Record<string, unknown>[])
    : [];

  return (
    <div className="studio-split-pane">
      <aside className="studio-list-col">
        <div className="studio-list-actions">
          <button
            type="button"
            className="btn btn-xs btn-primary"
            onClick={handleAddSkill}
          >
            + 新增流派
          </button>
        </div>

        <ul className="studio-entity-list" aria-label="武学列表">
          {skills.map((sk) => {
            const id = String(sk.data.id);
            const isSel = active && String(active.data.id) === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  className={
                    isSel ? 'studio-list-btn studio-list-active' : 'studio-list-btn'
                  }
                  onClick={() => setSelectedId(id)}
                >
                  <strong>{String(sk.data.name ?? id)}</strong>
                  <span>{String(sk.data.slot ?? '')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="studio-right-col">
        {!active ? (
          <p className="empty-hint">暂无武学流派，点击左侧新增。</p>
        ) : (
          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-card-title">编辑流派：{String(active.data.name)}</h3>
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={() =>
                  onChange(
                    deleteArrayRecord(files, active.file, 'skills', active.index),
                  )
                }
              >
                删除流派
              </button>
            </div>

            <div className="studio-form-grid">
              <label className="studio-field">
                <span>流派 ID</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.id ?? '')}
                  onChange={(e) => patchActive({ id: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>流派名称</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.name ?? '')}
                  onChange={(e) => patchActive({ name: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>装配槽位</span>
                <select
                  className="text-input"
                  value={String(active.data.slot ?? '')}
                  onChange={(e) => patchActive({ slot: e.target.value })}
                >
                  {skillSlots.map((sl) => (
                    <option key={String(sl.id)} value={String(sl.id)}>
                      {String(sl.name ?? sl.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="studio-field">
                <span>适配武器模板（逗号分隔）</span>
                <input
                  type="text"
                  className="text-input"
                  value={
                    Array.isArray(active.data.weaponTypes)
                      ? (active.data.weaponTypes as string[]).join(', ')
                      : ''
                  }
                  onChange={(e) =>
                    patchActive({
                      weaponTypes: e.target.value
                        .split(/[,，\s]+/)
                        .map((x) => x.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            </div>

            <label className="studio-field">
              <span>流派描述</span>
              <textarea
                rows={2}
                className="script-textarea"
                value={String(active.data.description ?? '')}
                onChange={(e) => patchActive({ description: e.target.value })}
              />
            </label>

            <div className="studio-subhead">
              <strong>招式列表（{moves.length}）</strong>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() =>
                  patchActive({
                    moves: [
                      ...moves,
                      {
                        id: `move.m_${moves.length + 1}`,
                        name: '新绝招',
                        minLevel: 1,
                        type: 'active',
                        power: 1.9,
                        cost: 18,
                        cooldown: 2,
                        chargeTurns: 1,
                        interruptThreshold: 15,
                        anim: 'thrust',
                        text: '{attacker}凝聚招势，「{move}」直取{defender}！',
                      },
                    ],
                  })
                }
              >
                + 新增招式
              </button>
            </div>

            {moves.map((mv, idx) => (
              <div key={idx} className="studio-item-card">
                <div className="studio-form-grid">
                  <label className="studio-field">
                    <span>招式名</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(mv.name ?? '')}
                      onChange={(e) => {
                        const next = [...moves];
                        next[idx] = { ...mv, name: e.target.value };
                        patchActive({ moves: next });
                      }}
                    />
                  </label>
                  <label className="studio-field">
                    <span>类型</span>
                    <select
                      className="text-input"
                      value={String(mv.type ?? 'attack')}
                      onChange={(e) => {
                        const next = [...moves];
                        next[idx] = { ...mv, type: e.target.value };
                        patchActive({ moves: next });
                      }}
                    >
                      <option value="attack">普攻 (attack)</option>
                      <option value="active">主动绝招 (active)</option>
                    </select>
                  </label>
                  <label className="studio-field">
                    <span>威力倍率</span>
                    <input
                      type="number"
                      step={0.1}
                      className="text-input"
                      value={Number(mv.power ?? 1)}
                      onChange={(e) => {
                        const next = [...moves];
                        next[idx] = {
                          ...mv,
                          power: Number(e.target.value) || 1,
                        };
                        patchActive({ moves: next });
                      }}
                    />
                  </label>
                  <label className="studio-field">
                    <span>蓄力回合</span>
                    <input
                      type="number"
                      min={0}
                      className="text-input"
                      value={mv.chargeTurns ? Number(mv.chargeTurns) : ''}
                      placeholder="0"
                      onChange={(e) => {
                        const next = [...moves];
                        next[idx] = {
                          ...mv,
                          chargeTurns: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        };
                        patchActive({ moves: next });
                      }}
                    />
                  </label>
                  <label className="studio-field">
                    <span>打断阈值</span>
                    <input
                      type="number"
                      min={0}
                      className="text-input"
                      value={
                        mv.interruptThreshold ? Number(mv.interruptThreshold) : ''
                      }
                      placeholder="16"
                      onChange={(e) => {
                        const next = [...moves];
                        next[idx] = {
                          ...mv,
                          interruptThreshold: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        };
                        patchActive({ moves: next });
                      }}
                    />
                  </label>
                </div>
                <label className="studio-field">
                  <span>出招文本</span>
                  <input
                    type="text"
                    className="text-input"
                    value={String(mv.text ?? '')}
                    onChange={(e) => {
                      const next = [...moves];
                      next[idx] = { ...mv, text: e.target.value };
                      patchActive({ moves: next });
                    }}
                  />
                </label>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
