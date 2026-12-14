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

export function ItemsEditor({ files, onChange }: StudioTabProps) {
  const items = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'items', 'items'),
    [files],
  );
  const manifest =
    readYamlSafe<Record<string, unknown>>(files, getManifestFileKey(files)) ?? {};
  const slots = Array.isArray(manifest.equipmentSlots)
    ? (manifest.equipmentSlots as Record<string, unknown>[])
    : [];
  const stats = Array.isArray(manifest.stats)
    ? (manifest.stats as Record<string, unknown>[])
    : [];

  const [selectedId, setSelectedId] = useState<string>(() =>
    String(items[0]?.data.id ?? ''),
  );

  const active =
    items.find((i) => String(i.data.id) === selectedId) ?? items[0];

  function patchActive(patch: Record<string, unknown>) {
    if (!active) return;
    onChange(
      replaceArrayRecord(files, active.file, 'items', active.index, {
        ...active.data,
        ...patch,
      }),
    );
  }

  function handleAddPreset(kind: 'weapon' | 'consumable' | 'token') {
    const id = `item.c_${Date.now().toString(36).slice(-5)}`;
    const firstSlot = String(slots[0]?.id ?? 'weapon');
    const atkStat = String(
      stats.find((s) => s.kind === 'derived')?.id ?? stats[0]?.id ?? '攻击',
    );
    const hpStat = String(
      stats.find((s) => s.kind === 'resource')?.id ?? stats[0]?.id ?? '气血',
    );

    const template =
      kind === 'weapon'
        ? {
            id,
            name: '新锻神兵',
            rarity: 'rare',
            description: '新锻造出的随身兵器。',
            slot: firstSlot,
            weaponType: 'sword',
            stackable: false,
            value: 60,
            modifiers: [{ stat: atkStat, add: 6 }],
          }
        : kind === 'consumable'
          ? {
              id,
              name: '新制灵丹',
              rarity: 'uncommon',
              description: '服用后可缓缓恢复体力与伤势。',
              stackable: true,
              consumable: true,
              value: 20,
              castMs: 850,
              use: [
                { addStat: { stat: hpStat, amount: 45 } },
                { text: '药力缓缓化开，周身舒泰许多。' },
              ],
            }
          : {
              id,
              name: '神秘信物',
              rarity: 'epic',
              description: '可用于解开机关或作为任务凭证。',
              stackable: false,
              value: 0,
            };

    onChange(
      appendArrayRecord(files, 'items/core.yaml', 'items', template, 'items'),
    );
    setSelectedId(id);
  }

  const modifiers = Array.isArray(active?.data.modifiers)
    ? (active!.data.modifiers as Array<{ stat: string; add?: number; mul?: number }>)
    : [];

  return (
    <div className="studio-split-pane">
      <aside className="studio-list-col">
        <div className="studio-list-actions">
          <button
            type="button"
            className="btn btn-xs btn-primary"
            onClick={() => handleAddPreset('weapon')}
          >
            + 兵器
          </button>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => handleAddPreset('consumable')}
          >
            + 读条药剂
          </button>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => handleAddPreset('token')}
          >
            + 道具信物
          </button>
        </div>

        <ul className="studio-entity-list" aria-label="物品列表">
          {items.map((it) => {
            const id = String(it.data.id);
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
                  <strong>{String(it.data.name ?? id)}</strong>
                  <span>{String(it.data.rarity ?? 'common')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="studio-right-col">
        {!active ? (
          <p className="empty-hint">暂无物品，点击左侧新增。</p>
        ) : (
          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-card-title">编辑物品：{String(active.data.name)}</h3>
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={() =>
                  onChange(deleteArrayRecord(files, active.file, 'items', active.index))
                }
              >
                删除物品
              </button>
            </div>

            <div className="studio-form-grid">
              <label className="studio-field">
                <span>物品 ID</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.id ?? '')}
                  onChange={(e) => patchActive({ id: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>物品名称</span>
                <input
                  type="text"
                  className="text-input"
                  aria-label="编辑物品名称"
                  value={String(active.data.name ?? '')}
                  onChange={(e) => patchActive({ name: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>稀有度</span>
                <select
                  className="text-input"
                  value={String(active.data.rarity ?? 'common')}
                  onChange={(e) => patchActive({ rarity: e.target.value })}
                >
                  <option value="common">凡品 (common)</option>
                  <option value="uncommon">良品 (uncommon)</option>
                  <option value="fine">精品 (fine)</option>
                  <option value="rare">精品/稀有 (rare)</option>
                  <option value="epic">珍品 (epic)</option>
                  <option value="legendary">绝品 (legendary)</option>
                </select>
              </label>
              <label className="studio-field">
                <span>基础售价</span>
                <input
                  type="number"
                  min={0}
                  className="text-input"
                  value={Number(active.data.value ?? 0)}
                  onChange={(e) =>
                    patchActive({ value: Math.max(0, Number(e.target.value) || 0) })
                  }
                />
              </label>
              <label className="studio-field">
                <span>装备槽位</span>
                <select
                  className="text-input"
                  value={String(active.data.slot ?? '')}
                  onChange={(e) =>
                    patchActive({ slot: e.target.value || undefined })
                  }
                >
                  <option value="">（不可穿戴）</option>
                  {slots.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {String(s.name ?? s.id)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="studio-field">
                <span>武器模板类型</span>
                <input
                  type="text"
                  className="text-input"
                  placeholder="sword / blade / staff / unarmed"
                  value={String(active.data.weaponType ?? '')}
                  onChange={(e) =>
                    patchActive({ weaponType: e.target.value || undefined })
                  }
                />
              </label>
              <label className="studio-field">
                <span>使用读条毫秒（castMs）</span>
                <input
                  type="number"
                  min={0}
                  step={50}
                  className="text-input"
                  value={
                    active.data.castMs !== undefined ? Number(active.data.castMs) : ''
                  }
                  placeholder="0（瞬发）"
                  onChange={(e) =>
                    patchActive({
                      castMs: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                />
              </label>
            </div>

            <div className="studio-check-grid">
              <label className="studio-check-chip">
                <input
                  type="checkbox"
                  checked={Boolean(active.data.stackable)}
                  onChange={(e) => patchActive({ stackable: e.target.checked })}
                />
                <span>可堆叠</span>
              </label>
              <label className="studio-check-chip">
                <input
                  type="checkbox"
                  checked={Boolean(active.data.consumable)}
                  onChange={(e) => patchActive({ consumable: e.target.checked })}
                />
                <span>使用后消耗</span>
              </label>
            </div>

            <label className="studio-field">
              <span>物品描述</span>
              <textarea
                rows={3}
                className="script-textarea"
                aria-label="编辑物品描述"
                value={String(active.data.description ?? '')}
                onChange={(e) => patchActive({ description: e.target.value })}
              />
            </label>

            <div className="studio-subhead">
              <strong>属性加成词条（{modifiers.length}）</strong>
              {stats.length > 0 && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    patchActive({
                      modifiers: [
                        ...modifiers,
                        { stat: String(stats[0]!.id), add: 2 },
                      ],
                    })
                  }
                >
                  + 添加加成
                </button>
              )}
            </div>
            {modifiers.map((mod, idx) => (
              <div key={idx} className="studio-inline-row">
                <select
                  className="text-input"
                  value={mod.stat}
                  onChange={(e) => {
                    const next = [...modifiers];
                    next[idx] = { ...mod, stat: e.target.value };
                    patchActive({ modifiers: next });
                  }}
                >
                  {stats.map((s) => (
                    <option key={String(s.id)} value={String(s.id)}>
                      {String(s.name ?? s.id)}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  className="text-input studio-input-xs"
                  aria-label={`词条数值 ${idx + 1}`}
                  value={Number(mod.add ?? 0)}
                  onChange={(e) => {
                    const next = [...modifiers];
                    next[idx] = { ...mod, add: Number(e.target.value) || 0 };
                    patchActive({ modifiers: next });
                  }}
                />
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  onClick={() =>
                    patchActive({
                      modifiers: modifiers.filter((_, i) => i !== idx),
                    })
                  }
                >
                  删
                </button>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
