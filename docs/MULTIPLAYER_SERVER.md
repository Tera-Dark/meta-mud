# 元MUD 多人联机服务端（`@mud/server`）开发与运维手册

> 适用范围：`packages/server/`（Node 24 原生 `node:sqlite` + `ws`）与前端 `RemoteGameSession` 联机接入、实时 PVP、世界热重载。

---

## 一、架构定位

- **同构权威引擎**：每个挂载的世界由一个 `WorldRuntime` 托管单一 `Engine` 实例，复用 `@mud/engine-core` 的确定性状态机与事件总线，服务端统一推进世界 `tick`、校验指令（防客户端伪造 `playerId` / `tick` / `debug.*`）并落库 SQLite。
- **增量同步模型**：常规指令触发 11 域增量 `statePatch` 推送（[WorldRuntime.ts](../packages/server/src/world/WorldRuntime.ts)）；仅断线重连、新入界或世界热重载时发送全量 `welcome` / `stateSync`。
- **单机/联机双模式透明**：前端通过 `GameSessionLike` 统一抽象本地 `GameSession` 与远端 `RemoteGameSession`（[RemoteGameSession.ts](../packages/client-web/src/game/RemoteGameSession.ts)），同一套三段式 UI 与弹窗无需分叉逻辑。

---

## 二、本地启动与构建

```powershell
# 1. 启动本地联机服务端（默认端口 3001，自动加载 worlds/ 下非 _ 开头世界）
pnpm dev:server

# 2. 另开终端启动前端网页端（默认端口 5173，可通过「联机江湖」接入 http://localhost:3001）
pnpm dev

# 3. 运行服务端 HTTP + WebSocket 集成测试
pnpm --filter @mud/server test
```

---

## 三、HTTP API 速查表

| 方法与路径 | 鉴权 | 请求体 / 说明 | 成功响应 |
|---|---|---|---|
| `GET /api/health` | 无 | 获取服务时间与已挂载世界列表（含 `onlineCount`） | `{ ok: true, serverTime, worlds }` |
| `POST /api/auth/register` | 无 | `{ username, password }`（密码 4–64 位） | `{ ok: true, token, username }` |
| `POST /api/auth/login` | 无 | `{ username, password }` | `{ ok: true, token, username }` |
| `GET /api/auth/me` | `Bearer <token>` | 校验会话并列出名下已建角色 | `{ ok: true, username, characters }` |
| `GET /api/worlds/:worldId/bundle` | 无 | 拉取指定世界的编译后 `WorldBundle` | `{ ok: true, bundle }` |
| `POST /api/worlds/publish` | `Bearer <token>` 或 `MUD_PUBLISH_TOKEN` | `{ files: Record<string, string> }`（最大 2 MB），支持 `.yaml`/`.yml`/`.ink`；已存在世界执行零停机 `reloadBundle`，新世界直接挂载上线 | `{ ok: true, mode: 'mounted' \| 'reloaded', worldId, worldName, version, onlinePlayersMigrated, warnings }` |
| `POST /api/worlds/:worldId/reload` | `Bearer <token>` 或 `MUD_PUBLISH_TOKEN` | 从磁盘 `worldsDir` 重新读取并热重载指定世界 | `{ ok: true, mode: 'reloaded', worldId, worldName, version, onlinePlayersMigrated, warnings }` |

---

## 四、WebSocket 实时协议（`/ws?token=<token>&worldId=<worldId>`）

- **客户端 → 服务端（`ClientToServerMessage`）**：
  - `createCharacter`：首入某世界时提交角色名、出身、先天掷骰与初始容貌。
  - `command`：提交引擎 `Command`（含 PVP 指令 `challengePlayer` / `acceptChallenge` / `declineChallenge` / `pvpAction` / `closePvp`）。
  - `chat`：同房（`room`）或全服（`world`）聊天消息。
  - `requestAreaMap`：按需拉取指定区域全图视图。
  - `ping`：心跳保活（对应 `pong`）。
- **服务端 → 客户端（`ServerToClientMessage`）**：
  - `needCharacter`：账号在该世界尚无存档，前端切入云端创角表单。
  - `welcome` / `stateSync` / `statePatch`：全量初始化快照、全量同步与 11 域差分补丁。
  - `worldReloaded`：世界热更新广播（携带新 `WorldBundle` 与系统提示），客户端即时更新本地世界定义且不掉线。
  - `areaMap` / `chat` / `commandError` / `kicked` / `pong`。

---

## 五、环境变量速查表

| 变量名 | 默认值 | 用途 |
|---|---|---|
| `PORT` | `3001` | HTTP 与 WebSocket 监听端口 |
| `HOST` | `0.0.0.0` | 监听网卡地址 |
| `MUD_DB_PATH` | `packages/server/data/meta-mud.sqlite` | SQLite 持久化数据库文件路径（生产/测试可按需覆盖） |
| `MUD_WORLDS_DIR` | `<repoRoot>/worlds` | 启动扫描挂载与 `/reload` 重读的世界包根目录 |
| `MUD_STATIC_DIR` | 未设置 | 可选静态前端目录（如 `packages/client-web/dist`），开启后单端口同时托管前后端 |
| `MUD_PUBLISH_TOKEN` | 未设置 | 可选独立发布令牌；配置后可用于 CI / 脚本免账号调用 `/api/worlds/publish` 与 `/reload` |
| `MUD_ALLOW_DEBUG` | `0` | 设为 `1` 时放行联机端 `debug.*` 指令（线上正式服应保持禁用） |

---

## 六、零停机热重载与创世工坊直连

1. **零丢档迁移流程（`WorldRuntime.reloadBundle`）**：校验新包 `manifest.id` 一致后，通过 `serializeWorldSave` + `loadWorldSave` 保留世界时钟/随机数/公共物品/机关状态，再逐一用 `serializePlayerSave` + `loadPlayerSave` 无损迁移所有在线角色（安全清理已删房间或已删物品），最后持久化 SQLite 并向在线客户端广播 `worldReloaded` + 新 `stateSync`。
2. **创世工坊一键发布**：在网页端「创世工坊」通过编译校验后，点击顶栏「发布联机」，输入服务端地址与登录/发布 Token 即可实时发布新世界或在线热更新当前联机服（包含 `dialogues/*.ink` 分支叙事脚本）。
