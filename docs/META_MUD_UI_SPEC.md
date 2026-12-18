# 元MUD UI/UX 与世界包开发规范

> 本文档固化为 **元MUD（Meta-MUD）** 引擎前端界面与世界创作的正式架构标准。所有新增前端功能与新建世界观模组均应遵循以下结构、材质层级、交互模态与数据契约，彻底避免内容内嵌挤压、视觉平淡及风格割裂。

---

## 一、主场景三段式架构铁律

主游玩视图（[ScenePage.tsx](../packages/client-web/src/pages/ScenePage.tsx)）严格采用 **上 / 中 / 下** 垂直三段分区，三段各司其职、互不抢占：

| 分区 | 类名 / 组件 | 职责定位 | 布局与约束铁律 |
|---|---|---|---|
| **上段 · 场景详情卡** | `.scene-tier-detail`<br>[ScenePanel.tsx](../packages/client-web/src/components/ScenePanel.tsx) | 当前房间标题、所属区域印章、简洁环境叙述，以及**人物 / 机关 / 地面物品**入口芯片 | 固定在顶部（`flex-shrink: 0; max-height: 36%`）。**严禁**在场景详情区内部展开人物/道具/机关的详情大卡片，点击芯片只弹出独立模态弹窗；地面物品保留快捷「拾取」胶囊按钮。 |
| **中段 · 小地图缩影区** | `.scene-tier-map`<br>[CompassPad.tsx](../packages/client-web/src/components/CompassPad.tsx) | 空间坐标锚点与快速移动入口 | **永久锚定在中部**（`flex-shrink: 0`），自带微网格制图底纹与「八方微图 / 全图 ↗」顶栏。默认解锁全部可达地名（未踏足房间以柔和淡墨区分），点击即行；底部附加暗道/特殊出入口。 |
| **下段 · 江湖见闻日志** | `.scene-tier-log`<br>[MessageLog.tsx](../packages/client-web/src/components/MessageLog.tsx) | 叙事文本流、系统提示、战斗/探索反馈 | 占据剩余全部高度（`flex: 1; min-height: 120px`）并内部独立滚动。带有顶部标题栏与总条数统计；`important` / `system` / `error` 日志以左侧色条与字重清晰区分。 |

### 顶部全局状态栏（[StatusBar.tsx](../packages/client-web/src/components/StatusBar.tsx)）
- **第一行（活动状态横幅）**：闲置时显示 `闲庭信步 · 区域·场景` 及右对齐时辰与货币；动作读条时自动变为实时进度条 + 剩余秒数 + `取消` 按钮；切磋/对话/蓄力期同步展示蓄力名称与抗打断阈值。
- **第二行（身份与位置）**：侠客名 + 可点击打开区域全图的位置胶囊按钮。
- **第三行（分色三列资源条）**：按序对应血/生命（朱砂 `--status-crimson`）、内力/法力/能量（松烟翠 `--status-jade`）、精力/耐力（古铜金 `--status-ochre`），单行紧凑对齐。
- **并行状态扩展区**：状态栏支持并存四个独立语义区域——异常/增益状态胶囊（`aria-label="异常与增益状态"`，如复活虚弱倒计时）、挂机进度条（含一键收功）、独立秘境标识条（`aria-label="秘境标识"`，含一键撤离与重置）以及联机切磋邀战通知栏（`aria-label="切磋邀战通知"`，支持一键「应战」/「婉拒」）。

### 双端响应式布局与空间动效标准
- **双端布局（[useViewportMode.ts](../packages/client-web/src/game/useViewportMode.ts)）**：视口 `>= 960px` 自动切换为电脑横屏三栏指挥台（左 [DesktopCommandRail.tsx](../packages/client-web/src/components/DesktopCommandRail.tsx) + 中三段主场景 + 右 `1–6` 常驻系统查验区），并在 `960–1179px` 窄桌面与 `>= 1180px` 宽屏区间采用自适应网格列宽防止右栏裁切；顶栏保留一键互切按钮；支持 `WASD` / 方向键走图、`F` 搜寻、`L` 环顾、`M` 全图、`1–6` 切页（[useDesktopHotkeys.ts](../packages/client-web/src/game/useDesktopHotkeys.ts)，打开模态弹窗时自动屏蔽不穿透）。
- **桌面端去重**：桌面端左栏已常驻「江湖追踪」引导卡（附「跳过引导」），主场景中隐藏内联 `OnboardingBanner`；左栏顶排工具条（全图/脚本/手册）与下方快捷网格互不重复。
- **空间移动与交互动效（[motion.css](../packages/client-web/src/theme/styles/motion.css) + [useRoomTransition.ts](../packages/client-web/src/game/useRoomTransition.ts)）**：移动切换房间触发方向感知入场、罗盘镜头推入与中心落位脉冲、受阻出口轻震、到达微标（`+ 抵「地名」`）及新日志滑入高光，并全面兼容 `prefers-reduced-motion`。

---

## 二、模态弹窗交互栈规范

所有高密度细节与多步互动一律收归居中模态浮层，禁止在文档流内层叠折叠面板：

1. **统一弹窗壳（[ModalSheet.tsx](../packages/client-web/src/components/ModalSheet.tsx)）**
   - 外层 `.modal-overlay` 提供半透明暗角 + 4px 背景模糊（`var(--backdrop)` + `backdrop-filter: blur(4px)`），与底层三段界面拉开清晰 Z 轴层级；
   - 弹窗卡 `.modal-sheet` 顶部带 `3px solid var(--accent)` 印章色顶条与 `180ms` 展开微动效（`modalUnfurl`），自带打开自动聚焦、Tab 焦点循环陷阱与关闭还原触发焦点；
   - 统一支持 **`Escape` 键关闭**、**点击遮罩外区关闭** 与右上角「关闭」按钮；[QuickBarEditor.tsx](../packages/client-web/src/components/QuickBarEditor.tsx) 同样通过 `ModalSheet` 渲染并按玩家当前行囊过滤可用道具防剧透。
2. **实体交互弹窗（[EntityDetailModal.tsx](../packages/client-web/src/components/EntityDetailModal.tsx)）**
   - 分别承担 **人物（NPC）**、**机关/物件（Prop）**、**地面物品（Item）** 与 **同房在线侠客（Player）** 的完整交互；
   - 弹窗内触发 **「交谈」「买卖交易」「切磋武艺」「出手较量」「邀请切磋」** 时，先自动关闭实体弹窗，再无缝切入对应的对话/商铺/比斗专题弹窗，**杜绝双层弹窗重叠**；
   - 触发 **「端详」「赠予」「出示」「机关交互」「解谜试答」「端详仪容与装束」「密语传音」** 等不切屏操作时，在当前弹窗底部 `role="status"` 区域实时回显最新引擎见闻日志便于连续交互，并在赠送列表自动屏蔽关键道具。
3. **专题功能弹窗（[GameModals.tsx](../packages/client-web/src/components/GameModals.tsx) 统一挂载单层 `ModalSheet`）**
   - 统一收口全图、脚本抽屉、指令手册、快捷功架编排、商铺、[AppearanceModal.tsx](../packages/client-web/src/components/AppearanceModal.tsx)（全部 / 男侠十档 / 女侠十档 / 特殊限定四类页签，与创角页 [OriginCreationForm.tsx](../packages/client-web/src/components/OriginCreationForm.tsx) 性别联动）、[DungeonModal.tsx](../packages/client-web/src/components/DungeonModal.tsx)（独立副本进入 / 重置 / 首通奖励预览）、[IdleModal.tsx](../packages/client-web/src/components/IdleModal.tsx)（挂机锻炼选择与周期收益预览）、[CombatArena.tsx](../packages/client-web/src/components/CombatArena.tsx)（PvE 自动交手与联机双人实时 PVP 回合等待/战报回放）、[AfterlifeModal.tsx](../packages/client-web/src/components/AfterlifeModal.tsx) 以及联机大厅 [OnlineConnectModal.tsx](../packages/client-web/src/components/OnlineConnectModal.tsx)。

---

## 三、视觉层级（L0–L5）与细水墨滚动条标准

定义于 [tokens.css](../packages/client-web/src/theme/tokens.css)、[global.css](../packages/client-web/src/theme/global.css) 及分模块样式目录 [styles/](../packages/client-web/src/theme/styles/)（`base.css`、`menus.css`、`game.css`、`combat.css`、`studio.css`、`motion.css`），所有衍生层级（含 `[data-theme-mode="dark"]` 深色模式语义变量）均通过 `color-mix()` 由基础主题令牌自动计算，任何世界观换肤皆可自动保持层次感：

| 层级 | CSS 令牌 | 视觉定位 | 典型载体 |
|---|---|---|---|
| **L0 凹陷底托** | `--surface-recessed` | 沉底卷轴背景，衬托前景卡片 | `.scene-view`、`.scene-tier-map`（配合 `--shadow-inset`） |
| **L1 基础画布** | `--surface-base` (`--paper`) | 主纸面基色 | `.paper-shell` |
| **L2 抬起卡片** | `--surface-card` + `--shadow-card` | 清晰边框与微提亮内高光 | 上段场景卡、下段见闻日志卡、人物/行囊/武学卡片 |
| **L3 悬浮抽屉** | `--surface-overlay` + `--shadow-overlay` | 覆盖于主内容之上的操作台 | 左侧上覆盖快捷功能台 |
| **L4 模态弹窗** | `--backdrop` + `--surface-modal` + `--shadow-modal` | 模糊遮罩 + 强投影焦点弹窗 | 实体详情弹窗、全图、商铺、对话、比斗舞台、指令手册 |

**滚动条铁律**：全局强制 5px 细圆角水墨拇指（`scrollbar-width: thin`，`*::-webkit-scrollbar` 隐藏上下原生箭头按钮），禁止出现系统默认粗灰滚动条。

---

## 四、世界观换肤、数值模板与新世界接入规范

创作者只需复制 [worlds/_template/](../worlds/_template/) 并修改 `world.yaml` 即可构建全新世界观，前端无需改写一行代码：

### 1. 世界观主题换肤示例（`world.yaml -> theme`）

```yaml
# 示例 A：武侠宣纸（默认，可省略）
theme:
  colors:
    paper: "#f3ecdc"
    paperDeep: "#e6d9bc"
    ink: "#2b2622"
    inkLight: "#6b6157"
    accent: "#a8322d"
    gold: "#9c7a3c"
    line: "rgba(43,38,34,.22)"

# 示例 B：赛博霓虹
theme:
  colors:
    paper: "#12161f"
    paperDeep: "#0b0e14"
    ink: "#e6edf7"
    inkLight: "#8a99b2"
    accent: "#00d4ff"
    gold: "#f5b841"
    line: "rgba(230,237,247,.18)"

# 示例 C：奇幻羊皮纸
theme:
  colors:
    paper: "#f1e8d6"
    paperDeep: "#dfd0b4"
    ink: "#2f2419"
    inkLight: "#6f5d4a"
    accent: "#7a2e2e"
    gold: "#b8860b"
    line: "rgba(47,36,25,.24)"
```

### 2. 世界通用规则约定
- **地图揭秘**：`mapReveal: all`（默认解锁所有可达场景地名与未阻塞寻路）；需要硬核探索迷雾时可设为 `mapReveal: fog`。
- **通用数值分层**：`stats[]` 使用 `group`（`primary` / `vital` / `combat` / `progression` / `economy`）、`description`、`format`（`int` / `decimal` / `percent`）与 `order`，人物页自动按组折叠展示并生成来源拆解卡。
- **动作读条**：在消耗品或秘籍上配置 `castMs`（单位毫秒，例如 `850`），触发时顶部活动栏自动执行可取消实时读条。
- **战斗蓄力破招**：在招式上配置 `chargeTurns`（蓄力回合）与 `interruptThreshold`（累计承伤打断阈值），配合 `anim: charge` 自动联动比斗舞台与顶部状态栏。
- **关键道具防误操作**：`item.tags` 包含 `关键道具`、`信物`、`quest` 或 `key` 时，[itemTags.ts](../packages/client-web/src/utils/itemTags.ts) 会自动在行囊隐藏「丢弃」并在 NPC 赠礼中屏蔽，防止任务/解谜卡关。
- **静态 WebP 美术资产规范（禁止 SVG 替代）**：场景背景存放在 `packages/client-web/public/assets/backdrops/*.webp`（建议 `960×480` 柔化宣纸底图，由 [SceneBackdrop.tsx](../packages/client-web/src/components/SceneBackdrop.tsx) 淡出渲染），角色立绘存放在 `packages/client-web/public/assets/portraits/*.webp`（建议 `320×320`，由 [PortraitAvatar.tsx](../packages/client-web/src/components/PortraitAvatar.tsx) 渲染，支持男女各十档 `male_01..10` / `female_01..10` 与 `special_*` 限定头像）；前端统一通过 [assetUrl.ts](../packages/client-web/src/utils/assetUrl.ts)（基于 `import.meta.env.BASE_URL`）解析路径，确保 GitHub Pages 子路径兼容。
- **成长、容貌、状态、副本与挂机顶层配置**：`world.yaml` 支持声明 `progression`（境界突破）、`appearances`（容貌与特殊头像，可用 `idRenames` 映射旧版 ID）、`inventory`（行囊分类搜索与软硬容量上限）、`skillSystem`（武学品阶）、`statusEffects`（如身陨复活虚弱与 `blockedActions` 行为限制）、`dungeons`（独立副本，关联 `isDungeon: true` 地图区域并在 [mapView.ts](../packages/engine-core/src/view/mapView.ts) 中与主世界拓扑隔离，无每日硬限）以及 `idleActivities`（确定性 `world.tick` 挂机结算与读档离线追赶，单次追赶上限 8 小时 / 28,800 tick）。
- **本地校验与预览**：修改完成后在仓库根目录执行 `pnpm validate ../../worlds/<你的世界文件夹>` 校验通过，启动 `pnpm dev` 即可在「择界而入」选区看到新世界（以 `_` 开头的文件夹如 `_template` 仅作脚手架，不会出现在选区卡片中）。

---

## 五、轮回诞生与地府往生规范

世界创作者可通过 `world.yaml -> lifecycle` 为任意世界观启用诞生掷骰与死亡往生闭环（[lifecycle.ts](../packages/engine-core/src/systems/lifecycle.ts)）：

- **`lifecycle.birth`（开局 / 转世创角界面）**：
  - 支持自定义界域名称（如 `幽冥地府 · 轮回司` / `基因克隆舱` / `星界降生坛`）、引渡使者台词、身份称谓、`rollStats` 单项区间与 `rollPool` 总池范围（采用引擎确定性随机数 `rollBirthStats`，支持前端一键重掷）；
  - 支持确定性先天五维掷骰（前端支持「撤销重掷」及悬停/点击实时白话属性说明）；
  - 支持多出身（`origins`：叠加属性、携带开局物品/标记、指定初始房间）与先天天赋池（默认收紧为单选 `maxTalents: 1`，可按世界配置调整）；
  - 创角结果存入 `player.profile`，在「人物」页顶部展示 `第 N 世`、身份、出身与先天命格。
- **`lifecycle.afterlife`（战败死亡往生抉择）**：
  - 实战（`mode: real`）战败后，自动进入往生境并在关闭战报后弹出 [AfterlifeModal.tsx](../packages/client-web/src/components/AfterlifeModal.tsx)；
  - 支持 `mode: 'revive'`（还魂回归指定房间、按比例恢复、可选扣除属性惩罚）与 `mode: 'reincarnate'`（重登轮回界面再掷先天命格、`reincarnationCount + 1` 开启新一世）。

---

## 六、网页端「创世工坊（World Studio）」与即时本地持久化

为让零代码创作者与高级开发者都能直观创造新世界，前端内置宽屏可视化 IDE（[WorldStudioScreen.tsx](../packages/client-web/src/studio/WorldStudioScreen.tsx)）：

1. **即时本地持久化**：所有编辑自动经 280ms 防抖或「立即保存」写入浏览器 `IndexedDB`（[worldProjectStore.ts](../packages/client-web/src/persistence/worldProjectStore.ts)），刷新页面不丢失，并在「择界而入」自动以「本地自建」卡片挂载、支持随时回归继续编辑或导出 `.mudproj.json`。
2. **八大可视化模块 + 自由源码扩展**：
   - `基础与主题`：世界元数据、主题一键换肤、术语替换、时间系统；
   - `数值与地府`：通用属性公式、轮回司诞生与往生配置；
   - `地图拓扑`：2D 拓扑节点画布 + 八方向/上下一键新建双向相连房间 + 人物/物品挂载；
   - `物品装备` / `人物NPC` / `武学流派` / `剧情事件`：全量可视化编辑与蓄力/读条配置；
   - `YAML / Ink 扩展`：通过 [RawYamlEditor.tsx](../packages/client-web/src/studio/RawYamlEditor.tsx) 任意新建多文件 `.yaml`（如 `maps/dlc.yaml`、`items/legendary.yaml`）或 Ink 风格分支叙事脚本 `dialogues/*.ink`（一键「+ .ink 剧情脚本」），并实时接入 `compileWorld` 逐项中文校验；校验通过后可点击「一键试玩 ▶」单机入界，或点击「发布联机」将当前项目零停机发布/热更新至 `@mud/server`。

