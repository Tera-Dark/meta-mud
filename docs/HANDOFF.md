# 元MUD（Meta-MUD）阶段进度交接单

> **归档日期**：2026-12-17  
> **当前分支**：`main`（已完成 M1–M15）

---

## 一、已完成里程碑（M1 – M15）

| 里程碑 | 核心成果 | 关键入口 |
|---|---|---|
| **M1 · 纯引擎内核与世界包校验** | 零运行时依赖确定性 TS 引擎、规则条件/效果表达式、1–3 槽位 IndexedDB 存档及跨版本宽容读档、YAML 校验器 | `packages/engine-core/src/engine/engine.ts`、`packages/content-schema/src/compile.ts` |
| **M2 · 八方连线罗盘、探索闭环与脚本预设** | 3×3 空间连线小地图、房间/全图 BFS 自动寻路、机关解谜、对话树、商铺买卖、好感赠礼、新手引导与脚本预设 | `packages/engine-core/src/systems/pathfinding.ts`、`packages/client-web/src/components/CompassPad.tsx` |
| **M3 · 武学体系与水墨黑色小人回合战斗** | 多兵器模板适配、无限制演练修习、主动绝招冷却/耗资、`StickFighterSvg` 动态招式演绎 | `packages/engine-core/src/systems/combat.ts`、`packages/client-web/src/components/CombatArena.tsx` |
| **M4 · 左栏上覆盖操作台与全面指令手册** | 左侧悬浮/收窄抽屉、高频率按钮精选、自由新增自定义指令按钮、完整可搜索指令参考手册 | `packages/client-web/src/components/LeftOverlayDock.tsx`、`packages/client-web/src/components/CommandDocsModal.tsx` |
| **M5 · 通用数值、默认地名解锁、读条蓄力与 App 挤位** | `mapReveal` 默认 `'all'` 解锁可达场景名、分层数值分组与来源拆解、顶部活动状态栏实时读条与可取消、战斗蓄力与破伤打断/硬直、左栏 FLIP 实时挤位拖动 | `packages/engine-core/src/systems/stats.ts`、`packages/client-web/src/game/useActionChannel.ts` |
| **M6 · 三段式清晰分层、实体弹窗与规范模板** | 「上场景详情 → 中八方微图 → 下江湖见闻」三段格局、`ModalSheet` + `EntityDetailModal` 弹窗体系、L0–L5 材质层级、5px 细水墨滚动条、`META_MUD_UI_SPEC.md` 与 `worlds/_template/` | `docs/META_MUD_UI_SPEC.md`、`worlds/_template/` |
| **M7 · 地府轮回诞生/死亡系统与网页端「创世工坊」** | 确定性先天五维掷骰、出身与天赋叠加、实战陨落进入鬼门关（还魂归世 / 转世重修）、宽屏 IDE 创世工坊（主题/数值/2D拓扑地图/物品/NPC/武学/叙事/多文件 YAML 扩展）、IndexedDB 即时本地持久化与「一键试玩」 | `packages/engine-core/src/systems/lifecycle.ts`、`packages/client-web/src/studio/WorldStudioScreen.tsx` |
| **M8 · 全仓审计精修与模块化瘦身** | 路由级 `React.lazy` 懒加载与字体异步拆分（主 CSS 498.54 kB → 70.31 kB、主 JS 865.71 kB → 651.31 kB）、深色主题自适应令牌与战斗火柴人变量化、工坊编译防抖 + `WeakMap` 增量缓存、`ModalSheet` 焦点陷阱/还原、`prefers-reduced-motion`、地图坐标防重叠与导入冲突保护、拆分 `styles/` / `useGameActions` / `compile/`、清理死代码并补齐 CI 质量闸门 | `packages/client-web/src/theme/styles/`、`packages/client-web/src/game/useGameActions.ts`、`packages/content-schema/src/compile/` |
| **M9-A · 电脑/手机双端响应式大屏与单选天赋** | `useViewportMode`（≥960px 自动切横屏大屏 + 顶栏手动切换）、择界横屏书架、存档左右分栏、三栏指挥台（左 `DesktopCommandRail` + 中三段主场景 + 右 1–6 常驻查验区）、`useDesktopHotkeys` 键盘快捷键（`WASD`/方向键/`F`/`L`/`M`/`1–6`，弹窗防穿透）、先天天赋收紧为池中单选（`maxTalents: 1`） | `packages/client-web/src/components/DesktopCommandRail.tsx`、`packages/client-web/src/game/useViewportMode.ts`、`packages/client-web/src/game/useDesktopHotkeys.ts` |
| **M9-B · 全链路空间移动动效与交互微反馈** | 房间移动方向感知滑入、罗盘镜头推入与中心落位脉冲、受阻出口轻震、到达微标（`+ 抵「地名」`）、新增日志滑入高光，并全面兼容 `prefers-reduced-motion` | `packages/client-web/src/game/useRoomTransition.ts`、`packages/client-web/src/theme/styles/motion.css` |
| **M9-C · 00 后新手体验清零与交互大清理** | 修复新手引导离开场景倒退、`鬼门关` 弹窗顶栏与左栏引导胶囊对比度、比武日志滚底/0血条残影/单「收剑离场」与动态资源属性名、全图地窖坐标 `(-1, 1)` 防穿线与「尚未亲临」标识、`QuickBarEditor` 接入 `ModalSheet`（`Escape` 关闭 + 行囊防剧透）、关键道具防误丢/误送、桌面端去重与弹窗实时见闻回显、官方内置剧本置顶排序、先天命格「撤销重掷」与属性白话说明 | `packages/client-web/src/utils/itemTags.ts`、`packages/client-web/test/m9cUxCleanup.test.tsx` |
| **M10 · 武道境界晋升、容貌形象与淡出场景美术** | 5 阶武道境界突破（`progression`）、人物容貌形象与解锁切换（`appearances` / `AppearanceModal`）、宣纸淡出氛围背景（`SceneBackdrop` / `PortraitAvatar`）与任务/世界观纵深扩充 | `packages/engine-core/src/systems/progression.ts`、`packages/client-web/src/components/AppearanceModal.tsx` |
| **M11 · 行囊分类容量、武学阶级与自动战斗升级** | 行囊装备/药物/杂物分类搜索与软硬容量上限（`inventory`）、武学品阶与参研/演练体系（`skillSystem`）、《放置江湖》式开战自动轮询交手 + 绝招/伤药破招打断与圆体尖肢火柴人挥击反馈 | `packages/engine-core/src/systems/inventory.ts`、`packages/engine-core/src/systems/skills.ts`、`packages/client-web/src/components/StickFighterSvg.tsx` |
| **M12 · 高频快捷栏直出、战败虚弱惩罚与完整新手教学** | 高频功能置顶与行囊快捷栏配置、实战身陨复活后 10 分钟（600 tick）虚弱状态（全属性 -20%、行为受限 `blockedActions`、郎中诊治驱散）、8 步新手教学与早期晋升指引（试炼小镇主城扩至 12 场景） | `packages/engine-core/src/systems/status.ts`、`packages/client-web/src/components/StatusBar.tsx` |
| **M13 · AI 实图美术替换、十档男女容貌、独立秘境与挂机锻炼** | 移除全部 SVG 背景与头像并实装 41 张优化 WebP 资产（15 张虚化宣纸背景 + 男女各十档共 20 张立绘 + 6 张特殊/活动预留立绘）、可重置无每日上限独立秘境副本（荒村古刹秘境 / 断剑古冢秘境 + 星辰阁预留）与确定性 tick 挂机锻炼（含读档离线追赶，上限 8 小时 / 28,800 tick） | `packages/engine-core/src/systems/dungeon.ts`、`packages/engine-core/src/systems/idle.ts`、`packages/client-web/src/components/DungeonModal.tsx`、`packages/client-web/src/components/IdleModal.tsx` |
| **M14 · 多人联机权威底座** | 基于 Node 原生 `node:sqlite` + `ws` 建成 `@mud/server`（注册登录、云端创角、多人同房侠客卡片/私聊/世界聊天、权威世界状态落库、离线挂机结算与顶号处理），前端通过 `GameSessionLike` / `RemoteGameSession` 无缝兼容单机与联机双模式 | `packages/server/src/createServer.ts`、`packages/server/src/world/WorldRuntime.ts`、`packages/client-web/src/game/RemoteGameSession.ts` |
| **M15-A · 底层框架升级（Tier 1）** | 多人独立副本实例隔离（`instanceId` + 实例级 `roomItems`/`propStates`）、公共主城地上物品周期重生（`systems/respawn.ts`）、`EngineHooks` 管道（`beforeCommand`/`afterEvents`/`onTick`/`modifyDamage`）、状态效果周期 tick/伤害乘区/反震（`systems/status.ts`）、房间行为标签（`safe_zone`/`rest_regen`）与服务端 11 域增量 `statePatch` 同步 | `packages/engine-core/src/engine/plugin.ts`、`packages/engine-core/src/systems/respawn.ts`、`packages/engine-core/src/systems/status.ts`、`packages/server/src/world/WorldRuntime.ts` |
| **M15-B · 底层框架升级（Tier 2）** | `CmdSet` 统一状态指令守卫与声明式 `evaluateAccessLock`（`engine/cmdGuard.ts`）、双人实时回合制 PVP 对决状态机与确定性 `replay` 战报回放（`systems/pvp.ts` / `view/pvpView.ts` / `CombatArena.tsx`）、弹窗编排抽离 `GameModals.tsx`、修复 960–1179px 窄桌面三栏自适应及 Vite 8 分包优化（主入口降至 456.37 kB） | `packages/engine-core/src/engine/cmdGuard.ts`、`packages/engine-core/src/systems/pvp.ts`、`packages/client-web/src/components/GameModals.tsx`、`packages/client-web/vite.config.ts` |
| **M15-C · 底层框架升级（Tier 3）** | Ink 风格 `.ink` 分支叙事编译器（支持 Knot、`*`/`+` 选项、`{条件 \| 提示}`、`~` 效果、`-> target`/`-> END` 与交叉引用检查）、服务端零停机热重载 `reloadBundle`（无损迁移世界与在线侠客进度并推送 `worldReloaded`）、`POST /api/worlds/publish` & `/reload` 接口及创世工坊一键「发布联机」/「+ .ink 剧情脚本」 | `packages/content-schema/src/compile/compileInkDialogue.ts`、`packages/server/src/createServer.ts`、`packages/client-web/src/studio/RawYamlEditor.tsx`、`packages/client-web/src/studio/WorldStudioScreen.tsx` |

---

## 二、当前质量基线（截至 2026-12-17）

- **TypeScript 类型检查**：`pnpm typecheck`（`engine-core` / `content-schema` / `server` / `client-web` 4 个包全部通过）。
- **单元测试**：`pnpm test` **55 个测试文件全部通过，259 项测试 259/259 通过**（覆盖 M1–M15 全系列引擎、Schema、联机服务端与前端 UI 用例，含 `m15FrameworkCore`、`m15PvpCmdGuard`、`m15PvpUi`、`m15InkNarrative`、`m15StudioPublishUi`、`multiplayerServer`）。
- **世界包校验**：
  - `pnpm validate ../../worlds/sample-town` 通过（`试炼小镇`：20 个房间，22 件物品）；
  - `pnpm validate ../../worlds/_template` 通过（`规范示范界`：3 个房间，5 件物品）。
- **生产构建与分包**：`pnpm --filter @mud/client-web build` 595ms 通过，`dist/assets/index-BWaMC8mZ.js` 为 `456.37 kB`（< 500 kB，零告警；另独立拆分 `vendor-react`、`vendor-schema`、`GameScreen`、`WorldStudioScreen` 及 `dist/assets/backdrops`、`dist/assets/portraits` 41 张 WebP）。
- **纯引擎洁癖守卫**：`packages/engine-core/src` 零第三方运行时依赖，零 `Math.random` / `Date.now` / 定时器 / DOM / 硬编码世界观词汇。
- **CI 自动化闸门**：[deploy-pages.yml](../.github/workflows/deploy-pages.yml) 已覆盖 `typecheck`、纯引擎红线扫描、`pnpm test`、`pnpm validate` 与生产构建。

---

## 三、后续演进方向

1. 实装星辰阁活动副本（`dungeon.star_pavilion`）与更多门派剧情纵深（可用 `.ink` 剧情脚本与 YAML 组合创作）。
2. 补充全新原创世界观剧本包（如赛博/修仙/古龙悬疑模板）上架 `worlds/` 并通过 `创世工坊` 一键发布至联机服。
3. 增加创世工坊项目一键打包导出标准 `worlds/<id>/` 多文件 `.zip` 下载能力。
