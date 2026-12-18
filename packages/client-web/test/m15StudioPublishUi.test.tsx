import 'fake-indexeddb/auto';
import { compileWorld } from '@mud/content-schema';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { clear } from 'idb-keyval';
import { vi } from 'vitest';
import { createProjectFromPreset } from '../src/persistence/worldProjectStore';
import { RawYamlEditor } from '../src/studio/RawYamlEditor';
import { WorldStudioScreen } from '../src/studio/WorldStudioScreen';

describe('M15-C 创世工坊 .ink 脚本扩展与一键发布热更新 UI', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    await clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  test('RawYamlEditor 支持一键新增 dialogues/story.ink 并可通过 compileWorld 编译', () => {
    const project = createProjectFromPreset('minimal', '墨韵试炼界', 1700000001000);
    let updatedFiles = project.files;

    render(
      <RawYamlEditor
        files={project.files}
        errors={[]}
        onChange={(next) => {
          updatedFiles = next;
        }}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '+ .ink 剧情脚本' }));
    expect(updatedFiles['dialogues/story.ink']).toBeDefined();
    expect(updatedFiles['dialogues/story.ink']).toContain('=== intro ===');

    const compiled = compileWorld(updatedFiles);
    expect(compiled.ok).toBe(true);
    if (compiled.ok) {
      expect(compiled.bundle.dialogues?.['dlg.story']).toBeDefined();
    }
  });

  test('WorldStudioScreen 点击「发布联机」打开单层弹窗并提交 files 与 Bearer Token', async () => {
    const project = createProjectFromPreset('minimal', '云端演示界', 1700000002000);
    const fetchMock = vi.fn(async () => {
      return new Response(
        JSON.stringify({
          ok: true,
          mode: 'reloaded',
          worldId: 'custom.test',
          worldName: '云端演示界',
          version: '1.0.0',
          onlinePlayersMigrated: 2,
          warnings: [],
        }),
        { status: 200 },
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <WorldStudioScreen
        projects={[project]}
        initialProjectId={project.projectId}
        onProjectsChange={vi.fn()}
        onPlayBundle={vi.fn()}
        onBack={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '发布联机' }));
    const dialog = screen.getByRole('dialog', { name: '发布到联机服务器' });

    fireEvent.change(within(dialog).getByLabelText('联机服务器地址'), {
      target: { value: 'http://localhost:3001' },
    });
    fireEvent.change(within(dialog).getByLabelText('发布令牌'), {
      target: { value: 'tok_creator_999' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: '立即发布 / 热更新' }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://localhost:3001/api/worlds/publish');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(
      'Bearer tok_creator_999',
    );
    expect(within(dialog).getByRole('status').textContent).toContain('在线热更新成功');
    expect(within(dialog).getByRole('status').textContent).toContain('2 位在线侠客');
  });
});
