import type { Effect } from '../../src/content/types';
import type { EnginePlugin } from '../../src/engine/plugin';

/**
 * 测试专用插件：提供 `test.run` 指令以直接按顺序执行效果列表。
 */
export const testPlugin: EnginePlugin = {
  name: 'test-plugin',
  commands: {
    'test.run'(cmd, ctx) {
      const playerId = 'playerId' in cmd ? cmd.playerId : undefined;
      if (typeof playerId !== 'string') {
        return 'test.run 缺少 playerId';
      }
      const effects = 'effects' in cmd ? cmd.effects : undefined;
      if (!Array.isArray(effects)) {
        return 'test.run 缺少 effects 数组';
      }
      ctx.run(effects as Effect[]);
    },
  },
};
