# 元 MUD 引擎（Meta-MUD Engine）

一个将**确定性引擎逻辑**与**世界观内容**彻底分离的 TypeScript 文字游戏（MUD / 文字江湖）创作与游玩平台。引擎核心不内置任何世界观概念，所有属性公式、地图拓扑、NPC、物品、技能流派、轮回生死规则与视觉主题均通过 YAML 世界包声明，并内置宽屏网页版**「创世工坊（World Studio）」**，支持零配置直观可视化开发、自由多文件 YAML 扩展、浏览器 IndexedDB 即时持久化与一键试玩。

- **在线试玩展示（GitHub Pages）**：https://tera-dark.github.io/meta-mud/
- **源码仓库（GitHub）**：https://github.com/Tera-Dark/meta-mud

## 核心特性

- **三段式水墨宣纸界面 + 独立弹窗交互**：顶部紧致状态栏（全局活动横幅 / 动作读条 / 三色资源条），主画面严格分层为「上 · 场景详情卡」「中 · 八方微图锚定区」「下 · 江湖见闻日志」；人物、机关与器物详情均由居中模态弹窗承载，配合 5px 细水墨滚动条与 L0–L5 材质层级。
- **地府轮回诞生与往生系统**：开局可自定义世界专属「轮回司 / 创生台」界面，掷骰先天禀赋并选择出身与先天天赋；实战陨落自动魂归「往生境」，自由选择借尸还魂（带艺重返）或转世重修（开启全新一世）。
- **回合制武器适配战斗与蓄力破招**：`StickFighterSvg` 水墨小人随手持兵器（剑 / 刀 / 棍 / 空手等）切换招式动作，支持蓄力大招读条、累计破招打断与打断硬直。
- **网页端「创世工坊」全能可视化编辑器**：直接在浏览器创建或复刻世界项目，可视化编辑基础设定与一键换肤（武侠宣纸 / 赛博霓虹 / 奇幻羊皮 / 幽冥青墨）、通用数值公式与地府规则、2D 拓扑画布一键连房、物品/NPC/武学/叙事事件，并支持多文件 YAML 源码自由扩展与实时校验，修改即时持久化在浏览器本地。
- **左栏 App 式快捷台与指令手册**：左侧上覆盖快捷台支持拖拽实时挤位预览、自定义指令/脚本按钮与内置全量指令参考手册。

## 常用命令

环境要求：Node 24、pnpm 11。在仓库根目录执行：

```powershell
# 安装依赖
pnpm install

# 启动本地网页端开发服务器（Vite）
pnpm dev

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
│   ├── engine-core/      # 纯 TS 确定性游戏引擎（零运行时依赖，状态/指令/规则/轮回/战斗/宽容读档）
│   ├── content-schema/   # 世界包 YAML 解析/序列化、zod 中文校验器、引用与公式交叉检查、CLI
│   └── client-web/       # React 19 + Vite 网页端（轮回创角、三段游玩界面、左侧快捷台、创世工坊 IDE）
├── worlds/
│   ├── _template/        # 元MUD 标准世界观规范模板（复制并修改 world.yaml 即可快速搭建新世界）
│   └── sample-town/      # 内置示范世界包「试炼小镇」（9 场景完整探索、解谜与武学切磋流程）
├── docs/
│   ├── HANDOFF.md        # 阶段开发进度、质量基线与交接记录
│   ├── META_MUD_UI_SPEC.md  # UI/UX 三段分层、弹窗栈、材质令牌与世界模板规范
│   └── superpowers/      # 初始架构设计文档与 M1 计划
├── AGENTS.md             # 仓库协作红线、架构边界与深入文档指针表
└── package.json          # 根工作区脚本
```

## 相关文档

- 开发者与 AI 协作规则：[AGENTS.md](AGENTS.md)
- 阶段进度交接单：[docs/HANDOFF.md](docs/HANDOFF.md)
- UI/UX 与世界包开发规范：[docs/META_MUD_UI_SPEC.md](docs/META_MUD_UI_SPEC.md)
- 新世界脚手架指南：[worlds/_template/README.md](worlds/_template/README.md)
- 核心架构设计文档：[docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md](docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md)
