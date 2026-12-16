import 'fake-indexeddb/auto';
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ModalSheet } from '../src/components/ModalSheet';
import { StickFighterSvg } from '../src/components/StickFighterSvg';
import {
  exportProjectJson,
  importProjectJson,
  type StoredWorldProject,
} from '../src/persistence/worldProjectStore';
import { createConnectedRoom, readYamlSafe } from '../src/studio/studioHelpers';

function ModalHarness() {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        打开弹窗
      </button>
      {open && (
        <ModalSheet
          ariaLabel="测试无障碍弹窗"
          title="焦点测试"
          onClose={() => setOpen(false)}
        >
          <button type="button">内部按钮一</button>
          <button type="button">内部按钮二</button>
        </ModalSheet>
      )}
    </div>
  );
}

describe('M8 工程精修：无障碍焦点陷阱、深色语义变量与工坊边界保护', () => {
  test('ModalSheet 支持打开自动聚焦、Tab 循环陷阱与 Escape 关闭后还原触发焦点', async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    const trigger = screen.getByRole('button', { name: '打开弹窗' });
    await user.click(trigger);

    const dialog = screen.getByRole('dialog', { name: '测试无障碍弹窗' });
    const closeBtn = screen.getByRole('button', { name: '关闭' });
    const btn1 = screen.getByRole('button', { name: '内部按钮一' });
    const btn2 = screen.getByRole('button', { name: '内部按钮二' });

    // 打开后焦点自动进入弹窗内首个可聚焦控件（顶栏关闭按钮）
    expect(document.activeElement).toBe(closeBtn);
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    // Tab 依次流转并被锁在弹窗内部循环，不逃逸到遮罩外
    await user.tab();
    expect(document.activeElement).toBe(btn1);
    await user.tab();
    expect(document.activeElement).toBe(btn2);
    await user.tab();
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab 反向回到最后一个弹窗按钮
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(btn2);

    // Escape 关闭后焦点准确还原至原触发按钮
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: '测试无障碍弹窗' })).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
  });

  test('StickFighterSvg 默认主墨色与高亮使用 CSS 变量而非硬编码写死色值', () => {
    const { container } = render(
      <StickFighterSvg weaponType="sword" pose="slash" facing="right" />,
    );
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    const html = svg!.innerHTML;
    expect(html).toContain('var(--ink');
    expect(html).toContain('var(--accent');
    expect(html).not.toContain('stroke="#1b1815"');
    expect(html).not.toContain('fill="#1b1815"');
  });

  test('createConnectedRoom 在目标方向已有房间时自动避让坐标，避免地图节点重叠', () => {
    const files = {
      'world.yaml': 'id: w1\nname: test\nversion: "1.0.0"\n',
      'maps/a.yaml': [
        'area:',
        '  id: area.a',
        '  name: 主城',
        'rooms:',
        '  - id: room.center',
        '    name: 广场',
        '    pos: { x: 0, y: 0 }',
        '    description: 中心',
        '    exits: []',
        '  - id: room.occupied',
        '    name: 东厢',
        '    pos: { x: 1, y: 0 }',
        '    description: 已占东侧坐标',
        '    exits: []',
      ].join('\n'),
    };

    const next = createConnectedRoom(
      files,
      'maps/a.yaml',
      0,
      '东',
      '新建东阁',
      'room.new_east',
    );
    const doc = readYamlSafe<{
      rooms: Array<{ id: string; pos?: { x: number; y: number } }>;
    }>(next, 'maps/a.yaml');
    expect(doc).not.toBeNull();
    const created = doc!.rooms.find((r) => r.id === 'room.new_east');
    expect(created).toBeDefined();
    expect(created!.pos).toEqual({ x: 2, y: 0 });
  });

  test('importProjectJson 在检测到同 projectId 时自动另存为新副本，不静默覆盖原项目', () => {
    const original: StoredWorldProject = {
      projectId: 'proj-abc',
      updatedAt: 1000,
      files: {
        'world.yaml': 'id: custom.abc\nname: 原世界\nversion: "1.0.0"\n',
      },
    };
    const exported = exportProjectJson(original);

    const imported = importProjectJson(exported, 2000, ['proj-abc']);
    expect(imported.projectId).not.toBe('proj-abc');
    expect(imported.projectId).toContain('proj-abc-imp-');
  });
});
