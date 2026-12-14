import { useMemo, useState } from 'react';
import {
  collectArrayRecords,
  createConnectedRoom,
  deleteArrayRecord,
  listCategoryFiles,
  readYamlSafe,
  replaceArrayRecord,
  writeYamlFile,
} from './studioHelpers';
import type { StudioTabProps } from './ManifestEditor';

const DIRS = ['西北', '北', '东北', '西', '东', '西南', '南', '东南', '上', '下'];

export function MapEditor({ files, onChange }: StudioTabProps) {
  const rooms = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'maps', 'rooms'),
    [files],
  );
  const npcs = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'npcs', 'npcs'),
    [files],
  );
  const items = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'items', 'items'),
    [files],
  );
  const mapFiles = listCategoryFiles(files, 'maps');

  const [selectedRoomId, setSelectedRoomId] = useState<string>(
    () => String(rooms[0]?.data.id ?? ''),
  );
  const [newRoomDir, setNewRoomDir] = useState('东');
  const [newRoomName, setNewRoomName] = useState('');

  const active =
    rooms.find((r) => String(r.data.id) === selectedRoomId) ?? rooms[0];

  const activeAreaDoc = active
    ? readYamlSafe<Record<string, unknown>>(files, active.file)
    : mapFiles[0]
      ? readYamlSafe<Record<string, unknown>>(files, mapFiles[0])
      : null;

  const bounds = useMemo(() => {
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    rooms.forEach((r, idx) => {
      const pos = r.data.pos as { x?: number; y?: number } | undefined;
      const x = typeof pos?.x === 'number' ? pos.x : idx;
      const y = typeof pos?.y === 'number' ? pos.y : 0;
      if (idx === 0 || x < minX) minX = x;
      if (idx === 0 || x > maxX) maxX = x;
      if (idx === 0 || y < minY) minY = y;
      if (idx === 0 || y > maxY) maxY = y;
    });
    const spanX = Math.max(1, maxX - minX);
    const spanY = Math.max(1, maxY - minY);
    return { minX, minY, spanX, spanY };
  }, [rooms]);

  function getRoomXY(r: Record<string, unknown>, idx: number) {
    const pos = r.pos as { x?: number; y?: number } | undefined;
    const x = typeof pos?.x === 'number' ? pos.x : idx;
    const y = typeof pos?.y === 'number' ? pos.y : 0;
    const leftPct = 14 + ((x - bounds.minX) / bounds.spanX) * 72;
    const topPct = 18 + ((y - bounds.minY) / bounds.spanY) * 64;
    return { x, y, leftPct, topPct };
  }

  function patchActiveRoom(patch: Record<string, unknown>) {
    if (!active) return;
    onChange(
      replaceArrayRecord(files, active.file, 'rooms', active.index, {
        ...active.data,
        ...patch,
      }),
    );
  }

  function handleQuickCreateConnected() {
    if (!active) return;
    const label = newRoomName.trim() || `${String(active.data.name ?? '新地')}${newRoomDir}侧`;
    const newId = `room.n_${Date.now().toString(36).slice(-5)}`;
    const next = createConnectedRoom(
      files,
      active.file,
      active.index,
      newRoomDir,
      label,
      newId,
    );
    onChange(next);
    setNewRoomName('');
    setSelectedRoomId(newId);
  }

  const exits = Array.isArray(active?.data.exits)
    ? (active!.data.exits as Record<string, unknown>[])
    : [];
  const roomNpcs = Array.isArray(active?.data.npcs)
    ? (active!.data.npcs as string[])
    : [];
  const roomItems = Array.isArray(active?.data.items)
    ? (active!.data.items as Array<{ item: string; count?: number }>)
    : [];

  return (
    <div className="studio-split-pane">
      <div className="studio-left-col">
        <section className="studio-card">
          <div className="studio-card-head">
            <h3 className="studio-card-title">交互式 2D 拓扑画布（{rooms.length} 房间）</h3>
            {Boolean(activeAreaDoc?.area) && (
              <span className="clue-category-tag">
                区域：{String((activeAreaDoc!.area as Record<string, unknown>).name ?? '')}
              </span>
            )}
          </div>

          <div className="studio-map-canvas" role="region" aria-label="世界拓扑画布">
            <svg className="minimap-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
              {rooms.flatMap((r, idx) => {
                const fromPt = getRoomXY(r.data, idx);
                const rExits = Array.isArray(r.data.exits)
                  ? (r.data.exits as Record<string, unknown>[])
                  : [];
                return rExits.map((ex, eIdx) => {
                  const targetIdx = rooms.findIndex(
                    (cand) => String(cand.data.id) === String(ex.to),
                  );
                  if (targetIdx < 0) return null;
                  const toPt = getRoomXY(rooms[targetIdx]!.data, targetIdx);
                  return (
                    <line
                      key={`${String(r.data.id)}-${eIdx}`}
                      x1={fromPt.leftPct}
                      y1={fromPt.topPct}
                      x2={toPt.leftPct}
                      y2={toPt.topPct}
                      className="minimap-edge minimap-edge-discovered"
                    />
                  );
                });
              })}
            </svg>

            {rooms.map((r, idx) => {
              const id = String(r.data.id);
              const { leftPct, topPct } = getRoomXY(r.data, idx);
              const isSelected = active && String(active.data.id) === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={
                    isSelected
                      ? 'minimap-node minimap-node-current'
                      : 'minimap-node minimap-node-visited'
                  }
                  style={{ left: `${leftPct}%`, top: `${topPct}%` }}
                  onClick={() => setSelectedRoomId(id)}
                >
                  {String(r.data.name ?? id)}
                </button>
              );
            })}
          </div>

          {active && (
            <div className="studio-quick-expand">
              <span className="studio-sub-label">从「{String(active.data.name)}」向：</span>
              <select
                className="text-input studio-input-xs"
                aria-label="新房间方位"
                value={newRoomDir}
                onChange={(e) => setNewRoomDir(e.target.value)}
              >
                {DIRS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
              <input
                type="text"
                className="text-input"
                aria-label="相连新房间名称"
                placeholder="输入新房间名称…"
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={handleQuickCreateConnected}
              >
                + 新建并双向相连
              </button>
            </div>
          )}
        </section>

        {Boolean(activeAreaDoc?.area) && active && (
          <section className="studio-card">
            <h3 className="studio-card-title">所属区域信息（{active.file}）</h3>
            <div className="studio-form-grid">
              <label className="studio-field">
                <span>区域名称</span>
                <input
                  type="text"
                  className="text-input"
                  value={String((activeAreaDoc!.area as Record<string, unknown>).name ?? '')}
                  onChange={(e) =>
                    onChange(
                      writeYamlFile(files, active.file, {
                        ...activeAreaDoc,
                        area: {
                          ...(activeAreaDoc!.area as Record<string, unknown>),
                          name: e.target.value,
                        },
                      }),
                    )
                  }
                />
              </label>
              <label className="studio-field">
                <span>区域描述</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(
                    (activeAreaDoc!.area as Record<string, unknown>).description ?? '',
                  )}
                  onChange={(e) =>
                    onChange(
                      writeYamlFile(files, active.file, {
                        ...activeAreaDoc,
                        area: {
                          ...(activeAreaDoc!.area as Record<string, unknown>),
                          description: e.target.value,
                        },
                      }),
                    )
                  }
                />
              </label>
            </div>
          </section>
        )}
      </div>

      <div className="studio-right-col">
        {!active ? (
          <p className="empty-hint">暂无房间。</p>
        ) : (
          <section className="studio-card">
            <div className="studio-card-head">
              <h3 className="studio-card-title">编辑房间：{String(active.data.name)}</h3>
              {rooms.length > 1 && (
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  onClick={() => {
                    onChange(deleteArrayRecord(files, active.file, 'rooms', active.index));
                  }}
                >
                  删除房间
                </button>
              )}
            </div>

            <div className="studio-form-grid">
              <label className="studio-field">
                <span>房间 ID</span>
                <input
                  type="text"
                  className="text-input"
                  value={String(active.data.id ?? '')}
                  onChange={(e) => patchActiveRoom({ id: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>房间名称</span>
                <input
                  type="text"
                  className="text-input"
                  aria-label="当前房间名称"
                  value={String(active.data.name ?? '')}
                  onChange={(e) => patchActiveRoom({ name: e.target.value })}
                />
              </label>
              <label className="studio-field">
                <span>网格 X 坐标</span>
                <input
                  type="number"
                  className="text-input"
                  value={Number((active.data.pos as { x?: number } | undefined)?.x ?? 0)}
                  onChange={(e) =>
                    patchActiveRoom({
                      pos: {
                        x: Number(e.target.value) || 0,
                        y: Number((active.data.pos as { y?: number } | undefined)?.y ?? 0),
                      },
                    })
                  }
                />
              </label>
              <label className="studio-field">
                <span>网格 Y 坐标</span>
                <input
                  type="number"
                  className="text-input"
                  value={Number((active.data.pos as { y?: number } | undefined)?.y ?? 0)}
                  onChange={(e) =>
                    patchActiveRoom({
                      pos: {
                        x: Number((active.data.pos as { x?: number } | undefined)?.x ?? 0),
                        y: Number(e.target.value) || 0,
                      },
                    })
                  }
                />
              </label>
            </div>

            <label className="studio-field">
              <span>环境描述</span>
              <textarea
                rows={3}
                className="script-textarea"
                aria-label="房间环境描述"
                value={String(active.data.description ?? '')}
                onChange={(e) => patchActiveRoom({ description: e.target.value })}
              />
            </label>

            <div className="studio-subhead">
              <strong>出口通路（{exits.length}）</strong>
              <button
                type="button"
                className="btn btn-xs"
                onClick={() =>
                  patchActiveRoom({
                    exits: [
                      ...exits,
                      { dir: '北', to: String(rooms[0]?.data.id ?? '') },
                    ],
                  })
                }
              >
                + 新增出口
              </button>
            </div>
            {exits.map((ex, idx) => (
              <div key={idx} className="studio-inline-row">
                <select
                  className="text-input studio-input-xs"
                  value={String(ex.dir ?? '北')}
                  onChange={(e) => {
                    const next = [...exits];
                    next[idx] = { ...ex, dir: e.target.value };
                    patchActiveRoom({ exits: next });
                  }}
                >
                  {DIRS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
                <select
                  className="text-input"
                  value={String(ex.to ?? '')}
                  onChange={(e) => {
                    const next = [...exits];
                    next[idx] = { ...ex, to: e.target.value };
                    patchActiveRoom({ exits: next });
                  }}
                >
                  {rooms.map((cand) => (
                    <option key={String(cand.data.id)} value={String(cand.data.id)}>
                      {String(cand.data.name ?? cand.data.id)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="text-input"
                  placeholder="受阻提示（可选）"
                  value={String(ex.blockedText ?? '')}
                  onChange={(e) => {
                    const next = [...exits];
                    next[idx] = {
                      ...ex,
                      blockedText: e.target.value || undefined,
                    };
                    patchActiveRoom({ exits: next });
                  }}
                />
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  onClick={() =>
                    patchActiveRoom({
                      exits: exits.filter((_, i) => i !== idx),
                    })
                  }
                >
                  删
                </button>
              </div>
            ))}

            <div className="studio-subhead">
              <strong>场景人物挂载</strong>
            </div>
            <div className="studio-check-grid">
              {npcs.map((n) => {
                const nid = String(n.data.id);
                const checked = roomNpcs.includes(nid);
                return (
                  <label key={nid} className="studio-check-chip">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        patchActiveRoom({
                          npcs: e.target.checked
                            ? [...roomNpcs, nid]
                            : roomNpcs.filter((x) => x !== nid),
                        });
                      }}
                    />
                    <span>{String(n.data.name ?? nid)}</span>
                  </label>
                );
              })}
            </div>

            <div className="studio-subhead">
              <strong>地面物品（{roomItems.length}）</strong>
              {items.length > 0 && (
                <button
                  type="button"
                  className="btn btn-xs"
                  onClick={() =>
                    patchActiveRoom({
                      items: [
                        ...roomItems,
                        { item: String(items[0]!.data.id), count: 1 },
                      ],
                    })
                  }
                >
                  + 放置物品
                </button>
              )}
            </div>
            {roomItems.map((ri, idx) => (
              <div key={idx} className="studio-inline-row">
                <select
                  className="text-input"
                  value={ri.item}
                  onChange={(e) => {
                    const next = [...roomItems];
                    next[idx] = { ...ri, item: e.target.value };
                    patchActiveRoom({ items: next });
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
                  min={1}
                  className="text-input studio-input-xs"
                  value={ri.count ?? 1}
                  onChange={(e) => {
                    const next = [...roomItems];
                    next[idx] = {
                      ...ri,
                      count: Math.max(1, Number(e.target.value) || 1),
                    };
                    patchActiveRoom({ items: next });
                  }}
                />
                <button
                  type="button"
                  className="btn btn-xs btn-danger"
                  onClick={() =>
                    patchActiveRoom({
                      items: roomItems.filter((_, i) => i !== idx),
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
