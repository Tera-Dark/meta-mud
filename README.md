# 元 MUD 引擎（Meta-MUD Engine）

一个将**引擎逻辑**与**世界内容**彻底分离的 TypeScript 文字游戏（MUD）引擎。引擎本身不内置任何世界观概念，所有属性体系、地图房间、NPC、物品、规则条件/效果与界面主题均通过 YAML **世界包**声明，并在浏览器端提供竖屏优先、宣纸墨色风格的游玩界面与本地存档能力。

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

# 打包构建网页客户端
pnpm --filter @mud/client-web build
```

## 目录说明

```text
.
├── packages/
│   ├── engine-core/      # 纯 TS 确定性游戏引擎（零运行时依赖，含状态、指令/事件、规则表达式、视图、宽容读档）
│   ├── content-schema/   # 世界包 YAML 解析、zod 中文校验器、引用与公式交叉检查、CLI 工具
│   └── client-web/       # React 19 + Vite 网页客户端（世界选择、3 槽位 IndexedDB 存档、时间循环与游戏界面）
├── worlds/
│   ├── _template/        # 元MUD 标准世界观规范模板（复制并修改 world.yaml 即可快速搭建新世界）
│   └── sample-town/      # 内置示范世界包「试炼小镇」（广场、客栈、地窖、城门与机关探索流程）
├── docs/
│   └── superpowers/      # 设计文档与阶段实施计划
├── package.json          # 根工作区脚本
├── pnpm-workspace.yaml   # pnpm monorepo 配置
├── tsconfig.base.json    # 共享 TypeScript 严格配置
└── vitest.config.ts      # Vitest 多包测试入口
```

## 相关文档

- UI/UX 与世界包开发规范：[docs/META_MUD_UI_SPEC.md](docs/META_MUD_UI_SPEC.md)
- 设计文档：[docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md](docs/superpowers/specs/2026-12-12-meta-mud-engine-design.md)
- M1 实施计划：[docs/superpowers/plans/2026-12-13-m1-engine-foundation.md](docs/superpowers/plans/2026-12-13-m1-engine-foundation.md)
