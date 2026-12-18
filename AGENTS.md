# 元MUD（Meta-MUD）仓库协作指南

## 项目定位

将**纯 TS 确定性引擎**与**声明式 YAML 世界观**完全分离的元文字游戏引擎 + 浏览器端「创世工坊」可视化开发平台（Node 24 + pnpm 11 + TypeScript 严格模式 + React 19 + Vite 8 + Vitest 5）。

---

## 硬边界与红线

1. **纯引擎隔离与去世界观化红线**：
   - `packages/engine-core/src/` **零第三方运行时依赖**，禁止引入浏览器、Node 或时钟/随机 API。
   - **严禁**在 `packages/engine-core/src`（**包括注释**）出现以下模式：`Math.random`、`Date.now`、`setTimeout`、`setInterval`、`eval(`、`new Function`、`document.`、`window.`、以及具体世界观硬编码词汇（`内力`、`气血`、`门派`、`武学`、`银两`）。随机性只允许使用 `nextRandom(ctx.rng)`，时间/生物钟仅通过 `tick` 推进。
   - 发布前务必运行扫描守卫：
     ```powershell
     Get-ChildItem -Recurse -Include *.ts packages/engine-core/src | Select-String -Pattern 'Math\.random|Date\.now|setTimeout|setInterval|eval\(|new Function|document\.|window\.|内力|气血|门派|武学|银两'
     ```
2. **主场景三段式与交互栈铁律**：
   - 主场景严格维持「上：场景详情卡 `.scene-tier-detail` → 中：八方微图 `.scene-tier-map` → 下：江湖见闻 `.scene-tier-log`」三段结构。**禁止**在场景卡片内部嵌套展开长卡片；人物/机关/物品详细交互必须走 `ModalSheet` / `EntityDetailModal` 弹窗。
   - 从实体弹窗跳转「交谈 / 商铺 / 比斗」时须先关闭当前实体弹窗再开启目标弹窗，禁止双层 dialog 叠加；独立配置弹窗（含 `QuickBarEditor`）统一使用 `ModalSheet`（自动焦点陷阱与 `Escape` 关闭）。
   - 电脑宽屏（≥960px）采用三栏指挥台（`DesktopCommandRail` + 三段场景 + 右栏查验区），桌面端主场景禁止重复渲染 `OnboardingBanner`，左栏快捷网格禁止重复放入顶排工具（`map`/`scripts`/`docs`）。
3. **模板目录与世界包约定**：
   - `worlds/` 下以 `_` 开头的文件夹（如 `worlds/_template`）视作脚手架模板，[builtinWorlds.ts](packages/client-web/src/worlds/builtinWorlds.ts) 会自动过滤不在玩家「择界而入」轮播中展示；真实可游玩世界目录名不要以 `_` 开头。
   - `worlds/sample-town/world.yaml` 与 `worlds/_template/world.yaml` 使用**顶层字段**（`id` / `name` / `version` 等），不要外包一层 `world:` 键；`onboarding` 中条件需使用已注册条件类型（如 `flag`、`hasItem`、`hasClue`、`questStatus`、`inRoom`、`dungeonCleared`）；剧情/解谜关键道具须在 `tags` 标注 `关键道具`（[itemTags.ts](packages/client-web/src/utils/itemTags.ts) 自动防误丢/误送），`lifecycle.birth.maxTalents` 默认收紧为 `1`。

---

## 常用命令速查

| 用途 | 命令（仓库根目录） |
|---|---|
| 类型检查 | `pnpm typecheck` |
| 全量单测 | `pnpm test` |
| 构建前端 | `pnpm --filter @mud/client-web build` |
| 校验世界包 | `pnpm validate ../../worlds/sample-town` / `pnpm validate ../../worlds/_template` |
| 本地开发 | `pnpm dev` |
| 启动联机服 | `pnpm dev:server`（端口 `3001`） |

---

## 踩坑警示（Windows & 构建环境）

- **PowerShell 5.1 语法**：本地默认 Windows PowerShell 5.1，链式执行请用 `; if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; ...`，不要使用 `&&` 或 `||`。
- **Vite 相对路径**：[vite.config.ts](packages/client-web/vite.config.ts) 已配置 `base: './'`，用于兼容 GitHub Pages 子路径 `/meta-mud/` 与本地预览，切勿改回根绝对路径 `/` 导致 Pages 资源 404。
- **测试环境与动作读条**：`GameScreen` 在 `jsdom` 下默认跳过真实计时读条以防旧测试超时；若要在单测中验证真实读条进度条，请显式传入 `enableActionChannel={true}`。涉及 `SlotSelect` 或 `worldProjectStore` 的单测文件顶部须导入 `import 'fake-indexeddb/auto';` 并在 `beforeEach` 调用 `clear()`。
- **美术资产与相对路径**：场景背景与角色立绘严禁回退为手写 `<svg>`；`packages/client-web/public/assets/` 下所有 `.webp` 资源须统一经 [assetUrl.ts](packages/client-web/src/utils/assetUrl.ts)（基于 `import.meta.env.BASE_URL`）引用。
- **Schema 依赖与单测/语义隔离**：`backdropKindSchema`/`backdropSchema` 须留在 `packages/content-schema/src/schema/manifest.ts` 防止与 `map.ts` 产生 ESM 循环依赖；调用 `debug.*` 指令的单测须传 `new Engine(world, { debug: true })`；`StatusBar.tsx` 中 `aria-label="秘境标识"`、`aria-label="异常与增益状态"` 与 `aria-label="切磋邀战通知"` 须保持独立容器；主界面弹窗统一挂载于 [GameModals.tsx](packages/client-web/src/components/GameModals.tsx) 且严禁双层叠窗；`packages/server/data/` 下 SQLite 运行数据禁止提交入库。

---

## 深入文档指针表

| 关注主题 | 目标文档 |
|---|---|
| UI 三段式布局、弹窗栈、L0–L5 令牌、轮回规范与创世工坊架构 | [docs/META_MUD_UI_SPEC.md](docs/META_MUD_UI_SPEC.md) |
| 多人联机服 API、环境变量与零停机热重载运维 | [docs/MULTIPLAYER_SERVER.md](docs/MULTIPLAYER_SERVER.md) |
| M1–M15 完成清单、测试基线与演进方向 | [docs/HANDOFF.md](docs/HANDOFF.md) |
| 新建世界观包目录复制与校验步骤 | [worlds/_template/README.md](worlds/_template/README.md) |
| 初始引擎核心设计规范 | [docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md](docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md) |
