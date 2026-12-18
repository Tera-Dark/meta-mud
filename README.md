# 元 MUD 引擎（Meta-MUD Engine）

一个将**确定性引擎逻辑**与**世界观内容**彻底分离的 TypeScript 文字游戏（MUD / 文字江湖）创作与游玩平台。引擎核心不内置任何世界观概念，所有属性公式、地图拓扑、NPC、物品、技能流派、轮回生死规则与视觉主题均通过 YAML 世界包声明，并内置宽屏网页版**「创世工坊（World Studio）」**，支持零配置直观可视化开发、自由多文件 YAML 扩展、浏览器 IndexedDB 即时持久化与一键试玩。

- **在线试玩展示（GitHub Pages）**：https://tera-dark.github.io/meta-mud/
- **源码仓库（GitHub）**：https://github.com/Tera-Dark/meta-mud

## 核心特性

- **双端自适应界面与空间动效**：视口 ≥960px 自动切为电脑横屏三栏指挥台（`WASD`/方向键/`F`/`L`/`M`/`1–6` 快捷键），手机端维持紧致竖屏与底栏切页，顶栏支持一键互切；配备移动方向感入场、罗盘推入与新日志滑入高光，兼容 `prefers-reduced-motion`。
- **三段式水墨宣纸界面 + WebP 实图美术**：顶部紧致状态栏（全局活动横幅 / 动作读条 / 三色资源条 / 挂机与秘境标识），主画面严格分层为「上 · 场景详情卡」「中 · 八方微图锚定区」「下 · 江湖见闻日志」；背景与立绘全面采用 AI 生成柔化宣纸 `.webp` 与男女十档/限定头像（零 SVG 替代），人物、机关与器物详情均由居中模态弹窗承载，并实时回显引擎见闻与屏蔽关键道具误丢/误送。
- **地府轮回诞生、容貌十档与往生虚弱**：开局可自定义世界专属「轮回司 / 创生台」界面，掷骰先天禀赋（支持「撤销重掷」与白话属性说明）、挑选男侠/女侠十档及特殊解锁头像，选择出身与池中单选天赋；实战陨落自动魂归「往生境」，借尸还魂附带 10 分钟虚弱与行为限制（可寻医者诊治驱散）或转世重修。
- **自动轮询交手与蓄力破招战斗**：`StickFighterSvg` 圆体尖肢水墨小人随手持兵器（剑 / 刀 / 棍 / 空手等）展现挥击反馈，开战后自动轮询交手，玩家可抓时机使用绝招/伤药实现蓄力读条、破招打断与打断硬直。
- **境界晋升、行囊容量、独立秘境与挂机锻炼**：支持多阶武道境界突破、行囊分类搜索与软硬容量上限、无每日次数限制的可重置独立秘境副本，以及确定性 `world.tick` 挂机锻炼（含读档离线追赶，单次上限 8 小时）。
- **网页端「创世工坊」与择界优先级**：直接在浏览器创建或复刻世界项目，可视化编辑主题换肤、通用数值公式、2D 拓扑地图、物品/NPC/武学/事件与多文件 YAML / `.ink` 脚本扩展；择界界面优先置顶官方内置示范剧本，自建项目即时 IndexedDB 持久化，支持「一键试玩」与「发布联机」零停机热更新至联机服务端。
- **多人联机、实时 PVP 与 Ink 叙事扩展**：内置基于 Node 原生 `node:sqlite` + `ws` 的权威联机服 `@mud/server`，支持注册登录、云端创角、多人独立秘境实例隔离、同房互动密语、双人实时回合制 PVP 对决与战报回放、世界零停机热重载（在线玩家进度无损迁移），以及免引入引擎运行时依赖的 `.ink` 分支叙事脚本编译。
- **左栏快捷功架与指令手册**：桌面端左栏工具条与手机端悬浮抽屉支持拖拽实时挤位预览、行囊防剧透道具筛选、自定义指令/脚本按钮与内置全量指令参考手册。

## 常用命令

环境要求：Node 24、pnpm 11。在仓库根目录执行：

```powershell
# 安装依赖
pnpm install

# 启动本地网页端开发服务器（Vite）
pnpm dev

# 启动本地多人联机服务端（HTTP + WebSocket，默认端口 3001）
pnpm dev:server

# 运行全仓库 Vitest 测试套件
pnpm test

# 全仓库 TypeScript 类型检查
pnpm typecheck

# 校验指定世界包（注意路径相对于 packages/content-schema）
pnpm validate ../../worlds/sample-town
pnpm validate ../../worlds/_template

# 打包构建网页客户端（输出至 packages/client-web/dist）
pnpm --filter @mud/client-web build
```

## 目录说明

```text
.
├── .github/workflows/    # GitHub Pages 自动构建与发布工作流（deploy-pages.yml）
├── packages/
│   ├── engine-core/      # 纯 TS 确定性游戏引擎（零运行时依赖，状态/指令/规则/轮回/战斗/PVP/CmdSet/宽容读档）
│   ├── content-schema/   # 世界包 YAML & Ink (.ink) 编译器、zod 中文校验器、引用与公式交叉检查、CLI
│   ├── server/           # 基于 node:sqlite + ws 的多人联机权威服务端与零停机热重载发布服务
│   └── client-web/       # React 19 + Vite 网页端（轮回创角、三段游玩界面、联机大厅/PVP、WebP 美术资源、创世工坊 IDE）
├── worlds/
│   ├── _template/        # 元MUD 标准世界观规范模板（复制并修改 world.yaml 即可快速搭建新世界）
│   └── sample-town/      # 内置示范世界包「试炼小镇」（20 场景：12 处主城场景 + 2 座 4 房独立秘境）
├── docs/
│   ├── HANDOFF.md        # 阶段开发进度、质量基线与交接记录
│   ├── META_MUD_UI_SPEC.md  # UI/UX 三段分层、弹窗栈、材质令牌与世界模板规范
│   ├── MULTIPLAYER_SERVER.md # 多人联机服务端 API、WebSocket 协议、环境变量与热重载运维手册
│   └── superpowers/      # 初始架构设计文档与 M1 计划
├── AGENTS.md             # 仓库协作红线、架构边界与深入文档指针表
└── package.json          # 根工作区脚本
```

## 相关文档

- 开发者与 AI 协作规则：[AGENTS.md](AGENTS.md)
- 阶段进度交接单：[docs/HANDOFF.md](docs/HANDOFF.md)
- UI/UX 与世界包开发规范：[docs/META_MUD_UI_SPEC.md](docs/META_MUD_UI_SPEC.md)
- 多人联机服与热重载运维手册：[docs/MULTIPLAYER_SERVER.md](docs/MULTIPLAYER_SERVER.md)
- 新世界脚手架指南：[worlds/_template/README.md](worlds/_template/README.md)
- 核心架构设计文档：[docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md](docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md)
