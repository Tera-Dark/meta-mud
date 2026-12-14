import { useMemo, useState } from 'react';
import {
  appendArrayRecord,
  collectArrayRecords,
  deleteArrayRecord,
  replaceArrayRecord,
} from './studioHelpers';
import type { StudioTabProps } from './ManifestEditor';

export function NpcsEditor({ files, onChange }: StudioTabProps) {
  const npcs = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'npcs', 'npcs'),
    [files],
  );
  const dialogues = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'dialogues', 'dialogues'),
    [files],
  );
  const items = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'items', 'items'),
    [files],
  );

  const [selectedId, setSelectedId] = useState<string>(() =>
    String(npcs[0]?.data.id ?? ''),
  );

  const active =
    npcs.find((n) => String(n.data.id) === selectedId) ?? npcs[0];

  function patchActive(patch: Record<string, unknown>) {
    if (!active) return;
    onChange(
      replaceArrayRecord(files, active.file, 'npcs', active.index, {
        ...active.data,
        ...patch,
      }),
    );
  }

  function handleAddNpc() {
    const id = `npc.c_${Date.now().toString(36).slice(-5)}`;
    onChange(
      appendArrayRecord(
        files,
        'npcs/core.yaml',
        'npcs',
        {
          id,
          name: '新江湖客',
          title: '过路豪侠',
          role: '江湖人士',
          description: '一位新出现在此方天地的自定义人物。',
          greetings: [{ text: '阁下有礼，可愿交流几招或讨杯水喝？' }],
          combat: {
            hp: 90,
            energy: 60,
            attack: 12,
            defense: 4,
            dodge: 3,
            weaponType: 'unarmed',
            weaponName: '空手',
            sparAllowed: true,
            moves: [
              {
                id: `${id}_hit`,
                name: '迎面一击',
                power: 1.0,
                anim: 'palm',
                text: '{attacker}上步一掌击向{defender}！',
              },
            ],
          },
        },
        'npcs',
      ),
    );
    setSelectedId(id);
  }

  const combat = (active?.data.combat as Record<string, unknown> | undefined) ?? null;
  const shop = (active?.data.shop as Record<string, unknown> | undefined) ?? null;
  const shopItems = Array.isArray(shop?.items)
    ? (shop!.items as Array<{ item: string; price: number }>)
    : [];
  const greetings = Array.isArray(active?.data.greetings)
    ? (active!.data.greetings as Array<{ text: string }>)
    : [];
  const combatMoves = Array.isArray(combat?.moves)
    ? (combat!.moves as Record<string, unknown>[])
    : [];

  return (
    <div className="studio-split-pane">
      <aside className="studio-list-col">
        <div className="studio-list-actions">
          <button
            type="button"
            className="btn btn-xs btn-primary"
            onClick={handleAddNpc}
          >
            + 新增人物
          </button>
        </div>

        <ul className="studio-entity-list" aria-label="人物列表">
          {npcs.map((n) => {
            const id = String(n.data.id);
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
                  <strong>{String(n.data.name ?? id)}</strong>
                  <span>{String(n.data.role ?? n.data.title ?? 'NPC')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      <div className="studio-right-col">
        {!active ? (
          <p className="empty-hint">暂无人物，点击左侧新增。</p>
        ) : (
          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-card-title">编辑人物：{String(active.data.name)}</h3>
              <button
                type="button"
                className="btn btn-xs btn-danger"
                onClick={() =>
                  onChange(deleteArrayRecord(files, active.file, 'npcs', active.index))
                }
              >
                删除人物
              </button>
            </div>

            <div className="studio-form-grid">
              <label className="studio-field">
                <span>人物 ID</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.id ?? '')}
                  onChange={(e) => patchActive({ id: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>姓名</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.name ?? '')}
                  onChange={(e) => patchActive({ name: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>称号（title）</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.title ?? '')}
                  onChange={(e) =>
                    patchActive({ title: e.target.value || undefined })
                  }
                />
              </label>
              <label className="studio-field">
                <span>身份标签（role）</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.role ?? '')}
                  onChange={(e) =>
                    patchActive({ role: e.target.value || undefined })
                  }
                />
              </label>
              <label className="studio-field">
                <span>绑定对话树</span>
                <select
                  className="text-input"
                  value={String(active.data.dialogue ?? '')}
                  onChange={(e) =>
                    patchActive({ dialogue: e.target.value || undefined })
                  }
                >
                  <option value="">（无对话树）</option>
                  {dialogues.map((d) => (
                    <option key={String(d.data.id)} value={String(d.data.id)}>
                      {String(d.data.id)}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="studio-field">
              <span>默认问候语</span>
              <input
                type="text"
                className="text-input"
                value={String(greetings[0]?.text ?? '')}
                onChange={(e) =>
                  patchActive({
                    greetings: e.target.value ? [{ text: e.target.value }] : undefined,
                  })
                }
              />
            </label>

            <label className="studio-field">
              <span>人物详述</span>
              <textarea
                rows={3}
                className="script-textarea"
                value={String(active.data.description ?? '')}
                onChange={(e) => patchActive({ description: e.target.value })}
              />
            </label>

            <div className="studio-subhead">
              <strong>商铺货架</strong>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() =>
                  patchActive({
                    shop: shop
                      ? undefined
                      : {
                          sellRate: 0.5,
                          items:
                            items[0] !== undefined
                              ? [{ item: String(items[0].data.id), price: 20 }]
                              : [],
                        },
                  })
                }
              >
                {shop ? '关闭商铺' : '开启商铺'}
              </button>
            </div>
            {shop && (
              <div className="studio-subbox">
                <div className="studio-subhead">
                  <span>在售商品（{shopItems.length}）</span>
                  {items.length > 0 && (
                    <button
                      type="button"
                      className="btn btn-xs"
                      onClick={() =>
                        patchActive({
                          shop: {
                            ...shop,
                            items: [
                              ...shopItems,
                              { item: String(items[0]!.data.id), price: 25 },
                            ],
                          },
                        })
                      }
                    >
                      + 上架商品
                    </button>
                  )}
                </div>
                {shopItems.map((si, idx) => (
                  <div key={idx} className="studio-inline-row">
                    <select
                      className="text-input"
                      value={si.item}
                      onChange={(e) => {
                        const next = [...shopItems];
                        next[idx] = { ...si, item: e.target.value };
                        patchActive({ shop: { ...shop, items: next } });
                      }}
                    >
                      {items.map((it) => (
                        <option key={String(it.data.id)} value={String(it.data.id)}>
                          {String(it.data.name ?? it.data.id)}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      className="text-input studio-input-xs"
                      value={si.price}
                      onChange={(e) => {
                        const next = [...shopItems];
                        next[idx] = {
                          ...si,
                          price: Math.max(0, Number(e.target.value) || 0),
                        };
                        patchActive({ shop: { ...shop, items: next } });
                      }}
                    />
                    <button
                      type="button"
                      className="btn btn-xs btn-danger"
                      onClick={() =>
                        patchActive({
                          shop: {
                            ...shop,
                            items: shopItems.filter((_, i) => i !== idx),
                          },
                        })
                      }
                    >
                      删
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="studio-subhead">
              <strong>战斗参数与招式</strong>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() =>
                  patchActive({
                    combat: combat
                      ? undefined
                      : {
                          hp: 90,
                          energy: 60,
                          attack: 12,
                          defense: 4,
                          dodge: 3,
                          weaponType: 'unarmed',
                          weaponName: '空手',
                          sparAllowed: true,
                          moves: [
                            {
                              id: 'm_hit',
                              name: '顺手一击',
                              power: 1,
                              anim: 'palm',
                              text: '{attacker}纵身一招击向{defender}！',
                            },
                          ],
                        },
                  })
                }
              >
                {combat ? '移除战斗能力' : '启用战斗能力'}
              </button>
            </div>
            {combat && (
              <div className="studio-subbox">
                <div className="studio-form-grid">
                  <label className="studio-field">
                    <span>气血</span>
                    <input
                      type="number"
                      className="text-input"
                      value={Number(combat.hp ?? 80)}
                      onChange={(e) =>
                        patchActive({
                          combat: { ...combat, hp: Number(e.target.value) || 1 },
                        })
                      }
                    />
                  </label>
                  <label className="studio-field">
                    <span>攻击</span>
                    <input
                      type="number"
                      className="text-input"
                      value={Number(combat.attack ?? 10)}
                      onChange={(e) =>
                        patchActive({
                          combat: { ...combat, attack: Number(e.target.value) || 1 },
                        })
                      }
                    />
                  </label>
                  <label className="studio-field">
                    <span>防御</span>
                    <input
                      type="number"
                      className="text-input"
                      value={Number(combat.defense ?? 0)}
                      onChange={(e) =>
                        patchActive({
                          combat: {
                            ...combat,
                            defense: Number(e.target.value) || 0,
                          },
                        })
                      }
                    />
                  </label>
                  <label className="studio-field">
                    <span>武器模板</span>
                    <input
                      type="text"
                      className="text-input"
                      value={String(combat.weaponType ?? 'unarmed')}
                      onChange={(e) =>
                        patchActive({
                          combat: { ...combat, weaponType: e.target.value },
                        })
                      }
                    />
                  </label>
                </div>
                <div className="studio-check-grid">
                  <label className="studio-check-chip">
                    <input
                      type="checkbox"
                      checked={combat.sparAllowed !== false}
                      onChange={(e) =>
                        patchActive({
                          combat: { ...combat, sparAllowed: e.target.checked },
                        })
                      }
                    />
                    <span>允许点到为止切磋</span>
                  </label>
                  <label className="studio-check-chip">
                    <input
                      type="checkbox"
                      checked={Boolean(combat.hostile)}
                      onChange={(e) =>
                        patchActive({
                          combat: { ...combat, hostile: e.target.checked },
                        })
                      }
                    />
                    <span>允许生死较量</span>
                  </label>
                </div>
                <div className="studio-subhead">
                  <span>NPC 招式（{combatMoves.length}，支持蓄力大招）</span>
                  <button
                    type="button"
                    className="btn btn-xs"
                    onClick={() =>
                      patchActive({
                        combat: {
                          ...combat,
                          moves: [
                            ...combatMoves,
                            {
                              id: `npc_m_${combatMoves.length + 1}`,
                              name: '蓄势重击',
                              power: 1.8,
                              chargeTurns: 1,
                              interruptThreshold: 18,
                              anim: 'heavy',
                              text: '{attacker}沉腰蓄势猛砸向{defender}！',
                            },
                          ],
                        },
                      })
                    }
                  >
                    + 加蓄力招
                  </button>
                </div>
                {combatMoves.map((mv, idx) => (
                  <div key={idx} className="studio-inline-row">
                    <input
                      type="text"
                      className="text-input"
                      value={String(mv.name ?? '')}
                      onChange={(e) => {
                        const next = [...combatMoves];
                        next[idx] = { ...mv, name: e.target.value };
                        patchActive({ combat: { ...combat, moves: next } });
                      }}
                    />
                    <input
                      type="number"
                      step={0.1}
                      className="text-input studio-input-xs"
                      title="威力倍率"
                      value={Number(mv.power ?? 1)}
                      onChange={(e) => {
                        const next = [...combatMoves];
                        next[idx] = {
                          ...mv,
                          power: Number(e.target.value) || 1,
                        };
                        patchActive({ combat: { ...combat, moves: next } });
                      }}
                    />
                    <input
                      type="number"
                      min={0}
                      className="text-input studio-input-xs"
                      title="蓄力回合"
                      placeholder="蓄回合"
                      value={mv.chargeTurns ? Number(mv.chargeTurns) : ''}
                      onChange={(e) => {
                        const next = [...combatMoves];
                        next[idx] = {
                          ...mv,
                          chargeTurns: e.target.value
                            ? Number(e.target.value)
                            : undefined,
                        };
                        patchActive({ combat: { ...combat, moves: next } });
                      }}
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
