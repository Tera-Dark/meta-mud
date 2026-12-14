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

---

## 二、模态弹窗交互栈规范

所有高密度细节与多步互动一律收归居中模态浮层，禁止在文档流内层叠折叠面板：

1. **统一弹窗壳（[ModalSheet.tsx](../packages/client-web/src/components/ModalSheet.tsx)）**
   - 外层 `.modal-overlay` 提供半透明暗角 + 4px 背景模糊（`var(--backdrop)` + `backdrop-filter: blur(4px)`），与底层三段界面拉开清晰 Z 轴层级；
   - 弹窗卡 `.modal-sheet` 顶部带 `3px solid var(--accent)` 印章色顶条与 `180ms` 展开微动效（`modalUnfurl`）；
   - 统一支持 **`Escape` 键关闭**、**点击遮罩外区关闭** 与右上角「关闭」按钮。
2. **实体交互弹窗（[EntityDetailModal.tsx](../packages/client-web/src/components/EntityDetailModal.tsx)）**
   - 分别承担 **人物（NPC）**、**机关/物件（Prop）** 与 **地面物品（Item）** 的完整交互；
   - 弹窗内触发 **「交谈」「买卖交易」「切磋武艺」「出手较量」** 时，先自动关闭实体弹窗，再无缝切入对应的对话/商铺/比斗专题弹窗，**杜绝双层弹窗重叠**；
   - 触发 **「端详」「赠予」「出示」「机关交互」「解谜试答」** 等不切屏操作时，保持在当前弹窗内并在底部 `role="status"` 提示条给出即时反馈，便于连续交互。

---

## 三、视觉层级（L0–L5）与细水墨滚动条标准

定义于 [tokens.css](../packages/client-web/src/theme/tokens.css) 与 [global.css](../packages/client-web/src/theme/global.css)，所有衍生层级均通过 `color-mix()` 由 9 个基础主题令牌自动计算，任何世界观换肤皆可自动保持层次感：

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
- **本地校验与预览**：修改完成后在仓库根目录执行 `pnpm validate ../../worlds/<你的世界文件夹>` 校验通过，启动 `pnpm dev` 即可在「择界而入」选区看到新世界（以 `_` 开头的文件夹如 `_template` 仅作脚手架，不会出现在选区卡片中）。
