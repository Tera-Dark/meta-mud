import { type ChangeEvent, useEffect, useRef, useState } from 'react';
import { type CompileResult, compileWorld } from '@mud/content-schema';
import type { WorldBundle } from '@mud/engine-core';
import { ModalSheet } from '../components/ModalSheet';
import {
  loadOnlinePrefs,
  normalizeServerUrl,
  saveOnlinePrefs,
} from '../persistence/onlineStore';
import '../theme/styles/studio.css';
import {
  type ProjectPresetKind,
  type StoredWorldProject,
  createProjectFromPreset,
  deleteCustomProject,
  exportProjectJson,
  extractWorldMeta,
  importProjectJson,
  saveCustomProject,
} from '../persistence/worldProjectStore';
import { ItemsEditor } from './ItemsEditor';
import { ManifestEditor } from './ManifestEditor';
import { MapEditor } from './MapEditor';
import { NarrativeEditor } from './NarrativeEditor';
import { NpcsEditor } from './NpcsEditor';
import { RawYamlEditor } from './RawYamlEditor';
import { SkillsEditor } from './SkillsEditor';
import { StatsLifecycleEditor } from './StatsLifecycleEditor';

export interface WorldStudioScreenProps {
  projects: StoredWorldProject[];
  initialProjectId?: string;
  onProjectsChange(next: StoredWorldProject[]): void;
  onPlayBundle(bundle: WorldBundle): void;
  onBack(): void;
}

type StudioSection =
  | 'manifest'
  | 'stats'
  | 'map'
  | 'items'
  | 'npcs'
  | 'skills'
  | 'narrative'
  | 'yaml';

const STUDIO_SECTIONS: ReadonlyArray<{ id: StudioSection; label: string }> = [
  { id: 'manifest', label: '基础与主题' },
  { id: 'stats', label: '数值与地府' },
  { id: 'map', label: '地图拓扑' },
  { id: 'items', label: '物品装备' },
  { id: 'npcs', label: '人物NPC' },
  { id: 'skills', label: '武学流派' },
  { id: 'narrative', label: '剧情事件' },
  { id: 'yaml', label: 'YAML扩展' },
];

/**
 * 网页端「创世工坊（World Studio）」：全方位可视化世界观开发 + 自由多文件扩展 + 即时 IndexedDB 本地持久化 + 一键试玩。
 */
export function WorldStudioScreen({
  projects,
  initialProjectId,
  onProjectsChange,
  onPlayBundle,
  onBack,
}: WorldStudioScreenProps) {
  const [activeId, setActiveId] = useState<string>(() => {
    if (
      initialProjectId &&
      projects.some((p) => p.projectId === initialProjectId)
    ) {
      return initialProjectId;
    }
    return projects[0]?.projectId ?? '';
  });

  const [section, setSection] = useState<StudioSection>('manifest');
  const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>(
    'saved',
  );
  const [createOpen, setCreateOpen] = useState(projects.length === 0);
  const [newName, setNewName] = useState('新武侠世界');
  const [newPreset, setNewPreset] = useState<ProjectPresetKind>('template');
  const [diagOpen, setDiagOpen] = useState(false);
  const [studioNotice, setStudioNotice] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishServerUrl, setPublishServerUrl] = useState(
    () => loadOnlinePrefs().serverUrl,
  );
  const [publishToken, setPublishToken] = useState(
    () => loadOnlinePrefs().token ?? '',
  );
  const [publishUsername, setPublishUsername] = useState(
    () => loadOnlinePrefs().username ?? '',
  );
  const [publishPassword, setPublishPassword] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const activeProject =
    projects.find((p) => p.projectId === activeId) ?? projects[0] ?? null;

  const isJsdom =
    typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent);

  const [debouncedCompile, setDebouncedCompile] = useState<{
    projectId: string;
    files: StoredWorldProject['files'];
    result: CompileResult;
  } | null>(() =>
    activeProject
      ? {
          projectId: activeProject.projectId,
          files: activeProject.files,
          result: compileWorld(activeProject.files),
        }
      : null,
  );

  useEffect(() => {
    if (!activeProject) {
      return;
    }
    const alreadyMatched =
      debouncedCompile &&
      debouncedCompile.projectId === activeProject.projectId &&
      debouncedCompile.files === activeProject.files;
    if (alreadyMatched) {
      return;
    }

    const switchingProject =
      !debouncedCompile ||
      debouncedCompile.projectId !== activeProject.projectId;
    if (isJsdom || switchingProject) {
      setDebouncedCompile({
        projectId: activeProject.projectId,
        files: activeProject.files,
        result: compileWorld(activeProject.files),
      });
      return;
    }

    const timer = window.setTimeout(() => {
      setDebouncedCompile({
        projectId: activeProject.projectId,
        files: activeProject.files,
        result: compileWorld(activeProject.files),
      });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [activeProject, debouncedCompile, isJsdom]);

  const compiled: CompileResult | null = activeProject
    ? isJsdom
      ? compileWorld(activeProject.files)
      : debouncedCompile && debouncedCompile.projectId === activeProject.projectId
        ? debouncedCompile.result
        : compileWorld(activeProject.files)
    : null;
  const isCompilePending =
    Boolean(activeProject) &&
    !isJsdom &&
    debouncedCompile?.files !== activeProject?.files;

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  async function persistProjectNow(proj: StoredWorldProject) {
    setSaveState('saving');
    try {
      await saveCustomProject(proj);
      setSaveState('saved');
    } catch {
      setSaveState('error');
    }
  }

  function handleUpdateFiles(nextFiles: StoredWorldProject['files']) {
    if (!activeProject) return;
    const updated: StoredWorldProject = {
      ...activeProject,
      updatedAt: Date.now(),
      files: nextFiles,
    };
    const nextList = projects.map((p) =>
      p.projectId === updated.projectId ? updated : p,
    );
    onProjectsChange(nextList);
    setSaveState('saving');
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void persistProjectNow(updated);
    }, 280);
  }

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    const created = createProjectFromPreset(newPreset, newName);
    await saveCustomProject(created);
    const nextList = [created, ...projects];
    onProjectsChange(nextList);
    setActiveId(created.projectId);
    setCreateOpen(false);
    setSaveState('saved');
    setStudioNotice(`已创建「${extractWorldMeta(created.files).worldName}」并保存至本地。`);
  }

  async function handleDeleteCurrent() {
    if (!activeProject) return;
    await deleteCustomProject(activeProject.projectId);
    const nextList = projects.filter(
      (p) => p.projectId !== activeProject.projectId,
    );
    onProjectsChange(nextList);
    setActiveId(nextList[0]?.projectId ?? '');
    if (nextList.length === 0) {
      setCreateOpen(true);
    }
  }

  async function handleImportJson(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const existingIds = projects.map((p) => p.projectId);
      const imported = importProjectJson(text, Date.now(), existingIds);
      const renamedForConflict = existingIds.includes(
        String(
          (JSON.parse(text) as { projectId?: unknown }).projectId ?? '',
        ).trim(),
      );
      await saveCustomProject(imported);
      const nextList = [imported, ...projects];
      onProjectsChange(nextList);
      setActiveId(imported.projectId);
      setCreateOpen(false);
      setStudioNotice(
        renamedForConflict
          ? `检测到同名项目，已自动另存为独立副本「${imported.projectId}」并保留原项目。`
          : '已成功导入外部世界包项目。',
      );
    } catch (err) {
      setStudioNotice(err instanceof Error ? err.message : '导入失败');
    }
  }

  function handleExportJson() {
    if (!activeProject || typeof URL.createObjectURL !== 'function') return;
    const meta = extractWorldMeta(activeProject.files);
    const json = exportProjectJson(activeProject);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${meta.worldName || 'custom-world'}.mudproj.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setStudioNotice(`已导出 ${a.download}`);
  }

  const activeMeta = activeProject
    ? extractWorldMeta(activeProject.files)
    : null;

  return (
    <main className="studio-screen" aria-label="创世工坊">
      <header className="studio-topbar">
        <div className="studio-topbar-left">
          <button type="button" className="btn btn-sm" onClick={onBack}>
            ← 择界而入
          </button>
          <span className="seal-mark">创世工坊</span>
          {projects.length > 0 && (
            <select
              className="text-input studio-project-select"
              aria-label="切换本地世界项目"
              value={activeProject?.projectId ?? ''}
              onChange={(e) => {
                setActiveId(e.target.value);
                setCreateOpen(false);
              }}
            >
              {projects.map((p) => {
                const m = extractWorldMeta(p.files);
                return (
                  <option key={p.projectId} value={p.projectId}>
                    {m.worldName} ({m.worldId})
                  </option>
                );
              })}
            </select>
          )}
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setCreateOpen((v) => !v)}
          >
            + 新建世界
          </button>
        </div>

        <div className="studio-topbar-right">
          {compiled && (
            <button
              type="button"
              className={
                compiled.ok
                  ? 'studio-status-pill studio-status-ok'
                  : 'studio-status-pill studio-status-err'
              }
              onClick={() => setDiagOpen((v) => !v)}
            >
              {isCompilePending
                ? '正在校验…'
                : compiled.ok
                  ? `校验通过 · ${Object.keys(compiled.bundle.rooms).length}场景 ${Object.keys(compiled.bundle.items).length}物品`
                  : `校验发现 ${compiled.errors.length} 处错误`}
            </button>
          )}

          {activeProject && (
            <>
              <span className="studio-save-state" role="status">
                {saveState === 'saving'
                  ? '正在保存…'
                  : saveState === 'error'
                    ? '保存失败'
                    : '已持久化'}
              </span>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  if (saveTimerRef.current !== null) {
                    window.clearTimeout(saveTimerRef.current);
                  }
                  void persistProjectNow(activeProject);
                }}
              >
                立即保存
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={handleExportJson}
              >
                导出
              </button>
            </>
          )}

          <label className="btn btn-sm menu-upload-label">
            <span>导入</span>
            <input
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={handleImportJson}
            />
          </label>

          {activeProject && (
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={handleDeleteCurrent}
            >
              删项目
            </button>
          )}

          {compiled?.ok && activeProject && (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const prefs = loadOnlinePrefs();
                  setPublishServerUrl(prefs.serverUrl);
                  setPublishToken(prefs.token ?? '');
                  setPublishUsername(prefs.username ?? '');
                  setPublishFeedback(null);
                  setPublishOpen(true);
                }}
              >
                发布联机
              </button>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={async () => {
                  const latest =
                    debouncedCompile?.files === activeProject.files
                      ? compiled
                      : compileWorld(activeProject.files);
                  setDebouncedCompile({
                    projectId: activeProject.projectId,
                    files: activeProject.files,
                    result: latest,
                  });
                  if (!latest.ok) {
                    setDiagOpen(true);
                    setStudioNotice(
                      `当前世界仍有 ${latest.errors.length} 处校验错误，请修复后再试玩。`,
                    );
                    return;
                  }
                  await persistProjectNow(activeProject);
                  onPlayBundle(latest.bundle);
                }}
              >
                一键试玩 ▶
              </button>
            </>
          )}
        </div>
      </header>

      {studioNotice && (
        <div className="studio-notice-bar" role="status">
          <span>{studioNotice}</span>
          <button
            type="button"
            className="btn btn-xs"
            onClick={() => setStudioNotice(null)}
          >
            关闭
          </button>
        </div>
      )}

      {createOpen && (
        <form
          className="studio-create-banner"
          aria-label="新建本地世界"
          onSubmit={handleCreateProject}
        >
          <strong>创建全新可持久化世界项目：</strong>
          <select
            className="text-input studio-input-md"
            aria-label="选择起点模板"
            value={newPreset}
            onChange={(e) => setNewPreset(e.target.value as ProjectPresetKind)}
          >
            <option value="template">元MUD 规范模板（含地府/蓄力/机关全示范）</option>
            <option value="sample-town">复刻「试炼小镇」（完整9场景武侠样本）</option>
            <option value="minimal">极简空白世界（仅1起点房间）</option>
          </select>
          <input
            type="text"
            className="text-input studio-input-md"
            aria-label="新世界名称"
            placeholder="输入你的世界名称…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary">
            立即创建并打开
          </button>
          {projects.length > 0 && (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => setCreateOpen(false)}
            >
              取消
            </button>
          )}
        </form>
      )}

      {diagOpen && compiled && !compiled.ok && (
        <section className="studio-diag-panel" aria-label="实时校验诊断">
          <strong>当前项目存在 {compiled.errors.length} 处校验问题：</strong>
          <ul>
            {compiled.errors.map((err, idx) => (
              <li key={idx}>
                <code>{err.file}</code> {err.path ? `› ${err.path}` : ''}：{err.message}
              </li>
            ))}
          </ul>
        </section>
      )}

      {!activeProject ? (
        <div className="studio-empty-stage">
          <h2>欢迎来到元MUD 创世工坊</h2>
          <p>点击上方「立即创建并打开」，你的所有编辑将即时持久化保存在浏览器本地，随时一键试玩。</p>
        </div>
      ) : (
        <div className="studio-workspace">
          <nav className="studio-sidenav" aria-label="工坊模块导航">
            {STUDIO_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                className={
                  section === sec.id
                    ? 'studio-nav-btn studio-nav-btn-active'
                    : 'studio-nav-btn'
                }
                onClick={() => setSection(sec.id)}
              >
                {sec.label}
              </button>
            ))}
            {activeMeta && (
              <div className="studio-nav-meta">
                <strong>{activeMeta.worldName}</strong>
                <span>{Object.keys(activeProject.files).length} 个 YAML</span>
              </div>
            )}
          </nav>

          <div className="studio-editor-body">
            {section === 'manifest' && (
              <ManifestEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'stats' && (
              <StatsLifecycleEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'map' && (
              <MapEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'items' && (
              <ItemsEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'npcs' && (
              <NpcsEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'skills' && (
              <SkillsEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'narrative' && (
              <NarrativeEditor
                files={activeProject.files}
                onChange={handleUpdateFiles}
              />
            )}
            {section === 'yaml' && (
              <RawYamlEditor
                files={activeProject.files}
                errors={compiled && !compiled.ok ? compiled.errors : []}
                onChange={handleUpdateFiles}
              />
            )}
          </div>
        </div>
      )}

      {publishOpen && activeProject && (
        <ModalSheet
          ariaLabel="发布到联机服务器"
          title="发布到联机服务器"
          badge="热更新"
          onClose={() => setPublishOpen(false)}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span>联机服务器地址</span>
              <input
                type="text"
                className="text-input"
                aria-label="联机服务器地址"
                value={publishServerUrl}
                onChange={(e) => setPublishServerUrl(e.target.value)}
                placeholder="http://localhost:3001"
              />
            </label>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
              <span>发布令牌 / 登录 Token</span>
              <input
                type="text"
                className="text-input"
                aria-label="发布令牌"
                value={publishToken}
                onChange={(e) => setPublishToken(e.target.value)}
                placeholder="填入已登录 Token 或服务器 MUD_PUBLISH_TOKEN"
              />
            </label>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <input
                type="text"
                className="text-input"
                aria-label="联机账号"
                value={publishUsername}
                onChange={(e) => setPublishUsername(e.target.value)}
                placeholder="若无 Token 可填账号"
                style={{ flex: 1, minWidth: 120 }}
              />
              <input
                type="password"
                className="text-input"
                aria-label="联机密码"
                value={publishPassword}
                onChange={(e) => setPublishPassword(e.target.value)}
                placeholder="密码"
                style={{ flex: 1, minWidth: 110 }}
              />
              <button
                type="button"
                className="btn btn-sm"
                disabled={publishing || !publishUsername.trim() || !publishPassword}
                onClick={async () => {
                  const baseUrl = normalizeServerUrl(publishServerUrl);
                  if (!baseUrl) return;
                  setPublishing(true);
                  setPublishFeedback(null);
                  try {
                    const res = await fetch(`${baseUrl}/api/auth/login`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        username: publishUsername.trim(),
                        password: publishPassword,
                      }),
                    });
                    const data = (await res.json()) as {
                      ok: boolean;
                      token?: string;
                      username?: string;
                      error?: string;
                    };
                    if (!res.ok || !data.ok || !data.token) {
                      setPublishFeedback(data.error ?? '登录获取 Token 失败。');
                      return;
                    }
                    setPublishToken(data.token);
                    saveOnlinePrefs({
                      serverUrl: baseUrl,
                      token: data.token,
                      username: data.username ?? publishUsername.trim(),
                    });
                    setPublishFeedback('已获取联机登录 Token，可直接点击「立即发布 / 热更新」。');
                  } catch (err) {
                    setPublishFeedback(
                      err instanceof Error ? `请求失败：${err.message}` : '请求服务器失败',
                    );
                  } finally {
                    setPublishing(false);
                  }
                }}
              >
                登录取 Token
              </button>
            </div>

            {publishFeedback && (
              <p className="entity-modal-feedback" role="status">
                {publishFeedback}
              </p>
            )}

            <div className="entity-modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                disabled={publishing}
                onClick={async () => {
                  const baseUrl = normalizeServerUrl(publishServerUrl);
                  const token = publishToken.trim();
                  if (!baseUrl) {
                    setPublishFeedback('请先填写服务器地址。');
                    return;
                  }
                  if (!token) {
                    setPublishFeedback('请先填写发布令牌或先登录获取 Token。');
                    return;
                  }
                  setPublishing(true);
                  setPublishFeedback(null);
                  try {
                    await persistProjectNow(activeProject);
                    const res = await fetch(`${baseUrl}/api/worlds/publish`, {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                      },
                      body: JSON.stringify({ files: activeProject.files }),
                    });
                    const data = (await res.json()) as {
                      ok: boolean;
                      mode?: 'mounted' | 'reloaded';
                      worldName?: string;
                      version?: string;
                      onlinePlayersMigrated?: number;
                      error?: string;
                    };
                    if (!res.ok || !data.ok) {
                      setPublishFeedback(data.error ?? `发布失败（HTTP ${res.status}）`);
                      return;
                    }
                    saveOnlinePrefs({
                      serverUrl: baseUrl,
                      token,
                      ...(publishUsername.trim() ? { username: publishUsername.trim() } : {}),
                    });
                    const msg =
                      data.mode === 'reloaded'
                        ? `在线热更新成功：「${data.worldName}」v${data.version}，已无损迁移 ${data.onlinePlayersMigrated ?? 0} 位在线侠客。`
                        : `新世界上线成功：「${data.worldName}」v${data.version} 已挂载至联机大厅。`;
                    setPublishFeedback(msg);
                    setStudioNotice(msg);
                  } catch (err) {
                    setPublishFeedback(
                      err instanceof Error ? `发布异常：${err.message}` : '无法连接联机服务器',
                    );
                  } finally {
                    setPublishing(false);
                  }
                }}
              >
                {publishing ? '正在发布…' : '立即发布 / 热更新'}
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => setPublishOpen(false)}
              >
                关闭
              </button>
            </div>
          </div>
        </ModalSheet>
      )}
    </main>
  );
}
