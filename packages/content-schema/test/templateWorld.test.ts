import * as path from 'node:path';
import {
  Engine,
  createNewGame,
  getAreaMapView,
  getCombatView,
  getPlayerView,
  getRoomView,
} from '@mud/engine-core';
import { compileWorld } from '../src/index';
import { readWorldDir } from '../src/node/index';

describe('worlds/_template 元MUD 通用规范模板端到端测试', () => {
  test('可无警告编译通过，且通用数值、默认全图解锁、机关解谜与蓄力切磋均正常运转', async () => {
    const templateDir = path.resolve(__dirname, '../../../worlds/_template');
    const files = await readWorldDir(templateDir);
    const compiled = compileWorld(files);

    expect(compiled.warnings).toEqual([]);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) {
      throw new Error('模板世界编译失败');
    }

    const { bundle } = compiled;
    expect(bundle.manifest.id).toBe('template-world');
    expect(bundle.manifest.mapReveal).toBe('all');

    const state = createNewGame(bundle, {
      playerId: 'p1',
      playerName: '创世测试员',
      seed: 7,
    });
    const engine = new Engine(bundle, state);

    const pv = getPlayerView(engine, 'p1');
    expect(pv.stats.some((s) => s.group === 'primary')).toBe(true);
    expect(pv.stats.some((s) => s.group === 'combat')).toBe(true);
    expect(pv.stats.some((s) => s.group === 'economy')).toBe(true);

    // 默认 mapReveal: all，未踏足的贸易坊市与静谧秘境地名均已解锁
    const rv = getRoomView(engine, 'p1');
    expect(rv.exits.find((e) => e.dir === '北')?.toName).toBe('贸易坊市');
    expect(rv.exits.find((e) => e.dir === '东')?.toName).toBe('静谧秘境');

    const mapView = getAreaMapView(engine, 'p1');
    expect(mapView.nodes).toHaveLength(3);

    // 与指引官切磋验证蓄力招式正常运转
    expect(engine.dispatch({ type: 'equip', playerId: 'p1', item: 'item.blade' }).ok).toBe(true);
    expect(
      engine.dispatch({ type: 'startCombat', playerId: 'p1', npc: 'npc.guide', mode: 'spar' }).ok,
    ).toBe(true);
    expect(
      engine.dispatch({ type: 'combatTurn', playerId: 'p1', action: 'skill', moveId: 'move.sword_burst' }).ok,
    ).toBe(true);
    expect(getCombatView(engine, 'p1')?.playerCharge?.moveName).toBe('破云斩');
  });
});
