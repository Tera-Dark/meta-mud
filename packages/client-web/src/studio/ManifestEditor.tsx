import { useMemo } from 'react';
import type { WorldFiles } from '@mud/content-schema';
import {
  STUDIO_THEME_PRESETS,
  collectArrayRecords,
  getManifestFileKey,
  readYamlSafe,
  writeYamlFile,
} from './studioHelpers';

export interface StudioTabProps {
  files: WorldFiles;
  onChange(nextFiles: WorldFiles): void;
}

export function ManifestEditor({ files, onChange }: StudioTabProps) {
  const manifestKey = getManifestFileKey(files);
  const manifest = readYamlSafe<Record<string, unknown>>(files, manifestKey) ?? {};
  const theme = (manifest.theme as Record<string, unknown> | undefined) ?? {};
  const colors = (theme.colors as Record<string, string> | undefined) ?? {};
  const terms = (manifest.terms as Record<string, string> | undefined) ?? {};
  const start = (manifest.start as Record<string, unknown> | undefined) ?? {};
  const time = (manifest.time as Record<string, unknown> | undefined) ?? {};

  const rooms = useMemo(
    () => collectArrayRecords<Record<string, unknown>>(files, 'maps', 'rooms'),
    [files],
  );
  const stats = Array.isArray(manifest.stats)
    ? (manifest.stats as Record<string, unknown>[])
    : [];

  function patchManifest(patch: Record<string, unknown>) {
    onChange(writeYamlFile(files, manifestKey, { ...manifest, ...patch }));
  }

  function patchColor(key: string, value: string) {
    patchManifest({
      theme: {
        ...theme,
        colors: { ...colors, [key]: value },
      },
    });
  }

  function applyPreset(presetColors: Record<string, string>) {
    patchManifest({
      theme: {
        ...theme,
        colors: { ...presetColors },
      },
    });
  }

  function patchTerm(key: string, value: string) {
    const nextTerms = { ...terms };
    if (value.trim() === '') {
      delete nextTerms[key];
    } else {
      nextTerms[key] = value;
    }
    patchManifest({ terms: nextTerms });
  }

  const termFields: Array<[string, string, string]> = [
    ['character', '人物页/概念名称', '人物'],
    ['skills', '武学/技能概念', '武学'],
    ['inventory', '行囊/背包概念', '行囊'],
    ['quests', '任务概念', '任务'],
    ['clues', '线索概念', '线索'],
    ['hp', '生命/血条名称', '气血'],
    ['money', '货币名称', '银两'],
  ];

  return (
    <div className="studio-pane">
      <section className="studio-card">
        <h3 className="studio-card-title">世界观基本设定</h3>
        <div className="studio-form-grid">
          <label className="studio-field">
            <span>世界 ID</span>
            <input
              type="text"
              className="text-input"
              aria-label="世界 ID"
              value={String(manifest.id ?? '')}
              onChange={(e) => patchManifest({ id: e.target.value })}
            />
          </label>
          <label className="studio-field">
            <span>世界名称</span>
            <input
              type="text"
              className="text-input"
              aria-label="世界名称"
              value={String(manifest.name ?? '')}
              onChange={(e) => patchManifest({ name: e.target.value })}
            />
          </label>
          <label className="studio-field">
            <span>版本号</span>
            <input
              type="text"
              className="text-input"
              aria-label="版本号"
              value={String(manifest.version ?? '1.0.0')}
              onChange={(e) => patchManifest({ version: e.target.value })}
            />
          </label>
          <label className="studio-field">
            <span>地图揭秘方式</span>
            <select
              className="text-input"
              aria-label="地图揭秘方式"
              value={String(manifest.mapReveal ?? 'all')}
              onChange={(e) => patchManifest({ mapReveal: e.target.value })}
            >
              <option value="all">默认解锁全部可达地名（all）</option>
              <option value="fog">传统迷雾，踏足后显示（fog）</option>
            </select>
          </label>
          <label className="studio-field">
            <span>初始出生房间</span>
            <select
              className="text-input"
              aria-label="初始出生房间"
              value={String(start.room ?? '')}
              onChange={(e) =>
                patchManifest({ start: { ...start, room: e.target.value } })
              }
            >
              {rooms.map((r) => (
                <option key={String(r.data.id)} value={String(r.data.id)}>
                  {String(r.data.name ?? r.data.id)} ({String(r.data.id)})
                </option>
              ))}
            </select>
          </label>
          <label className="studio-field">
            <span>通用货币属性（currencyStat）</span>
            <select
              className="text-input"
              aria-label="通用货币属性"
              value={String(manifest.currencyStat ?? '')}
              onChange={(e) =>
                patchManifest({
                  currencyStat: e.target.value || undefined,
                })
              }
            >
              <option value="">（不启用货币）</option>
              {stats
                .filter((s) => s.kind === 'base')
                .map((s) => (
                  <option key={String(s.id)} value={String(s.id)}>
                    {String(s.name ?? s.id)}
                  </option>
                ))}
            </select>
          </label>
        </div>

        <label className="studio-field">
          <span>世界简介</span>
          <textarea
            rows={3}
            className="script-textarea"
            aria-label="世界简介"
            value={String(manifest.description ?? '')}
            onChange={(e) => patchManifest({ description: e.target.value })}
          />
        </label>
      </section>

      <section className="studio-card">
        <div className="studio-card-head">
          <h3 className="studio-card-title">视觉主题一键换肤（L0–L5 自动联动）</h3>
          <div className="studio-btn-row">
            {STUDIO_THEME_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className="btn btn-sm"
                onClick={() => applyPreset(preset.colors)}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
        <div className="studio-color-grid">
          {(
            [
              ['paper', '纸面底色'],
              ['paperDeep', '深层槽底'],
              ['ink', '正文墨色'],
              ['inkLight', '次要墨色'],
              ['accent', '印章主强调'],
              ['gold', '典雅金点缀'],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="studio-color-item">
              <span>{label}</span>
              <div className="studio-color-inputs">
                <input
                  type="color"
                  value={
                    colors[k] && colors[k].startsWith('#') && colors[k].length === 7
                      ? colors[k]
                      : '#a8322d'
                  }
                  onChange={(e) => patchColor(k, e.target.value)}
                />
                <input
                  type="text"
                  className="text-input studio-input-xs"
                  value={colors[k] ?? ''}
                  placeholder="默认"
                  onChange={(e) => patchColor(k, e.target.value)}
                />
              </div>
            </label>
          ))}
        </div>
      </section>

      <section className="studio-card">
        <h3 className="studio-card-title">世界观术语替换（无世界观硬编码）</h3>
        <div className="studio-form-grid">
          {termFields.map(([key, label, ph]) => (
            <label key={key} className="studio-field">
              <span>{label}</span>
              <input
                type="text"
                className="text-input"
                placeholder={ph}
                value={terms[key] ?? ''}
                onChange={(e) => patchTerm(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      <section className="studio-card">
        <h3 className="studio-card-title">时辰与时间节奏</h3>
        <div className="studio-form-grid">
          <label className="studio-field">
            <span>每小时脉冲数（ticksPerHour）</span>
            <input
              type="number"
              min={1}
              className="text-input"
              value={Number(time.ticksPerHour ?? 12)}
              onChange={(e) =>
                patchManifest({
                  time: {
                    ...time,
                    ticksPerHour: Math.max(1, Number(e.target.value) || 1),
                  },
                })
              }
            />
          </label>
          <label className="studio-field">
            <span>开局起始时辰索引</span>
            <input
              type="number"
              min={0}
              className="text-input"
              value={Number(time.startHour ?? 0)}
              onChange={(e) =>
                patchManifest({
                  time: {
                    ...time,
                    startHour: Math.max(0, Number(e.target.value) || 0),
                  },
                })
              }
            />
          </label>
          <label className="studio-field">
            <span>时辰名称（逗号分隔）</span>
            <input
              type="text"
              className="text-input"
              value={
                Array.isArray(time.hourNames)
                  ? (time.hourNames as string[]).join('，')
                  : ''
              }
              onChange={(e) =>
                patchManifest({
                  time: {
                    ...time,
                    hourNames: e.target.value
                      .split(/[,，\s]+/)
                      .map((s) => s.trim())
                      .filter(Boolean),
                  },
                })
              }
            />
          </label>
        </div>
      </section>
    </div>
  );
}
