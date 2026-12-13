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
});
