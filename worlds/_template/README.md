# 元MUD 世界观通用规范模板（`worlds/_template`）

本目录是 **元MUD** 官方标准世界包脚手架，已按 [docs/META_MUD_UI_SPEC.md](../../docs/META_MUD_UI_SPEC.md) 预置完整可用的最小闭环结构。

## 使用方法

1. 复制 `worlds/_template` 为新目录，例如 `worlds/my-cyber-world`（注意目录名**不要**以 `_` 开头，否则前端会视其为模板脚手架并隐藏在选区列表中）。
2. 打开 `world.yaml` 修改以下核心项：
   - 顶层 `id` / `name` / `description`
   - `theme.colors`（更换背景、文字、强调色后，UI 的 5 层材质与细滚动条会自动联动）
   - `terms`（重命名“人物 / 气血 / 银两 / 武学 / 行囊”等概念以贴合你的世界观）
   - `stats`（复用 `primary / vital / combat / progression / economy` 五组结构）
3. 在 `maps/core.yaml`、`items/core.yaml`、`npcs/core.yaml`、`skills/core.yaml`、`dialogues/core.yaml`、`quests/core.yaml`、`clues/core.yaml`、`events/core.yaml` 中扩充你的剧情与内容。
4. 在仓库根目录执行校验命令确认零报错：

```powershell
pnpm validate ../../worlds/my-cyber-world
```

5. 启动 `pnpm dev` 后即可在「择界而入」卡片轮播中直接游玩你的世界。
