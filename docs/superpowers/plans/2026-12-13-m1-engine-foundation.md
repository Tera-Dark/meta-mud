# 里程碑 M1：引擎地基 实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭好元 MUD 引擎的地基：纯 TS 的确定性引擎核心、世界包校验编译器、一个可走动可拾取装备的小测试世界，以及武侠风的竖屏网页界面和本地存档。

**Architecture:** `engine-core` 是零依赖纯 TS，所有状态在一个可 JSON 序列化的 `GameState` 里，玩家操作走"指令 → 事件 → 状态"。`content-schema` 把 YAML 世界包（以"相对路径 → 文本"的虚拟文件表输入，浏览器与 Node 通用）校验、规范化并编译成 `WorldBundle`。`client-web` 用 React 只做显示和发指令。

**Tech Stack:** TypeScript（strict）、pnpm workspace、Vitest、zod 4、yaml 2、React 19 + Vite、idb-keyval、@testing-library/react + jsdom、fake-indexeddb、tsx。库版本取安装时最新稳定版，由 lockfile 锁定。

**Spec:** `docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md`

---

## 里程碑路线图（本计划只覆盖 M1）

设计文档覆盖多个子系统，按"每个里程碑都产出能跑、能测的软件"拆成 5 份计划。后面的计划在前一个完成后再写，届时可按用户指定的内容调整。

| 里程碑 | 内容 | 完成后能看到什么 |
|---|---|---|
| **M1 引擎地基（本计划）** | 仓库、确定性随机数、表达式、状态/指令/事件、条件效果注册表、属性与修正器、地图/出口条件/隐藏出口、物品/装备、游戏时间、存档（含宽容加载与 ID 改名）、世界包校验编译器与 CLI、武侠风界面、试炼小镇 | 浏览器里选世界 → 选存档位 → 在小镇里走动、拾取、装备、用药、用火折子发现地窖 |
| M2 叙事与探索 | 对话树、事件触发器、任务、场景物件与动作、对物使用物品、顺序/暗号解谜、搜索、地图迷雾与探索度、线索本、文本模板、NPC 日程与刷新、命令行与调试指令 | 可做剧情和解谜 |
| M3 武学与战斗 | 技能与熟练度、成长轨道、战斗流水线（7.1）、状态效果、搭配规则与合击、招式链、搭配方案、死亡惩罚、战斗界面 | 可打架、可配招 |
| M4 养成与经济 | 挂机活动与离线补算 `catch_up`、商店、好感/声望、门派与晋升、浏览器"打开本地文件夹"导入世界 | 可挂机、可经营、能玩自己写的世界 |
| M5 武侠示范世界 | 设计文档第 10 节的全部内容、无界面自动通关测试、世界创作手册、界面打磨 | 完整可通关的武侠世界 |

---

## Global Constraints

- Node 24、pnpm 11、TypeScript `strict: true`；Windows + PowerShell 下所有脚本可运行（仓库路径含中文 `游戏开发`）。
- `packages/engine-core/src` **零运行时依赖**，不得使用 DOM、`Date.now`、`Math.random`、`setTimeout`/`setInterval`；时间与随机种子由外部注入。
- `engine-core` 与 `content-schema` 中**禁止** `eval`、`new Function`。
- `packages/engine-core/src` 中不得出现任何世界观概念（`内力`、`气血`、`门派`、`武学`、`银两` 等）；这些只能出现在世界包、测试夹具和界面默认主题文案里。
- `GameState` 必须可 `JSON.stringify` 往返（不用 Map/Set/类实例/undefined 值字段）。
- 所有面向玩家与世界作者的文字（日志、报错、校验信息）用中文。
- 不实现任何"按现实日期重置"的机制。
- 内部包通过 `"exports": { ".": "./src/index.ts" }` 直接暴露源码，不做构建步骤；包名：`@mud/engine-core`、`@mud/content-schema`、`@mud/client-web`。

## Review Focus

1. **作者在 Windows 上写的 YAML**（带 BOM、CRLF 换行）必须能正常解析 → Task 7 增加 BOM+CRLF 测试。
2. **中文 ID**（如 `房间.广场`）必须在引用、出口、存档中都能用 → Task 8 增加中文 ID 编译测试。
3. **浏览器标签页休眠很久后一次补 12 小时 tick**，必须瞬间完成、不逐 tick 产生事件 → Task 5 增加 `tick 43200` 测试。
4. **IndexedDB 里的存档损坏或来自旧世界**，界面不能白屏，要提示并允许覆盖新开 → Task 11 增加损坏存档测试。
5. **拾取超过堆叠上限**的物品要自动分堆，不丢失 → Task 4 增加超过 `maxStack` 的测试。

---

## 文件结构

```
package.json                     根脚本：test / typecheck / dev / validate
pnpm-workspace.yaml
tsconfig.base.json
vitest.config.ts                 test.projects = packages/*
.gitignore
README.md
packages/engine-core/
  package.json  tsconfig.json  vitest.config.ts
  src/index.ts                   统一导出
  src/rng.ts                     确定性随机数
  src/expr/lexer.ts parser.ts evaluate.ts index.ts   安全表达式
  src/content/types.ts           WorldBundle 及所有内容定义类型（编译后形态）
  src/state/types.ts             GameState / PlayerState
  src/state/newGame.ts           createNewGame
  src/systems/stats.ts           属性、修正器、资源上限
  src/systems/inventory.ts       堆叠与增删的纯函数（供事件应用器使用）
  src/systems/time.ts            游戏时间
  src/engine/events.ts           GameEvent 联合类型 + applyEvent
  src/engine/context.ts          EvalContext / EffectContext / CommandContext
  src/engine/engine.ts           Engine 类
  src/engine/plugin.ts           EnginePlugin 类型
  src/rules/exprScope.ts         条件/效果里表达式的变量解析
  src/rules/conditions.ts        内置条件
  src/rules/effects.ts           内置效果
  src/commands/types.ts          Command 联合类型
  src/commands/look.ts move.ts items.ts tick.ts debug.ts index.ts
  src/view/roomView.ts playerView.ts
  src/save/save.ts               serializeSave / loadSave
  test/fixtures/miniWorld.ts     手写 WorldBundle 夹具
  test/*.test.ts
packages/content-schema/
  package.json  tsconfig.json  vitest.config.ts
  src/index.ts
  src/files.ts                   WorldFiles 类型
  src/errors.ts                  WorldError / formatErrors
  src/parse.ts                   YAML 解析
  src/schema/manifest.ts map.ts items.ts npcs.ts rules.ts
  src/checks/refs.ts formulas.ts
  src/compile.ts                 compileWorld
  src/node/readWorldDir.ts       Node 读目录 → WorldFiles
  src/cli.ts                     runCli + 入口
  test/fixtures/files.ts         内存中的最小合法世界
  test/*.test.ts
packages/client-web/
  package.json  tsconfig.json  vite.config.ts  vitest.config.ts  index.html
  src/main.tsx App.tsx
  src/theme/tokens.css global.css applyTheme.ts
  src/worlds/builtinWorlds.ts
  src/persistence/saveStore.ts
  src/game/GameSession.ts useGame.ts
  src/screens/WorldSelect.tsx SlotSelect.tsx GameScreen.tsx
  src/components/WorldErrors.tsx StatusBar.tsx ScenePanel.tsx MessageLog.tsx
                 TabBar.tsx CharacterPanel.tsx InventoryPanel.tsx SystemMenu.tsx
  test/*.test.tsx
worlds/sample-town/
  world.yaml  maps/town.yaml  items/basic.yaml  npcs/town.yaml
```

---

### Task 1: 仓库骨架与确定性随机数

**Files:**
- Create: `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `vitest.config.ts`, `.gitignore`
- Create: `packages/engine-core/package.json`, `packages/engine-core/tsconfig.json`, `packages/engine-core/vitest.config.ts`, `packages/engine-core/src/index.ts`, `packages/engine-core/src/rng.ts`
- Test: `packages/engine-core/test/rng.test.ts`

**Interfaces:**
- Produces:
  - `interface RngHolder { rng: number }`（uint32 状态）
  - `nextRandom(holder: RngHolder): number` —— 返回 `[0,1)`，并推进 `holder.rng`（mulberry32）
  - `randomInt(holder: RngHolder, min: number, max: number): number` —— 闭区间
  - 根脚本：`pnpm test`（`vitest run`）、`pnpm typecheck`（`pnpm -r typecheck`，每个包 `tsc --noEmit`）

- [ ] **Step 1: 建骨架**：根 `package.json`（`private: true`，`packageManager: pnpm@11`，devDeps `typescript`、`vitest`、`tsx`），`pnpm-workspace.yaml`（`packages: ["packages/*"]`），`tsconfig.base.json`（`strict`、`target ES2022`、`module ESNext`、`moduleResolution Bundler`、`noUncheckedIndexedAccess: true`），根 `vitest.config.ts` 用 `test.projects: ['packages/*']`。`.gitignore` 含 `node_modules`、`dist`、`*.local`。运行 `pnpm install`，期望成功。

- [ ] **Step 2: 写失败测试** `packages/engine-core/test/rng.test.ts`

```ts
import { nextRandom, randomInt } from '../src/rng';
test('同种子同序列', () => {
  const a = { rng: 42 }, b = { rng: 42 };
  const sa = Array.from({ length: 5 }, () => nextRandom(a));
  const sb = Array.from({ length: 5 }, () => nextRandom(b));
  expect(sa).toEqual(sb);
});
test('不同种子不同序列', () => {
  expect(nextRandom({ rng: 1 })).not.toBe(nextRandom({ rng: 2 }));
});
test('取值范围与状态为 uint32', () => {
  const h = { rng: 7 };
  for (let i = 0; i < 1000; i++) {
    const v = nextRandom(h);
    expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(1);
    expect(Number.isInteger(h.rng) && h.rng >= 0 && h.rng <= 0xffffffff).toBe(true);
  }
});
test('randomInt 闭区间两端都能取到', () => {
  const h = { rng: 9 }; const seen = new Set<number>();
  for (let i = 0; i < 1000; i++) seen.add(randomInt(h, 1, 3));
  expect([...seen].sort()).toEqual([1, 2, 3]);
});
```

- [ ] **Step 3: 运行确认失败**：`pnpm vitest run packages/engine-core/test/rng.test.ts`，期望 FAIL（模块不存在）。
- [ ] **Step 4: 实现** `src/rng.ts`（mulberry32），`src/index.ts` 导出。
- [ ] **Step 5: 运行确认通过**：同上命令 PASS；`pnpm typecheck` 无错误。
- [ ] **Step 6: 提交** `git add -A; git commit -m "chore: 仓库骨架与确定性随机数"`

---

### Task 2: 安全表达式求值器

**Files:**
- Create: `packages/engine-core/src/expr/lexer.ts`, `parser.ts`, `evaluate.ts`, `index.ts`
- Test: `packages/engine-core/test/expr.test.ts`

**Interfaces:**
- Produces:
  - `interface CompiledExpr { src: string; ast: ExprNode; identifiers: string[] }` —— `identifiers` 为去重后的完整点路径（如 `self.根骨`）
  - `compileExpr(src: string): CompiledExpr` —— 语法错误抛 `ExprSyntaxError`
  - `evalExpr(expr: CompiledExpr, resolve: (path: string) => number | undefined): number`
  - `class ExprSyntaxError extends Error { pos: number }`、`class ExprEvalError extends Error`
  - `EXPR_FUNCTIONS: readonly string[]` = `['min','max','floor','ceil','round','abs','sqrt','pow','clamp']`

规则：标识符首字符 `[A-Za-z_\u4e00-\u9fff]`，后续可加数字，用 `.` 连接成路径；布尔结果为 1/0；除以 0 结果为 0；优先级从低到高：`?:` < `||` < `&&` < `== !=` < `< <= > >=` < `+ -` < `* / %` < 一元 `! -` < `^`（右结合）< 调用/括号。未知函数在**编译期**报错；未知变量在**求值期**报 `ExprEvalError('未知变量 xxx')`。

- [ ] **Step 1: 写失败测试**

```ts
import { compileExpr, evalExpr, ExprSyntaxError, ExprEvalError } from '../src/expr';
const r = (m: Record<string, number>) => (p: string) => m[p];
const ev = (s: string, m = {}) => evalExpr(compileExpr(s), r(m));
test('四则与优先级', () => {
  expect(ev('1 + 2 * 3')).toBe(7); expect(ev('(1 + 2) * 3')).toBe(9);
  expect(ev('2 ^ 3 ^ 2')).toBe(512); expect(ev('-2 ^ 2')).toBe(-4); expect(ev('7 % 4')).toBe(3);
});
test('中文变量与路径', () => {
  const c = compileExpr('臂力 * 2 + self.根骨');
  expect(c.identifiers).toEqual(['臂力', 'self.根骨']);
  expect(evalExpr(c, r({ 臂力: 5, 'self.根骨': 3 }))).toBe(13);
});
test('函数', () => {
  expect(ev('max(1, 5, 3)')).toBe(5); expect(ev('clamp(15, 0, 10)')).toBe(10); expect(ev('floor(2.7)')).toBe(2);
});
test('逻辑、比较与三元', () => {
  expect(ev('3 > 2 && 1 == 1')).toBe(1); expect(ev('!0')).toBe(1);
  expect(ev('1 ? 10 : 20')).toBe(10); expect(ev('0 || 0')).toBe(0);
});
test('除以零得 0', () => { expect(ev('7 / 0')).toBe(0); });
test('语法错误带位置', () => {
  expect(() => compileExpr('1 +')).toThrow(ExprSyntaxError);
  try { compileExpr('1 $ 2'); } catch (e) { expect((e as ExprSyntaxError).pos).toBe(2); }
  expect(() => compileExpr('foo(1)')).toThrow(/未知函数 foo/);
});
test('未知变量', () => {
  expect(() => ev('foo + 1')).toThrow(ExprEvalError);
  expect(() => ev('foo + 1')).toThrow(/未知变量 foo/);
});
```

- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/engine-core/test/expr.test.ts` FAIL。
- [ ] **Step 3: 实现**：手写词法器 + 递归下降解析器 + AST 遍历求值；不用 `eval`/`new Function`。
- [ ] **Step 4: 运行确认通过**。
- [ ] **Step 5: 提交** `git commit -m "feat(engine): 安全表达式求值器"`

---

### Task 3: 内容类型、游戏状态与属性系统

**Files:**
- Create: `packages/engine-core/src/content/types.ts`, `src/state/types.ts`, `src/state/newGame.ts`, `src/systems/stats.ts`, `src/systems/time.ts`
- Create: `packages/engine-core/test/fixtures/miniWorld.ts`
- Test: `packages/engine-core/test/stats.test.ts`, `test/time.test.ts`

**Interfaces:**
- Consumes: `compileExpr`, `evalExpr`（Task 2）
- Produces（`content/types.ts`，编译后形态，引擎只认这个）：

```ts
export type Id = string;
export type FlagValue = boolean | number | string;
export interface Condition { type: string; [k: string]: unknown }
export interface Effect { type: string; [k: string]: unknown }
export interface ModifierDef { stat: Id; add?: number; mul?: number }   // mul: 0.1 = +10%
export interface StatDef { id: Id; name: string; kind: 'base' | 'derived' | 'resource';
  default?: number; formula?: string; max?: string; hidden?: boolean }
export interface SlotDef { id: Id; name: string }
export interface ThemeDef { colors?: Partial<Record<'paper'|'paperDeep'|'ink'|'inkLight'|'accent'|'gold'|'line', string>>;
  fonts?: { body?: string; title?: string } }
export interface ItemStack { item: Id; count: number }
export interface WorldManifest { id: Id; name: string; version: string; description?: string;
  engineVersion: string;            // M1 固定 "1"
  start: { room: Id; stats?: Record<Id, number>; items?: ItemStack[] };
  stats: StatDef[]; equipmentSlots: SlotDef[]; currencyStat?: Id;
  time: { ticksPerHour: number; hourNames: string[]; startHour: number };
  globalFlags: Id[]; idRenames: Record<Id, Id>; plugins: string[];
  theme?: ThemeDef; terms?: Record<string, string> }
export interface AreaDef { id: Id; name: string; description?: string }
export interface ExitDef { dir: string; to: Id; visibleIf?: Condition; requires?: Condition; blockedText?: string }
export interface RoomDef { id: Id; area: Id; name: string; description: string;
  exits: ExitDef[]; items: ItemStack[]; npcs: Id[] }
export interface ItemDef { id: Id; name: string; description: string; stackable: boolean; maxStack: number;
  slot?: Id; modifiers: ModifierDef[]; use?: Effect[]; consumable: boolean; value: number; tags: string[] }
export interface NpcDef { id: Id; name: string; description: string }
export interface WorldBundle { manifest: WorldManifest; areas: Record<Id, AreaDef>; rooms: Record<Id, RoomDef>;
  items: Record<Id, ItemDef>; npcs: Record<Id, NpcDef> }
```

- Produces（`state/types.ts`）：

```ts
export type LogStyle = 'normal' | 'system' | 'say' | 'important' | 'error';
export interface LogEntry { tick: number; text: string; style: LogStyle }
export interface PlayerState { id: Id; name: string; room: Id; stats: Record<Id, number>;
  inventory: ItemStack[]; equipment: Record<Id, Id | null>; flags: Record<Id, FlagValue>;
  visitedRooms: Record<Id, true>; log: LogEntry[] }
export interface WorldState { tick: number; flags: Record<Id, FlagValue>; roomItems: Record<Id, ItemStack[]> }
export interface GameState { schemaVersion: 1; worldId: Id; worldVersion: string; rng: number;
  world: WorldState; players: Record<Id, PlayerState>; legacy: Record<string, unknown> }
export const LOG_LIMIT = 200;
```

  `PlayerState.stats` 存 base 属性值与 resource 当前值（derived 不存）。`legacy` 是跨周目预留区。
- Produces（函数）：
  - `createNewGame(bundle: WorldBundle, opts: { playerId: string; playerName: string; seed: number }): GameState` —— base 用 `default ?? 0` 再被 `start.stats` 覆盖；resource 当前值 = 上限；`world.tick = startHour * ticksPerHour`；`roomItems` 从各房间 `items` 复制；`visitedRooms` 含起点；`equipment` 每个槽为 `null`；`rng = seed >>> 0`；`legacy = {}`。
  - `getStat(bundle: WorldBundle, player: PlayerState, statId: Id): number` —— `(基础 + Σadd) × (1 + Σmul)`；derived 先按公式算（公式里裸名与 `self.x` 都指本人属性的最终值）再套修正器；resource 返回 `min(当前值, 上限)`。
  - `getStatMax(bundle, player, statId): number` —— 仅 resource，否则抛错。
  - `collectModifiers(bundle, player): ModifierDef[]` —— M1 只来自已装备物品。
  - 公式编译结果按 bundle 用 `WeakMap` 缓存。
  - `getGameTime(bundle, tick): { day: number; hourIndex: number; hourName: string }` —— `hourIndex = floor(tick / tph) % hourNames.length`，`day = floor(tick / (tph × hourNames.length)) + 1`。

- **夹具 `miniWorld()`**（之后所有引擎测试共用，内容必须如下）：
  - stats：`臂力` base 5；`根骨` base 4；`身法` base 3；`攻击` derived `臂力 * 2 + 身法`；`气血` resource max `根骨 * 10 + 50`；`银两` base 0。`currencyStat: '银两'`
  - slots：`weapon`（兵器）、`body`（衣服）
  - area `town`（小镇）
  - rooms：`room.square` 广场（出口：`北`→`room.inn`；`东`→`room.gate`，`requires: {type:'hasItem', item:'item.key', count:1}`，`blockedText: '城门紧锁。'`；`下`→`room.cellar`，`visibleIf: {type:'flag', flag:'cellar_found'}`）；`room.inn` 客栈（`南`→square，items `[{item:'item.sword',count:1}]`，npcs `['npc.waiter']`）；`room.gate` 城门（`西`→square）；`room.cellar` 地窖（`上`→square）
  - items：`item.sword` 木剑（slot weapon，modifiers `[{stat:'臂力',add:2},{stat:'攻击',mul:0.1}]`，不可堆叠）；`item.key` 铜钥匙（不可堆叠）；`item.pill` 金创药（可堆叠 maxStack 99，consumable，use `[{type:'addStat',stat:'气血',amount:30},{type:'text',text:'你服下金创药，气血恢复了。'}]`）
  - npc `npc.waiter` 店小二
  - start：room.square，stats `{银两:100}`，items `[{item:'item.pill',count:2}]`
  - time：tph 60，hourNames `子丑寅卯辰巳午未申酉戌亥` 12 个，startHour 4
  - globalFlags `['town_alarm']`；idRenames `{}`；plugins `[]`；engineVersion `"1"`

- [ ] **Step 1: 写夹具与失败测试** `stats.test.ts`

```ts
const b = miniWorld(); const s = createNewGame(b, { playerId: 'p1', playerName: '张三', seed: 1 });
const p = s.players.p1!;
test('新游戏初始值', () => {
  expect(getStat(b, p, '臂力')).toBe(5); expect(getStat(b, p, '攻击')).toBe(13);
  expect(getStatMax(b, p, '气血')).toBe(90); expect(getStat(b, p, '气血')).toBe(90);
  expect(getStat(b, p, '银两')).toBe(100);
  expect(s.world.tick).toBe(240); expect(p.visitedRooms['room.square']).toBe(true);
  expect(p.inventory).toEqual([{ item: 'item.pill', count: 2 }]);
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});
test('装备修正器作用于基础与派生属性', () => {
  const q = structuredClone(p); q.equipment.weapon = 'item.sword';
  expect(getStat(b, q, '臂力')).toBe(7); expect(getStat(b, q, '攻击')).toBeCloseTo(18.7);
});
test('资源当前值超过上限时按上限读', () => {
  const q = structuredClone(p); q.stats['气血'] = 500; expect(getStat(b, q, '气血')).toBe(90);
});
```

  `time.test.ts`：`getGameTime(b, 240)` → `{day:1, hourIndex:4, hourName:'辰'}`；`getGameTime(b, 720)` → `{day:2, hourIndex:0, hourName:'子'}`。
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/engine-core/test/stats.test.ts packages/engine-core/test/time.test.ts`
- [ ] **Step 3: 实现** 上述类型与函数。
- [ ] **Step 4: 运行确认通过**，`pnpm typecheck` 通过。
- [ ] **Step 5: 提交** `git commit -m "feat(engine): 内容类型、游戏状态与属性系统"`

---

### Task 4: 引擎核心——事件、条件、效果、插件

**Files:**
- Create: `packages/engine-core/src/engine/events.ts`, `context.ts`, `engine.ts`, `plugin.ts`, `src/systems/inventory.ts`, `src/rules/exprScope.ts`, `src/rules/conditions.ts`, `src/rules/effects.ts`, `src/commands/types.ts`
- Create: `packages/engine-core/test/fixtures/testPlugin.ts` —— 导出 `testPlugin: EnginePlugin`，只含指令 `test.run {playerId, effects: Effect[]}`（依次执行效果）；Task 5、Task 6 的测试也用它
- Test: `packages/engine-core/test/engine.test.ts`, `test/rules.test.ts`

**Interfaces:**
- Consumes: Task 1–3 全部
- Produces:

```ts
// events.ts
export type GameEvent =
  | { type: 'log'; playerId: Id; text: string; style: LogStyle }
  | { type: 'playerMoved'; playerId: Id; from: Id; to: Id }
  | { type: 'roomVisited'; playerId: Id; room: Id }
  | { type: 'itemAdded'; playerId: Id; item: Id; count: number }
  | { type: 'itemRemoved'; playerId: Id; item: Id; count: number }
  | { type: 'roomItemAdded'; room: Id; item: Id; count: number }
  | { type: 'roomItemRemoved'; room: Id; item: Id; count: number }
  | { type: 'equipped'; playerId: Id; slot: Id; item: Id }      // 物品从背包移到槽位
  | { type: 'unequipped'; playerId: Id; slot: Id; item: Id }    // 物品从槽位回到背包
  | { type: 'statSet'; playerId: Id; stat: Id; value: number }
  | { type: 'flagSet'; scope: 'player' | 'world'; playerId?: Id; flag: Id; value: FlagValue }
  | { type: 'timeAdvanced'; ticks: number };
export function applyEvent(state: GameState, bundle: WorldBundle, ev: GameEvent): void  // 原地修改
// inventory.ts
export function addToStacks(stacks: ItemStack[], def: ItemDef, count: number): void   // 按 stackable/maxStack 分堆
export function removeFromStacks(stacks: ItemStack[], item: Id, count: number): number // 返回实际移除数
export function countItem(stacks: ItemStack[], item: Id): number
// context.ts
export interface EvalContext { bundle: WorldBundle; state: GameState; playerId: Id; rng: RngHolder }
export interface EffectContext extends EvalContext {
  emit(ev: GameEvent): void; check(c: Condition): boolean; run(effects: Effect[]): void }
export interface CommandContext extends EffectContext { debug: boolean }
export type ConditionHandler = (params: Condition, ctx: EvalContext & { check(c: Condition): boolean }) => boolean;
export type EffectHandler = (params: Effect, ctx: EffectContext) => void;
export type CommandHandler = (cmd: Command, ctx: CommandContext) => string | void; // 返回字符串 = 拒绝
// plugin.ts
export interface EnginePlugin { name: string; conditions?: Record<string, ConditionHandler>;
  effects?: Record<string, EffectHandler>; commands?: Record<string, CommandHandler> }
// commands/types.ts
export type Command =
  | { type: 'look'; playerId: Id } | { type: 'move'; playerId: Id; dir: string }
  | { type: 'examine'; playerId: Id; target: Id }
  | { type: 'take'; playerId: Id; item: Id; count?: number } | { type: 'drop'; playerId: Id; item: Id; count?: number }
  | { type: 'equip'; playerId: Id; item: Id } | { type: 'unequip'; playerId: Id; slot: Id }
  | { type: 'use'; playerId: Id; item: Id } | { type: 'tick'; ticks: number }
  | { type: 'debug.goto'; playerId: Id; room: Id } | { type: 'debug.give'; playerId: Id; item: Id; count?: number }
  | { type: 'debug.setFlag'; playerId: Id; flag: Id; value?: FlagValue }
  | { type: string; playerId?: Id; [k: string]: unknown };   // 插件指令
// engine.ts
export type DispatchResult = { ok: true; events: GameEvent[] } | { ok: false; error: string; events: [] };
export class Engine {
  constructor(bundle: WorldBundle, state: GameState, opts?: { plugins?: EnginePlugin[]; debug?: boolean });
  readonly bundle: WorldBundle; get state(): GameState;
  dispatch(cmd: Command): DispatchResult;
  subscribe(listener: (events: GameEvent[], state: GameState) => void): () => void;
  checkCondition(c: Condition, playerId: Id): boolean;
}
```

行为约定：
- `emit` = 立即 `applyEvent` 并记录，所以后续效果能看到前面的结果。随机数直接推进 `state.rng`（只在指令处理端发生，不经过事件）。
- 指令处理器必须先校验再 `emit`；返回拒绝字符串时若已 emit 过事件，引擎抛开发错误。
- 未知指令 → `{ok:false, error:'未知指令：xxx'}`；带 `playerId` 但玩家不存在 → `'玩家不存在：xxx'`。运行时遇到未注册的条件/效果类型直接抛错（校验器负责提前拦截）。
- 每次成功 dispatch，订阅者收到一次 `(events, state)`；拒绝时不通知。
- `log` 应用时把玩家日志截到最后 `LOG_LIMIT` 条。
- 内置条件：`all {conds}`、`any {conds}`、`not {cond}`、`flag {flag, equals?}`（无 equals 时判真值）、`hasItem {item, count}`、`stat {stat, gte?, lte?, eq?}`、`hour {hours: number[]}`、`chance {p}`、`expr {expr}`、`inRoom {room}`。
- 内置效果：`text {text, style?='normal'}`、`setFlag {flag, value=true}`、`giveItem {item, count=1}`、`takeItem {item, count=1}`（最多扣到 0，emit 实际数量，0 则不 emit）、`addStat {stat, amount}`（resource 夹在 `[0, 上限]`）、`setStat {stat, value}`、`moveTo {room}`、`if {cond, then, else?}`。
- 标记作用域：flag 在 `manifest.globalFlags` 中 → world，否则 → player。
- 表达式变量（`exprScope.ts`）：裸名或 `player.<属性>` → 当前玩家属性最终值；`flag.<名>` → 标记数值（true=1、false/未设=0、字符串=1）；`time.hour`、`time.day`。

- [ ] **Step 1: 写失败测试**。用 `testPlugin` 的 `test.run` 直接执行效果列表。要覆盖：
  - `giveItem` 可堆叠合并：已有 2 个 pill，再给 2 → `[{item:'item.pill',count:4}]`
  - **超过堆叠上限分堆**：给 pill 200 → 背包里 pill 堆为 `[99, 99, 4]`（含原有 2）
  - 不可堆叠：给 key 2 → 两个 `{item:'item.key',count:1}`
  - `takeItem` 超量：有 2 扣 5 → 事件 `itemRemoved count 2`，背包无 pill
  - `addStat 气血 -1000` → 0；`+1000` → 90
  - `setFlag town_alarm` → `state.world.flags.town_alarm === true`；`setFlag met` → `players.p1.flags.met === true`
  - `if` + `chance 0.5`：两个引擎都用 seed 42 各跑 10 次，事件序列 `toEqual`
  - 条件组合：`all[flag a, not flag b]` 在 a=true,b 未设时为 true；`any[]` 为 false；`all[]` 为 true
  - `expr 'player.臂力 >= 5 && flag.met == 0'` 为 true；`inRoom room.square` 为 true
  - 订阅：dispatch 一次，监听者调用 1 次；取消订阅后 0 次
  - 拒绝：`{type:'nope'}` → `ok:false`、error `'未知指令：nope'`、state 前后 `JSON.stringify` 相同
  - 日志上限：插入 250 条 text → 玩家 log 长度 200，最后一条是第 250 条
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/engine-core/test/engine.test.ts packages/engine-core/test/rules.test.ts`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**。
- [ ] **Step 5: 提交** `git commit -m "feat(engine): 指令事件核心、条件效果注册表与插件机制"`

---

### Task 5: 内置指令、时间推进与视图

**Files:**
- Create: `packages/engine-core/src/commands/look.ts`, `move.ts`, `items.ts`, `tick.ts`, `debug.ts`, `index.ts`, `src/view/roomView.ts`, `src/view/playerView.ts`
- Modify: `packages/engine-core/src/engine/engine.ts`（默认注册 `builtinCommands`），`src/index.ts`
- Test: `packages/engine-core/test/commands.test.ts`, `test/views.test.ts`

**Interfaces:**
- Consumes: `Engine`、`Command`、`CommandHandler`、`getGameTime`、`getStat`
- Produces:
  - `builtinCommands: Record<string, CommandHandler>`
  - `getRoomView(src: { bundle: WorldBundle; state: GameState }, playerId: Id): RoomView`

```ts
interface RoomView { id: Id; name: string; areaName: string; description: string;
  exits: { dir: string; to: Id; toName?: string }[];   // 只含可见出口；toName 仅对去过的房间给出
  items: { item: Id; name: string; count: number }[]; npcs: { id: Id; name: string }[] }
```

  - `getPlayerView(src, playerId): PlayerView`

```ts
interface PlayerView { name: string; room: Id; money?: number;
  time: { day: number; hourIndex: number; hourName: string };
  stats: { id: Id; name: string; kind: StatDef['kind']; value: number; max?: number }[]; // 不含 hidden
  inventory: { item: Id; name: string; count: number; equippable: boolean; usable: boolean }[];
  equipment: { slot: Id; slotName: string; item?: { id: Id; name: string } }[] }
```

指令行为（中文文案按下列原文）：
- `look`：log `【房间名】`（important）+ 描述（normal）。
- `examine target`：目标是本房间 NPC、地上物品、背包或装备中的物品 → log 其描述；否则拒绝 `'这里没有这个目标。'`。
- `move dir`：只在**可见**出口中找；找不到 → 拒绝 `'这个方向没有路。'`。`requires` 不满足 → 成功但不移动，log `blockedText ?? '此路不通。'`（system）。移动成功 → `playerMoved`，首次到达再 `roomVisited`，log `'你来到了{房间名}。'`（system）。
- `take item count?`：本房间地上没有 → 拒绝 `'这里没有这件东西。'`；默认拿走全部 → `roomItemRemoved` + `itemAdded`，log `'你拾起了{名}×{数}。'`（数量为 1 时省略 `×1`）。
- `drop`：背包没有 → 拒绝 `'你身上没有这件东西。'`；放到地上。
- `equip item`：不在背包 → `'你身上没有这件东西。'`；无 slot → `'这件东西无法装备。'`；槽位已占先 `unequipped` 旧物再 `equipped`。log `'你装备了{名}。'`
- `unequip slot`：空槽 → `'该部位没有装备。'`
- `use item`：不在背包 → `'你身上没有这件东西。'`；无 `use` → `'这件东西无法使用。'`；consumable 先扣 1 个再执行 `use` 效果。
- `tick ticks`：`ticks` 须为正整数否则拒绝 `'时间参数无效。'`；只 emit 一个 `timeAdvanced`（O(1)，不逐 tick 循环）。
- `debug.*`：`Engine` 未开启 `debug` → 拒绝 `'调试指令未开启。'`。

- [ ] **Step 1: 写失败测试**（miniWorld，seed 1，玩家 p1）：
  - 向 `北` 走：`ok`、`room === 'room.inn'`、`visitedRooms['room.inn']`、最后一条 log `'你来到了客栈。'`
  - 无钥匙向 `东`：`ok`、仍在 square、最后一条 log `'城门紧锁。'`
  - 未设 `cellar_found` 时 `下` → 拒绝 `'这个方向没有路。'`，且 `getRoomView` 出口不含 `下`；`debug.setFlag cellar_found`（debug 引擎）后出口含 `下`，可以走
  - 在客栈 `take item.sword` → 背包有木剑、地上没有；再拿 → 拒绝 `'这里没有这件东西。'`
  - `equip item.sword` → `equipment.weapon === 'item.sword'`、背包无木剑、`getStat 攻击 ≈ 18.7`；`unequip weapon` → 木剑回背包
  - 先用 `testPlugin` 的 `test.run` 执行 `setStat 气血 10`，`use item.pill` → 气血 40、pill 剩 1；`use item.key`（先 debug.give）→ 拒绝 `'这件东西无法使用。'`
  - `drop item.pill` → `world.roomItems['room.square']` 含 pill
  - `examine npc.waiter` 在客栈 → log 为店小二描述；在广场 → 拒绝
  - `tick 60` → `world.tick === 300`，`getPlayerView().time.hourName === '巳'`
  - **`tick 43200`** → 只产生 1 个事件，耗时 < 50ms，`world.tick === 43440`
  - 非 debug 引擎 `debug.goto` → 拒绝 `'调试指令未开启。'`
  - `getRoomView`：初始时 `北` 出口 `toName` 为 `undefined`；去过客栈后为 `'客栈'`
  - `getPlayerView`：`money === 100`，`stats` 中 `气血` 的 `max === 90`
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/engine-core/test/commands.test.ts packages/engine-core/test/views.test.ts`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**。
- [ ] **Step 5: 提交** `git commit -m "feat(engine): 内置指令、时间推进与视图"`

---

### Task 6: 存档（宽容加载、ID 改名）与确定性

**Files:**
- Create: `packages/engine-core/src/save/save.ts`
- Modify: `packages/engine-core/src/index.ts`
- Test: `packages/engine-core/test/save.test.ts`, `test/determinism.test.ts`

**Interfaces:**
- Consumes: `GameState`、`WorldBundle`、`createNewGame`
- Produces:
  - `SAVE_FORMAT = 'meta-mud-save'`、`SAVE_FORMAT_VERSION = 1`
  - `serializeSave(state: GameState, meta: { savedAt: number }): string` → `{ format, formatVersion, savedAt, worldId, worldVersion, state }`
  - `loadSave(json: string, bundle: WorldBundle): { state: GameState; warnings: string[]; savedAt: number }`
  - `class SaveLoadError extends Error`

加载规则（按顺序）：
1. 非 JSON 或 `format` 不符 → `SaveLoadError('不是有效的存档文件')`；`formatVersion` 大于支持值 → `'存档版本过新，请升级游戏'`；`worldId` 不符 → `'存档属于世界「{存档worldId}」，当前世界是「{manifest.id}」'`。
2. 套用 `manifest.idRenames`：物品 ID（背包、装备、地上）、房间 ID（玩家位置、`visitedRooms`、`roomItems` 的键）、属性 ID（`stats` 的键）。
3. 清理：不存在的物品移除，警告 `'物品「{id}」已不存在，已移除'`；玩家位置不存在 → 移到起点，警告 `'所在地点「{id}」已不存在，已回到起点'`；不存在的属性删除（不警告）；缺失的属性按默认补上（不警告）；不存在的装备槽 → 物品退回背包。
4. 世界版本不同 → 警告 `'存档来自世界版本 {旧}，当前版本 {新}'`，并把 `state.worldVersion` 改为当前版本。

- [ ] **Step 1: 写失败测试**
  - 往返：新游戏走几步后 `loadSave(serializeSave(s,{savedAt:1}), b).state` 与 `s` `toEqual`，`warnings` 为 `[]`
  - 改名：背包有 `item.sword` 的存档，用 `idRenames: {'item.sword':'item.woodsword'}` 且物品表里只有 `item.woodsword` 的 bundle 加载 → 背包里是 `item.woodsword`，没有警告
  - 删除：bundle 去掉 `item.key` 后加载有钥匙的存档 → 钥匙消失，`warnings` 含 `'物品「item.key」已不存在，已移除'`
  - 玩家在已删除的 `room.cellar` → 回到 `room.square`，有对应警告
  - 世界不符、乱码字符串 → 抛 `SaveLoadError`，消息符合上面的原文
  - `determinism.test.ts`：两个 `createNewGame(seed 7)` 的引擎跑同一串指令（含用 `test.run` 执行的带 `chance` 的 `if` 效果）→ `JSON.stringify(state)` 完全相同
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/engine-core/test/save.test.ts packages/engine-core/test/determinism.test.ts`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**，并运行护栏检查：

```powershell
Select-String -Path packages/engine-core/src -Recurse -Pattern 'Math\.random|Date\.now|setTimeout|setInterval|eval\(|new Function|document\.|window\.|内力|气血|门派|武学|银两'
```

  期望：无输出（`Select-String` 不支持 `-Recurse` 时改用 `Get-ChildItem packages/engine-core/src -Recurse -File | Select-String -Pattern ...`）。
- [ ] **Step 5: 提交** `git commit -m "feat(engine): 存档宽容加载、ID 改名与确定性测试"`

---

### Task 7: 世界包解析与数据结构（content-schema 上）

**Files:**
- Create: `packages/content-schema/package.json`（deps：`zod`、`yaml`、`@mud/engine-core: workspace:*`），`tsconfig.json`，`vitest.config.ts`
- Create: `src/index.ts`, `src/files.ts`, `src/errors.ts`, `src/parse.ts`, `src/schema/manifest.ts`, `src/schema/map.ts`, `src/schema/items.ts`, `src/schema/npcs.ts`, `src/schema/rules.ts`
- Test: `packages/content-schema/test/parse.test.ts`, `test/rules.test.ts`, `test/schema.test.ts`

**Interfaces:**
- Consumes: `Condition`、`Effect` 等内容类型（Task 3）
- Produces:
  - `type WorldFiles = Record<string, string>` —— 键为相对世界根目录的 `/` 分隔路径，如 `maps/town.yaml`
  - `interface WorldError { file: string; path: string; message: string; severity: 'error' | 'warning' }`
  - `formatErrors(errs: WorldError[]): string` —— 每行 `{file} › {path}：{message}`
  - `parseYamlFile(file: string, text: string): { data?: unknown; errors: WorldError[] }` —— 先去 BOM，接受 CRLF；YAML 语法错误的 message 形如 `'YAML 语法错误（第 {行} 行）：{原因}'`
  - `interface RuleSpec { primary?: string; params: z.ZodType; refs?: (p: Record<string, unknown>) => RefCheck[] }`
  - `interface RefCheck { kind: 'item' | 'room' | 'stat' | 'npc' | 'area' | 'slot'; id: string; path: string }`
  - `interface SchemaPlugin { name: string; conditions?: Record<string, RuleSpec>; effects?: Record<string, RuleSpec> }`
  - `builtinConditionSpecs`、`builtinEffectSpecs: Record<string, RuleSpec>`（与 Task 4 内置条件/效果一一对应，primary：`flag→flag`、`hasItem→item`、`inRoom→room`、`hour→hours`、`chance→p`、`expr→expr`、`text→text`、`setFlag→flag`、`giveItem→item`、`takeItem→item`、`moveTo→room`）
  - `normalizeCondition(raw: unknown, file: string, path: string, specs): { value?: Condition; errors: WorldError[]; refs: RefCheck[]; exprs: { src: string; path: string }[] }`，`normalizeEffects(raw: unknown, ...)` 同理返回 `Effect[]`
  - zod 模式：`manifestSchema`、`mapFileSchema`（`{ area: AreaDef, rooms: RoomDef 作者形态[] }`）、`itemsFileSchema`（`{ items: [...] }`）、`npcsFileSchema`（`{ npcs: [...] }`）；作者形态中可省略的字段由 zod `default` 补齐（`exits: []`、`items: []`、`npcs: []`、`modifiers: []`、`stackable: false`、`maxStack: 1`（可堆叠时默认 99）、`consumable: false`、`value: 0`、`tags: []`、`globalFlags: []`、`idRenames: {}`、`plugins: []`、`engineVersion: "1"`）
  - 全局调用 `z.config(z.locales.zhCN())`，zod 报错为中文

作者写法规则（写进 `rules.ts` 顶部注释，M5 写进创作手册）：每个条件/效果是**只有一个键**的映射 `{ 类型: 参数 }`；参数是标量时填入该类型的 primary 字段；`all`/`any` 的值是数组，`not` 的值是单个条件，`if` 的值是 `{ cond, then, else }`。

- [ ] **Step 1: 写失败测试**
  - `parseYamlFile` 处理 `'\uFEFFname: 小镇\r\nversion: "1"\r\n'` → `data` 为 `{name:'小镇', version:'1'}`，无错误
  - YAML 语法错误 → 一条 error，`file` 正确，message 匹配 `/第 \d+ 行/`
  - `normalizeCondition({flag:'x'})` → `{type:'flag', flag:'x'}`
  - `{hasItem:{item:'item.key',count:2}}` → `{type:'hasItem', item:'item.key', count:2}`，`refs` 含 `{kind:'item', id:'item.key'}`
  - `{all:[{flag:'a'},{not:{flag:'b'}}]}` → 嵌套正确
  - `normalizeEffects([{giveItem:'item.key'}])` → `[{type:'giveItem', item:'item.key', count:1}]`
  - `{fly:1}` → 错误 `'未知的条件类型「fly」'`，`path` 为传入路径
  - `{flag:'a', hasItem:'b'}` → 错误 `'每个条件只能写一个类型'`
  - `{expr:'1 +'}` 不在此处报语法错，但 `exprs` 收集到 `{src:'1 +', path}`（语法检查在 Task 8）
  - `manifestSchema` 缺 `name` → 错误 `path === 'name'` 且 message 含中文字符 `/[\u4e00-\u9fff]/`
- [ ] **Step 2: 运行确认失败**：`pnpm install; pnpm vitest run packages/content-schema`
- [ ] **Step 3: 实现**。zod 的 issue 路径转成 `rooms[0].exits[1].to` 形式。
- [ ] **Step 4: 运行确认通过**。
- [ ] **Step 5: 提交** `git commit -m "feat(schema): 世界包解析、数据结构与条件效果规范化"`

---

### Task 8: 世界编译器、交叉校验与命令行

**Files:**
- Create: `packages/content-schema/src/checks/refs.ts`, `src/checks/formulas.ts`, `src/compile.ts`, `src/node/readWorldDir.ts`, `src/cli.ts`
- Create: `packages/content-schema/test/fixtures/files.ts`
- Modify: `packages/content-schema/package.json`（`bin: { "mud-world": "src/cli.ts" }`，script `cli: tsx src/cli.ts`）；根 `package.json` 加 `"validate": "pnpm --filter @mud/content-schema exec tsx src/cli.ts validate"`
- Test: `packages/content-schema/test/compile.test.ts`, `test/cli.test.ts`

**Interfaces:**
- Consumes: Task 7 全部；`compileExpr`、`EXPR_FUNCTIONS`（Task 2）；`WorldBundle`（Task 3）
- Produces:
  - `type CompileResult = { ok: true; bundle: WorldBundle; warnings: WorldError[] } | { ok: false; errors: WorldError[]; warnings: WorldError[] }`
  - `compileWorld(files: WorldFiles, opts?: { plugins?: SchemaPlugin[] }): CompileResult`
  - `readWorldDir(dir: string): Promise<WorldFiles>`（只收 `.yaml`/`.yml`，路径转 `/`）
  - `runCli(argv: string[], io?: { log(s: string): void; error(s: string): void }): Promise<number>` —— `validate <dir>`：通过时输出 `'世界「{name}」校验通过（{房间数} 个房间，{物品数} 件物品）'`，返回 0；失败输出 `formatErrors` 并返回 1。`build <dir> --out <file>`：通过时写出 bundle JSON。`cli.ts` 底部：作为入口执行时 `process.exit(await runCli(process.argv.slice(2)))`。

文件分派：`world.yaml` → 清单；`maps/` → 地图；`items/` → 物品；`npcs/` → NPC；其他 → 警告 `'未识别的文件，已忽略'`。缺 `world.yaml` → 错误 `'缺少 world.yaml'`。

校验项与报错原文：
- 同类 ID 重复 → `'重复的 ID「{id}」（另见 {另一个文件}）'`
- 引用不存在 → `'{类别中文}「{id}」不存在'`（类别：房间/物品/属性/NPC/区域/装备槽）；覆盖出口 `to`、房间 `area`、房间物品与 NPC、`start.room`、`start.items`、`start.stats` 键、物品 `slot`、修正器 `stat`、`currencyStat`、条件效果里的 refs
- 同一房间出口方向重复 → `'出口方向「{dir}」重复'`
- 属性公式：语法错误 → `'公式语法错误：{原因}'`；变量不是已定义属性（允许裸名与 `self.` 前缀）→ `'属性公式里的「{名}」不是已定义的属性'`；循环 → `'属性公式循环引用：{a} → {b} → {a}'`；`derived` 缺 `formula`、`resource` 缺 `max` → `'{种类}属性必须填写 {字段}'`
- 条件里的 `expr`：语法错误同上；变量根必须是已定义属性、`player`、`flag` 或 `time` → 否则 `'表达式里的「{名}」无法识别'`
- `currencyStat` 必须是 base 属性；`time.hourNames` 非空、`startHour` 在范围内
- `idRenames` 的目标 ID 不存在 → 警告（不是错误）

- [ ] **Step 1: 写夹具与失败测试**。`files.ts` 导出 `validFiles(): WorldFiles`（与 miniWorld 同构的最小合法世界，YAML 文本，含 `world.yaml`、`maps/town.yaml`、`items/basic.yaml`、`npcs/town.yaml`）。测试：
  - `validFiles()` 编译 → `ok`，`Object.keys(bundle.rooms)` 含 `room.square`，出口 `requires` 已规范化为 `{type:'hasItem', item:'item.key', count:1}`
  - 出口指向 `room.nowhere` → 错误 `file: 'maps/town.yaml'`、`path: 'rooms[0].exits[0].to'`、message `'房间「room.nowhere」不存在'`
  - 两个地图文件各有 `room.square` → 重复 ID 错误，message 含另一个文件名
  - 公式循环 `甲: 乙 + 1`、`乙: 甲 + 1` → 循环引用错误
  - 公式 `力量 * 2`（未定义）→ `'属性公式里的「力量」不是已定义的属性'`
  - 条件 `expr: '1 +'` → `'公式语法错误'` 开头的错误
  - **中文 ID**：房间 ID 改为 `房间.广场`、`房间.客栈` 并互相引用 → `ok`
  - 多出 `notes/readme.yaml` → warning `'未识别的文件，已忽略'`，仍 `ok`
  - `cli.test.ts`：把 `validFiles()` 写到 `os.tmpdir()` 下一个**含中文名**的临时目录，`runCli(['validate', dir], io)` 返回 0 且输出含 `'校验通过'`；改坏一个出口后返回 1 且输出含 `'不存在'`
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/content-schema`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**。
- [ ] **Step 5: 提交** `git commit -m "feat(schema): 世界编译器、交叉校验与命令行"`

---

### Task 9: 试炼小镇世界包与端到端测试

**Files:**
- Create: `worlds/sample-town/world.yaml`, `maps/town.yaml`, `items/basic.yaml`, `npcs/town.yaml`
- Test: `packages/content-schema/test/sampleTown.test.ts`

**Interfaces:**
- Consumes: `readWorldDir`、`compileWorld`、`Engine`、`createNewGame`、`getRoomView`
- Produces: 世界 `id: sample-town`、`name: 试炼小镇`，界面与 Task 11 的测试都依赖以下内容

内容（在 miniWorld 基础上）：
- 房间同 miniWorld（`room.square` 广场、`room.inn` 客栈、`room.gate` 城门、`room.cellar` 地窖），每个房间写 2～3 句武侠味描述。
- 物品：木剑、铜钥匙、金创药（同 miniWorld），加 `item.torch` 火折子（可堆叠，consumable: false），`use`：

```yaml
use:
  - if:
      cond: { inRoom: room.square }
      then:
        - setFlag: cellar_found
        - text: 火光中，你发现广场角落有一块松动的石板。
      else:
        - text: 你点燃火折子四下照了照，什么也没发现。
```

- 物品摆放：客栈地上有木剑、火折子；地窖地上有铜钥匙；城门地上有金创药 ×3。
- NPC：店小二（客栈）。
- 清单含 `theme`（可只写一两个颜色，用来验证主题覆盖）与 `terms: { inventory: 行囊, character: 人物, scene: 场景 }`。

- [ ] **Step 1: 写失败测试** `sampleTown.test.ts`：`readWorldDir('../../worlds/sample-town')`（用 `path.resolve(__dirname, ...)`）→ `compileWorld` 为 `ok` 且无 warning；新游戏后依次 dispatch：`move 北`、`take item.sword`、`take item.torch`、`equip item.sword`、`move 南`、`use item.torch`、`move 下`、`take item.key`、`move 上`、`move 东` → 每步 `ok`，最终 `room === 'room.gate'`，`getRoomView` 的物品含金创药 ×3。
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/content-schema/test/sampleTown.test.ts`
- [ ] **Step 3: 写世界包 YAML**。
- [ ] **Step 4: 运行确认通过**，并运行 `pnpm validate ../../worlds/sample-town`，期望输出 `世界「试炼小镇」校验通过（4 个房间，4 件物品）`。
- [ ] **Step 5: 提交** `git commit -m "feat(world): 试炼小镇世界包与端到端测试"`

---

### Task 10: 网页端骨架、武侠主题与世界选择

**Files:**
- Create: `packages/client-web/package.json`（deps：`react`、`react-dom`、`@mud/engine-core`、`@mud/content-schema`、`idb-keyval`、`lxgw-wenkai-webfont`、`@fontsource/noto-serif-sc`；devDeps：`vite`、`@vitejs/plugin-react`、`@types/react`、`@types/react-dom`、`jsdom`、`@testing-library/react`、`@testing-library/user-event`、`@testing-library/jest-dom`、`fake-indexeddb`），`tsconfig.json`，`vite.config.ts`，`vitest.config.ts`（`environment: 'jsdom'`），`index.html`（`lang="zh-CN"`，标题"元MUD"）
- Create: `src/main.tsx`, `src/App.tsx`, `src/theme/tokens.css`, `src/theme/global.css`, `src/theme/applyTheme.ts`, `src/worlds/builtinWorlds.ts`, `src/screens/WorldSelect.tsx`, `src/components/WorldErrors.tsx`
- Modify: 根 `package.json` 加 `"dev": "pnpm --filter @mud/client-web dev"`
- Test: `packages/client-web/test/worldSelect.test.tsx`, `test/theme.test.ts`

**Interfaces:**
- Consumes: `compileWorld`、`CompileResult`、`ThemeDef`
- Produces:
  - `interface BuiltinWorld { folder: string; result: CompileResult }`
  - `loadBuiltinWorlds(): BuiltinWorld[]` —— 用 `import.meta.glob('../../../../worlds/*/**/*.{yaml,yml}', { query: '?raw', import: 'default', eager: true })`，按第一级文件夹分组成 `WorldFiles` 再编译（路径层级以实际文件位置为准）
  - `applyTheme(theme?: ThemeDef, root?: HTMLElement): void` —— 设置 CSS 变量 `--paper --paper-deep --ink --ink-light --accent --gold --line --font-body --font-title`；未给的项恢复默认
  - `WorldSelect` props：`{ worlds: BuiltinWorld[]; onPick(bundle: WorldBundle): void }`；编译失败的世界显示名称（取文件夹名）+ "世界包有错误" + `WorldErrors` 列表（每行 `{file} › {path}：{message}`）
  - `App`：状态机 `世界选择 → 存档选择 → 游戏`（后两屏在 Task 11 接入，此任务先占位）

默认武侠主题（`tokens.css`）：
- `--paper: #f3ecdc` `--paper-deep: #e6d9bc` `--ink: #2b2622` `--ink-light: #6b6157` `--accent: #a8322d`（朱砂）`--gold: #9c7a3c` `--line: rgba(43,38,34,.22)`
- `--font-body: "LXGW WenKai", "Noto Serif SC", serif`；`--font-title: "Noto Serif SC", serif`（700）
- 页面背景为更深的墨灰；中间是最大宽 480px、高 `100dvh` 的竖屏"纸面"容器，纸面用多层 `radial-gradient` 模拟宣纸纹理（不用图片）
- 按钮：无圆角或极小圆角、细线边框、文字为主；主按钮为朱砂底白字的"印章"样式；所有可点区域最小 40px 高
- `vite.config.ts` 中 `server.fs.allow` 包含仓库根目录（世界包在包外）

- [ ] **Step 1: 写失败测试**
  - `theme.test.ts`：`applyTheme({ colors: { paper: '#000' } }, el)` 后 `el.style.getPropertyValue('--paper') === '#000'`，`--ink` 为默认 `#2b2622`
  - `worldSelect.test.tsx`：传入 `loadBuiltinWorlds()` 渲染 → 出现按钮 `试炼小镇`，点击后 `onPick` 收到 `manifest.id === 'sample-town'` 的 bundle；传入一个 `ok:false` 的假结果 → 显示 `世界包有错误` 和 `maps/town.yaml › rooms[0].exits[0].to：房间「room.nowhere」不存在`
- [ ] **Step 2: 运行确认失败**：`pnpm install; pnpm vitest run packages/client-web`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**；`pnpm dev` 启动后浏览器打开显示世界选择页（人工确认后关闭）。
- [ ] **Step 5: 提交** `git commit -m "feat(web): 网页端骨架、武侠主题与世界选择"`

---

### Task 11: 游戏界面、时间循环与本地存档

**Files:**
- Create: `packages/client-web/src/persistence/saveStore.ts`, `src/game/GameSession.ts`, `src/game/useGame.ts`, `src/screens/SlotSelect.tsx`, `src/screens/GameScreen.tsx`, `src/components/StatusBar.tsx`, `ScenePanel.tsx`, `MessageLog.tsx`, `TabBar.tsx`, `CharacterPanel.tsx`, `InventoryPanel.tsx`, `SystemMenu.tsx`
- Create: `README.md`
- Modify: `src/App.tsx`
- Test: `packages/client-web/test/saveStore.test.ts`, `test/gameScreen.test.tsx`, `test/slotSelect.test.tsx`

**Interfaces:**
- Consumes: `Engine`、`createNewGame`、`serializeSave`、`loadSave`、`SaveLoadError`、`getRoomView`、`getPlayerView`、`applyTheme`
- Produces:
  - `SLOT_COUNT = 3`
  - `interface SlotInfo { slot: number; status: 'empty' | 'ok' | 'corrupt'; playerName?: string; savedAt?: number; roomName?: string }`
  - `listSlots(worldId: string): Promise<SlotInfo[]>`、`readSlot(worldId, slot): Promise<string | undefined>`、`writeSlot(worldId, slot, json): Promise<void>`、`deleteSlot(worldId, slot): Promise<void>`（`idb-keyval`，键 `save:{worldId}:{slot}`；`listSlots` 内部用 `loadSave` 判断能否读出，失败标 `corrupt`）
  - `class GameSession`：`constructor(bundle, state, slot, deps: { now(): number; write(json: string): Promise<void>; setInterval; clearInterval })`；`engine: Engine`；`start()` 开启每秒 `tick 1`；`stop()`；`dispatch(cmd)`（非 tick 指令成功后 2 秒防抖自动存档）；每 30 秒自动存档；`onVisibility(visible: boolean)`：转为不可见时立即存档，恢复可见时按 `now()` 与上次 tick 的差补 `tick`（上限 43200 秒）；`exportSave(): string`
  - `useGame(session): { room: RoomView; player: PlayerView; log: LogEntry[] }`（`useSyncExternalStore` 订阅 `engine.subscribe`）
  - `SlotSelect` props：`{ bundle; onStart(session: GameSession): void; deps? }`；空位点击后输入角色名（默认 `无名侠客`）新开；`ok` 位点击读档（有 warnings 时先弹出列表，确认后进入）；`corrupt` 位显示 `存档损坏`，提供 `覆盖新开`

界面（参照设计文档第 9 节草图，文字用 `manifest.terms` 覆盖默认标签）：
- **StatusBar**：角色名；每个 resource 一条细墨色进度条（数值 `当前/上限`，取整显示）；`区域·房间`；时辰；货币（`currencyStat` 的名称与数值）
- **ScenePanel**：房间名用标题字体，下方朱砂细线；描述；`出口：` 后是按钮，文字 `北·客栈`（未去过只显示 `北`）；`人物：` NPC 按钮 → `examine`；`物品：` 地上物品按钮 → `take`
- **MessageLog**：按 style 着色（system 淡墨、important/error 朱砂、say 墨色加粗），新行 300ms 淡入，自动滚到底
- **TabBar**：`场景 / 人物 / 行囊`（M1 只这三个；M2 起再加）
- **CharacterPanel**：属性列表（非 hidden）、装备槽与 `卸下` 按钮
- **InventoryPanel**：物品列表，按条件显示 `装备` / `使用` / `丢弃` / `查看`
- **SystemMenu**：`导出存档`（下载 `{世界名}-存档{slot}.json`）、`导入存档`（文件选择 → `loadSave`，警告列表展示）、`返回标题`
- 进入游戏时 `applyTheme(manifest.theme)`

- [ ] **Step 1: 写失败测试**
  - `saveStore.test.ts`（`import 'fake-indexeddb/auto'`）：`writeSlot('sample-town', 1, json)` 后 `readSlot` 相同；`listSlots` 长度 3，第 1 位 `status 'ok'`、`playerName` 正确，其余 `empty`；写入 `'乱码'` 后该位 `status 'corrupt'`
  - `slotSelect.test.tsx`：损坏位显示 `存档损坏` 和 `覆盖新开` 按钮，点击后进入新游戏流程（不抛错、不白屏）
  - `gameScreen.test.tsx`：用试炼小镇 bundle + 新存档 + 假 deps 渲染 → 标题显示 `广场`；点击 `北` → 标题变为 `客栈`、日志出现 `你来到了客栈。`；点击 `木剑` → 切到 `行囊` 页能看到 `木剑`；点击 `装备` 后 `人物` 页兵器槽显示 `木剑`
  - `GameSession`：用假 `setInterval` 推进 3 次 → `world.tick` 增加 3；`onVisibility(false)` 立即调用一次 `write`；`now` 前进 100000 秒后 `onVisibility(true)` → tick 只增加 43200
- [ ] **Step 2: 运行确认失败**：`pnpm vitest run packages/client-web`
- [ ] **Step 3: 实现**。
- [ ] **Step 4: 运行确认通过**；`pnpm test` 与 `pnpm typecheck` 全绿；`pnpm dev` 人工走一遍：选试炼小镇 → 新开存档 → 走到客栈拿木剑和火折子 → 回广场用火折子 → 进地窖拿钥匙 → 开城门 → 刷新页面后读档仍在城门。
- [ ] **Step 5: 写 `README.md`**：项目简介、`pnpm install` / `pnpm dev` / `pnpm test` / `pnpm validate ../../worlds/<世界>` 用法、目录说明、指向设计文档与本计划。
- [ ] **Step 6: 提交** `git commit -m "feat(web): 游戏界面、时间循环与本地存档"`
