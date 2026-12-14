# 元MUD（Meta-MUD）阶段进度交接单

> **归档日期**：2026-12-14  
> **当前分支**：`main`（基线提交 `eeb934e` 之上同步本文档与 GitHub Pages 部署配置）

---

## 一、已完成里程碑（M1 – M7）

| 里程碑 | 核心成果 | 关键入口 |
|---|---|---|
| **M1 · 纯引擎内核与世界包校验** | 零运行时依赖确定性 TS 引擎、规则条件/效果表达式、1–3 槽位 IndexedDB 存档及跨版本宽容读档、YAML 校验器 | `packages/engine-core/src/engine/engine.ts`、`packages/content-schema/src/compile.ts` |
| **M2 · 八方连线罗盘、探索闭环与脚本预设** | 3×3 空间连线小地图、房间/全图 BFS 自动寻路、机关解谜、对话树、商铺买卖、好感赠礼、新手引导与脚本预设 | `packages/engine-core/src/systems/pathfinding.ts`、`packages/client-web/src/components/CompassPad.tsx` |
| **M3 · 武学体系与水墨黑色小人回合战斗** | 多兵器模板适配、无限制演练修习、主动绝招冷却/耗资、`StickFighterSvg` 动态招式演绎 | `packages/engine-core/src/systems/combat.ts`、`packages/client-web/src/components/CombatArena.tsx` |
| **M4 · 左栏上覆盖操作台与全面指令手册** | 左侧悬浮/收窄抽屉、高频率按钮精选、自由新增自定义指令按钮、完整可搜索指令参考手册 | `packages/client-web/src/components/LeftOverlayDock.tsx`、`packages/client-web/src/components/CommandDocsModal.tsx` |
| **M5 · 通用数值、默认地名解锁、读条蓄力与 App 挤位** | `mapReveal` 默认 `'all'` 解锁可达场景名、分层数值分组与来源拆解、顶部活动状态栏实时读条与可取消、战斗蓄力与破伤打断/硬直、左栏 FLIP 实时挤位拖动 | `packages/engine-core/src/systems/stats.ts`、`packages/client-web/src/game/useActionChannel.ts` |
| **M6 · 三段式清晰分层、实体弹窗与规范模板** | 「上场景详情 → 中八方微图 → 下江湖见闻」三段格局、`ModalSheet` + `EntityDetailModal` 弹窗体系、L0–L5 材质层级、5px 细水墨滚动条、`META_MUD_UI_SPEC.md` 与 `worlds/_template/` | `docs/META_MUD_UI_SPEC.md`、`worlds/_template/` |
| **M7 · 地府轮回诞生/死亡与网页端「创世工坊」** | 确定性先天五维掷骰、出身与天赋叠加、实战陨落进入鬼门关（还魂归世 / 转世重修）、宽屏 IDE 创世工坊（主题/数值/2D拓扑地图/物品/NPC/武学/叙事/多文件 YAML 扩展）、IndexedDB 即时本地持久化与「一键试玩」 | `packages/engine-core/src/systems/lifecycle.ts`、`packages/client-web/src/studio/WorldStudioScreen.tsx` |

---

## 二、当前质量基线（截至 2026-12-14）

- **TypeScript 类型检查**：`pnpm typecheck`（`engine-core` / `content-schema` / `client-web` 全部通过）。
- **单元测试**：`pnpm test` **35 个测试文件全部通过，203 项测试 203/203 通过**。
- **世界包校验**：
  - `pnpm validate ../../worlds/sample-town` 通过（`试炼小镇`：9 个房间，16 件物品）；
  - `pnpm validate ../../worlds/_template` 通过（`规范示范界`：3 个房间，5 件物品）。
- **纯引擎洁癖守卫**：`packages/engine-core/src` 零 `Math.random` / `Date.now` / 定时器 / DOM / 硬编码世界观词汇。
- **本地浏览器实机验收**：在 `http://localhost:5173/` 跑通 M5/M6/M7 全链路（0 控制台报错、0 失败网络请求）。

---

## 三、已知轻量优化项与后续演进方向

### 已知可打磨点（非阻断）
1. **创世工坊顶栏换行排版**：在 1366px 宽度下 `.studio-topbar-right` 折行时，`<label className="btn ... menu-upload-label">`（「导入」按钮）若未单独限制 `width: auto`，折行后会横向拉满。
2. **2D 地图编辑器连续新建顺延坐标**：[studioHelpers.ts](../packages/client-web/src/studio/studioHelpers.ts) 的 `createConnectedRoom` 当前仅按方位偏置 1 格计算 `(x, y)`，若目标方位已有房间（如 `_template` 中心广场东侧已有「静谧秘境」），新建节点会在画布同一网格点重叠，后续可增加空位探测顺延逻辑。

### 后续演进方向
1. 补充全新原创世界观剧本包（如赛博/修仙/古龙悬疑模板）上架 `worlds/` 并通过 `创世工坊` 实操打磨。
2. 探索多人联网后端架构：基于 `@mud/engine-core` 已有纯事件驱动状态机，接入 WebSocket 房间同步与权威服务端校验。
3. 增加创世工坊项目一键打包导出标准 `worlds/<id>/` 多文件 `.zip` 下载能力。
