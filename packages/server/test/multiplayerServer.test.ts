import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileWorld } from '@mud/content-schema';
import { readWorldDir } from '@mud/content-schema/node';
import type { WorldBundle } from '@mud/engine-core';
import WebSocket from 'ws';
import { createMudServer } from '../src/createServer';
import type { ServerToClientMessage } from '../src/protocol';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sampleTownDir = path.resolve(__dirname, '../../../worlds/sample-town');

class WsTestClient {
  readonly ws: WebSocket;
  readonly messages: ServerToClientMessage[] = [];
  private waiters: Array<(msg: ServerToClientMessage) => boolean> = [];

  constructor(url: string) {
    this.ws = new WebSocket(url);
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString('utf8')) as ServerToClientMessage;
      this.messages.push(msg);
      this.waiters = this.waiters.filter((fn) => !fn(msg));
    });
  }

  waitFor(
    predicate: (msg: ServerToClientMessage) => boolean,
    timeoutMs = 5000,
  ): Promise<ServerToClientMessage> {
    const existing = this.messages.find(predicate);
    if (existing) {
      return Promise.resolve(existing);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error('等待服务端消息超时'));
      }, timeoutMs);
      this.waiters.push((msg) => {
        if (!predicate(msg)) {
          return false;
        }
        clearTimeout(timer);
        resolve(msg);
        return true;
      });
    });
  }

  send(payload: unknown): void {
    this.ws.send(JSON.stringify(payload));
  }

  close(): Promise<void> {
    if (this.ws.readyState === WebSocket.CLOSED) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.ws.once('close', () => resolve());
      this.ws.close();
    });
  }
}

describe('M14 权威联机服务端 HTTP + WebSocket 集成验证', () => {
  let sampleBundle: WorldBundle;

  beforeAll(async () => {
    const files = await readWorldDir(sampleTownDir);
    const compiled = compileWorld(files);
    if (!compiled.ok) {
      throw new Error('sample-town 编译失败');
    }
    sampleBundle = compiled.bundle;
  });

  test('注册登录、云端创角、双人同房互动聊天、防伪造校验、顶号与离线挂机重连', async () => {
    let fakeNow = 1700000000000;
    const server = createMudServer({
      port: 0,
      host: '127.0.0.1',
      dbPath: ':memory:',
      bundles: [sampleBundle],
      runtimeOptions: {
        tickIntervalMs: 0,
        autoSaveIntervalMs: 0,
        now: () => fakeNow,
      },
    });
    const port = await server.start();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 1. 健康检查与世界拉取
      const healthRes = await fetch(`${baseUrl}/api/health`);
      const health = (await healthRes.json()) as {
        ok: boolean;
        worlds: Array<{ id: string; onlineCount: number }>;
      };
      expect(health.ok).toBe(true);
      expect(health.worlds.some((w) => w.id === 'sample-town')).toBe(true);

      // 2. 注册两位玩家（重复注册拦截）
      const regA = (await (
        await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'alice', password: 'pass_a' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(regA.ok).toBe(true);

      const dupA = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'alice', password: 'pass_a' }),
      });
      expect(dupA.status).toBe(400);

      const regB = (await (
        await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'bob', password: 'pass_b' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(regB.ok).toBe(true);

      // 3. A 与 B 连接并云端创角
      const clientA = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${regA.token}&worldId=sample-town`,
      );
      await clientA.waitFor((m) => m.type === 'needCharacter');
      clientA.send({
        type: 'createCharacter',
        payload: { playerName: '青衫客' },
      });
      const welcomeA = await clientA.waitFor((m) => m.type === 'welcome');
      expect(welcomeA.type).toBe('welcome');

      const clientB = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${regB.token}&worldId=sample-town`,
      );
      await clientB.waitFor((m) => m.type === 'needCharacter');
      clientB.send({
        type: 'createCharacter',
        payload: { playerName: '白衣剑' },
      });
      const welcomeB = await clientB.waitFor((m) => m.type === 'welcome');
      if (welcomeB.type !== 'welcome') throw new Error('unexpected');
      expect(welcomeB.onlineCount).toBe(2);
      expect(welcomeB.snapshot.room.players.map((p) => p.name)).toContain('青衫客');

      // A 也收到增量 statePatch 并看到同房白衣剑（且不包含未变的 quests/skills 域）
      const syncA1 = await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          Boolean(m.patch.room?.players.some((p) => p.name === '白衣剑')),
      );
      expect(syncA1.type).toBe('statePatch');
      if (syncA1.type === 'statePatch') {
        expect(syncA1.patch.quests).toBeUndefined();
        expect(syncA1.patch.skills).toBeUndefined();
      }

      // 4. 安全防线：客户端试图伪造 playerId 发指令 -> 被服务端覆写为自身身份执行；debug 指令被拒
      clientA.send({
        type: 'command',
        command: { type: 'debug.goto', playerId: 'u_bob', room: 'room.inn' },
      });
      const debugErr = await clientA.waitFor((m) => m.type === 'commandError');
      expect(debugErr.type).toBe('commandError');

      clientA.send({
        type: 'command',
        command: { type: 'move', playerId: 'u_bob', dir: '北' },
      });
      const syncAfterMove = await clientB.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          Boolean(m.patch.log?.some((l) => l.text.includes('「青衫客」向北离去'))),
      );
      expect(syncAfterMove.type).toBe('statePatch');

      // B 发送全服江湖传音，A 在客栈也能收到
      clientB.send({ type: 'chat', channel: 'world', text: '广场切磋来战！' });
      const chatA = await clientA.waitFor(
        (m) => m.type === 'chat' && m.message.text === '广场切磋来战！',
      );
      expect(chatA.type).toBe('chat');

      // 5. 同号顶号测试：另一个连接用 bob 账号登录踢出旧 clientB
      const loginB2 = (await (
        await fetch(`${baseUrl}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'bob', password: 'pass_b' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(loginB2.ok).toBe(true);

      const clientB2 = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${loginB2.token}&worldId=sample-town`,
      );
      const kickedB = await clientB.waitFor((m) => m.type === 'kicked');
      expect(kickedB.type).toBe('kicked');
      const welcomeB2 = await clientB2.waitFor((m) => m.type === 'welcome');
      expect(welcomeB2.type).toBe('welcome');

      // 5.5 多人并发进入同一独立秘境互不干扰
      clientA.send({
        type: 'command',
        command: {
          type: 'enterDungeon',
          playerId: 'u_alice',
          dungeonId: 'dungeon.ancient_temple',
        },
      });
      const dungeonA = await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.dungeon?.active?.dungeonId === 'dungeon.ancient_temple',
      );
      expect(dungeonA.type).toBe('statePatch');

      clientB2.send({
        type: 'command',
        command: {
          type: 'enterDungeon',
          playerId: 'u_bob',
          dungeonId: 'dungeon.ancient_temple',
        },
      });
      const dungeonB = await clientB2.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.dungeon?.active?.dungeonId === 'dungeon.ancient_temple',
      );
      if (dungeonB.type === 'statePatch') {
        expect(dungeonB.patch.room?.players ?? []).toHaveLength(0);
      }
      clientA.send({
        type: 'command',
        command: { type: 'leaveDungeon', playerId: 'u_alice' },
      });
      await clientA.waitFor(
        (m) => m.type === 'statePatch' && m.patch.dungeon?.active === null,
      );

      // 6. A 开启挂机并下线 -> 推进世界时钟 60 秒后重连自动读档并结算离线收益
      clientA.send({
        type: 'command',
        command: {
          type: 'startIdle',
          playerId: 'u_alice',
          activityId: 'idle.meditate',
        },
      });
      await clientA.waitFor(
        (m) => m.type === 'statePatch' && Boolean(m.patch.idle?.active),
      );
      await clientA.close();

      // 等待服务端完成断线清理与离线存档落库
      const rt = server.runtimes.get('sample-town')!;
      for (let i = 0; i < 40 && rt.onlineCount > 1; i += 1) {
        await new Promise((r) => setTimeout(r, 15));
      }
      expect(rt.onlineCount).toBe(1);

      // 推进时间与世界 tick 60 秒（idle.meditate 每 10 秒 1 轮，共 6 轮，每轮潜能 +3）
      fakeNow += 60_000;
      rt.engine.dispatch({ type: 'tick', ticks: 60 });

      const clientA2 = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${regA.token}&worldId=sample-town`,
      );
      const welcomeA2 = await clientA2.waitFor((m) => m.type === 'welcome');
      if (welcomeA2.type !== 'welcome') throw new Error('unexpected');
      expect(
        welcomeA2.snapshot.log.some((l) => l.text.includes('共 6 轮')),
      ).toBe(true);

      await clientA2.close();
      await clientB2.close();
    } finally {
      await server.stop();
    }
  });

  test('M15-B WebSocket 双人实时 PVP 邀战、并发定招、回放同步与退场清理', async () => {
    const server = createMudServer({
      port: 0,
      host: '127.0.0.1',
      dbPath: ':memory:',
      bundles: [sampleBundle],
      runtimeOptions: {
        tickIntervalMs: 0,
        autoSaveIntervalMs: 0,
      },
    });
    const port = await server.start();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      const regA = (await (
        await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'pvp_a', password: 'pass_pvp_a' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(regA.ok).toBe(true);
      const regB = (await (
        await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'pvp_b', password: 'pass_pvp_b' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(regB.ok).toBe(true);

      const clientA = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${regA.token}&worldId=sample-town`,
      );
      await clientA.waitFor((m) => m.type === 'needCharacter');
      clientA.send({ type: 'createCharacter', payload: { playerName: '东邪' } });
      const welcomeA = await clientA.waitFor((m) => m.type === 'welcome');
      if (welcomeA.type !== 'welcome') throw new Error('unexpected');

      const clientB = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${regB.token}&worldId=sample-town`,
      );
      await clientB.waitFor((m) => m.type === 'needCharacter');
      clientB.send({ type: 'createCharacter', payload: { playerName: '西毒' } });
      const welcomeB = await clientB.waitFor((m) => m.type === 'welcome');
      if (welcomeB.type !== 'welcome') throw new Error('unexpected');

      // 1. 东邪向同房西毒发起切磋邀战
      clientA.send({
        type: 'command',
        command: {
          type: 'challengePlayer',
          playerId: welcomeA.playerId,
          targetPlayerId: welcomeB.playerId,
          mode: 'spar',
        },
      });
      const inviteMsgB = await clientB.waitFor(
        (m) => m.type === 'statePatch' && Boolean(m.patch.pvp?.incomingInvites.length),
      );
      if (inviteMsgB.type !== 'statePatch' || !inviteMsgB.patch.pvp) {
        throw new Error('未收到 PVP 邀战增量快照');
      }
      const battleId = inviteMsgB.patch.pvp.incomingInvites[0]!.battleId;

      // 2. 西毒应战
      clientB.send({
        type: 'command',
        command: {
          type: 'acceptChallenge',
          playerId: welcomeB.playerId,
          battleId,
        },
      });
      await clientA.waitFor(
        (m) => m.type === 'statePatch' && Boolean(m.patch.pvp?.activeBattle),
      );
      await clientB.waitFor(
        (m) => m.type === 'statePatch' && Boolean(m.patch.pvp?.activeBattle),
      );

      // 3. 双方并发定招，同步进入第 1 回合并记录 replay 帧
      clientA.send({
        type: 'command',
        command: { type: 'pvpAction', playerId: welcomeA.playerId, action: 'attack' },
      });
      await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.pvp?.activeBattle?.waitingForOpponent === true,
      );

      clientB.send({
        type: 'command',
        command: { type: 'pvpAction', playerId: welcomeB.playerId, action: 'defend' },
      });
      const turn1A = await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.pvp?.activeBattle?.combat.turn === 1 &&
          (m.patch.pvp?.activeBattle?.replay.length ?? 0) === 1,
      );
      expect(turn1A.type).toBe('statePatch');

      // 4. 西毒认负撤退并双方退场清理
      clientB.send({
        type: 'command',
        command: { type: 'pvpAction', playerId: welcomeB.playerId, action: 'flee' },
      });
      await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.pvp?.activeBattle?.combat.outcome === 'victory',
      );
      clientA.send({ type: 'command', command: { type: 'closePvp', playerId: welcomeA.playerId } });
      clientB.send({ type: 'command', command: { type: 'closePvp', playerId: welcomeB.playerId } });
      await clientA.waitFor(
        (m) =>
          m.type === 'statePatch' &&
          m.patch.pvp?.activeBattle === null &&
          !m.patch.pvp.outgoingInvite,
      );

      await clientA.close();
      await clientB.close();
    } finally {
      await server.stop();
    }
  });

  test('M15-C 创世工坊一键发布新世界与在线热重载零丢档', async () => {
    const server = createMudServer({
      port: 0,
      host: '127.0.0.1',
      dbPath: ':memory:',
      bundles: [sampleBundle],
      runtimeOptions: {
        tickIntervalMs: 0,
        autoSaveIntervalMs: 0,
      },
    });
    const port = await server.start();
    const baseUrl = `http://127.0.0.1:${port}`;

    const buildDemoFiles = (version: string, withSecondRoom: boolean): Record<string, string> => ({
      'world.yaml': `
id: studio-demo
name: 工坊演武界
version: ${version}
engineVersion: "1"
start:
  room: room.hall
  items:
    - item: item.token
      count: 1
stats:
  - id: 气血
    name: 气血
    kind: resource
    max: "100"
    default: 100
    min: 0
time:
  ticksPerHour: 60
  hourNames: [子, 卯, 午, 酉]
  startHour: 0
`,
      'maps/main.yaml': `
area:
  id: area.demo
  name: 演武堂
rooms:
  - id: room.hall
    name: 演武正厅
    description: 测试初始厅堂
    npcs: [npc.elder]
    exits: ${withSecondRoom ? '[{ dir: "东", to: "room.yard" }]' : '[]'}
${withSecondRoom ? '  - id: room.yard\n    name: 练武偏院\n    description: 热更新新增房间\n    exits: [{ dir: "西", to: "room.hall" }]' : ''}
`,
      'items/gear.yaml': `
items:
  - id: item.token
    name: 工坊令牌
    description: 热更新保留信物
    stackable: true
    maxStack: 10
`,
      'npcs/elder.yaml': `
npcs:
  - id: npc.elder
    name: 传功长老
    description: 负责演武堂接待
    dialogue: dlg.elder_ink
`,
      'dialogues/elder.ink': `
# id: dlg.elder_ink
# start: greet
# speaker: 传功长老
=== greet ===
欢迎 {{player.name}} 来到演武堂。
+ [拱手行礼] ~ setFlag elder_met = true -> END
`,
    });

    try {
      // 1. 未携带鉴权 Token 拒绝发布
      const unauth = await fetch(`${baseUrl}/api/worlds/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ files: buildDemoFiles('1.0.0', false) }),
      });
      expect(unauth.status).toBe(401);

      // 2. 注册账号后发布含 .ink 对话的新世界，立即可连
      const reg = (await (
        await fetch(`${baseUrl}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: 'creator', password: 'creator_pass' }),
        })
      ).json()) as { ok: boolean; token: string };
      expect(reg.ok).toBe(true);

      const pub1Res = await fetch(`${baseUrl}/api/worlds/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${reg.token}`,
        },
        body: JSON.stringify({ files: buildDemoFiles('1.0.0', false) }),
      });
      const pub1 = (await pub1Res.json()) as {
        ok: boolean;
        mode: string;
        worldId: string;
      };
      expect(pub1Res.status).toBe(200);
      expect(pub1.ok).toBe(true);
      expect(pub1.mode).toBe('mounted');
      expect(pub1.worldId).toBe('studio-demo');

      // 3. 玩家登入 studio-demo 并与 Ink 对话触发 flag
      const client = new WsTestClient(
        `ws://127.0.0.1:${port}/ws?token=${reg.token}&worldId=studio-demo`,
      );
      await client.waitFor((m) => m.type === 'needCharacter');
      client.send({ type: 'createCharacter', payload: { playerName: '工坊侠' } });
      const welcome = await client.waitFor((m) => m.type === 'welcome');
      if (welcome.type !== 'welcome') throw new Error('unexpected');
      expect(welcome.snapshot.player.inventory[0]?.item).toBe('item.token');

      client.send({
        type: 'command',
        command: { type: 'talk', playerId: welcome.playerId, npc: 'npc.elder' },
      });
      await client.waitFor(
        (m) => m.type === 'statePatch' && Boolean(m.patch.dialogue),
      );
      client.send({
        type: 'command',
        command: { type: 'choose', playerId: welcome.playerId, choice: 'c1' },
      });
      await client.waitFor(
        (m) => m.type === 'statePatch' && m.patch.dialogue === null,
      );

      // 4. 在线发布 v1.1.0（新增房间 room.yard）-> 零停机热更新，不断线、不丢道具与 flag
      const pub2Res = await fetch(`${baseUrl}/api/worlds/publish`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${reg.token}`,
        },
        body: JSON.stringify({ files: buildDemoFiles('1.1.0', true) }),
      });
      const pub2 = (await pub2Res.json()) as {
        ok: boolean;
        mode: string;
        version: string;
        onlinePlayersMigrated: number;
      };
      expect(pub2Res.status).toBe(200);
      expect(pub2.mode).toBe('reloaded');
      expect(pub2.version).toBe('1.1.0');
      expect(pub2.onlinePlayersMigrated).toBe(1);

      const reloadedMsg = await client.waitFor((m) => m.type === 'worldReloaded');
      expect(reloadedMsg.type).toBe('worldReloaded');
      const syncAfterReload = await client.waitFor(
        (m) =>
          m.type === 'stateSync' &&
          m.snapshot.room.exits.some((ex) => ex.to === 'room.yard'),
      );
      if (syncAfterReload.type !== 'stateSync') throw new Error('unexpected');
      expect(syncAfterReload.snapshot.player.inventory[0]?.item).toBe('item.token');
      expect(
        server.runtimes.get('studio-demo')?.engine.state.players[welcome.playerId]?.flags.elder_met,
      ).toBe(true);

      await client.close();
    } finally {
      await server.stop();
    }
  });
});
