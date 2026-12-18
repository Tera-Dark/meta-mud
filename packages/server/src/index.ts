import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMudServer } from './createServer';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath =
  process.env.MUD_DB_PATH ??
  path.join(__dirname, '../data/meta-mud.sqlite');
const worldsDir =
  process.env.MUD_WORLDS_DIR ??
  path.join(repoRoot, 'worlds');
const staticDir = process.env.MUD_STATIC_DIR;

const server = createMudServer({
  port: Number.isFinite(port) ? port : 3001,
  host,
  dbPath,
  worldsDir,
  ...(staticDir ? { staticDir } : {}),
  runtimeOptions: {
    allowDebug: process.env.MUD_ALLOW_DEBUG === '1',
  },
});

const boundPort = await server.start();
const worldNames = [...server.runtimes.values()].map(
  (rt) => `${rt.bundle.manifest.name}(${rt.bundle.manifest.id})`,
);
console.log(
  `[meta-mud-server] 已启动 http://localhost:${boundPort} （挂载世界：${worldNames.join('、') || '无'}）`,
);

let stopping = false;
async function shutdown(signal: string): Promise<void> {
  if (stopping) {
    return;
  }
  stopping = true;
  console.log(`\n[meta-mud-server] 收到 ${signal}，正在落盘全部在线角色与世界状态…`);
  await server.stop();
  console.log('[meta-mud-server] 优雅停服完成。');
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
