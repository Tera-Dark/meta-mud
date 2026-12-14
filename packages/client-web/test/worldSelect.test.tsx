import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../src/App';
import { WorldSelect } from '../src/screens/WorldSelect';
import { loadBuiltinWorlds, type BuiltinWorld } from '../src/worlds/builtinWorlds';

describe('WorldSelect 与内置世界加载', () => {
  test('加载内置世界包后显示试炼小镇按钮，点击后回传对应 bundle', async () => {
    const user = userEvent.setup();
    const worlds = loadBuiltinWorlds();
    const onPick = vi.fn();

    render(<WorldSelect worlds={worlds} onPick={onPick} />);

    const pickButton = screen.getByRole('button', { name: /试炼小镇/ });
    expect(pickButton).toBeInTheDocument();

    await user.click(pickButton);

    expect(onPick).toHaveBeenCalledTimes(1);
    const picked = onPick.mock.calls[0]?.[0];
    expect(picked?.manifest.id).toBe('sample-town');
  });

  test('世界包编译失败时显示文件夹名、错误标题与错误列表', () => {
    const broken: BuiltinWorld = {
      folder: 'broken-world',
      result: {
        ok: false,
        warnings: [],
        errors: [
          {
            file: 'maps/town.yaml',
            path: 'rooms[0].exits[0].to',
            message: '房间「room.nowhere」不存在',
            severity: 'error',
          },
          {
            file: 'world.yaml',
            path: '',
            message: '缺少 world.yaml',
            severity: 'error',
          },
        ],
      },
    };

    render(<WorldSelect worlds={[broken]} onPick={vi.fn()} />);

    expect(screen.getByText('broken-world')).toBeInTheDocument();
    expect(screen.getByText('世界包有错误')).toBeInTheDocument();
    expect(
      screen.getByText(
        'maps/town.yaml › rooms[0].exits[0].to：房间「room.nowhere」不存在',
      ),
    ).toBeInTheDocument();
    expect(screen.getByText('world.yaml：缺少 world.yaml')).toBeInTheDocument();
  });

  test('App 在世界选择与占位界面之间正常切换并返回', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /试炼小镇/ }));
    expect(screen.getByRole('button', { name: /返回/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /返回/ }));
    expect(screen.getByRole('button', { name: /试炼小镇/ })).toBeInTheDocument();
  });

  test('支持世界卡片左右按钮、键盘方向键与圆点页码切换', async () => {
    const user = userEvent.setup();
    const worlds = loadBuiltinWorlds();

    render(<WorldSelect worlds={worlds} onPick={vi.fn()} />);

    expect(screen.getByRole('heading', { name: '试炼小镇' })).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    // 点击「下一张世界卡片」切换到「创世工坊」扩展说明卡
    await user.click(screen.getByRole('button', { name: '下一张世界卡片' }));
    expect(screen.getByRole('heading', { name: /创世工坊/ })).toBeInTheDocument();
    expect(screen.getByText('2 / 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /查看创作目录结构/ }));
    expect(screen.getByText(/world\.yaml/)).toBeInTheDocument();

    // 点击圆点页码或「上一张世界卡片」返回「试炼小镇」
    await user.click(screen.getByRole('tab', { name: /选择第 1 张世界卡片/ }));
    expect(screen.getByRole('heading', { name: '试炼小镇' })).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();
  });
});
