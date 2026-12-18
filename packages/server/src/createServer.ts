import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { compileWorld } from '@mud/content-schema';
import { readWorldDir } from '@mud/content-schema/node';
import type { Id, WorldBundle } from '@mud/engine-core';
import { WebSocketServer } from 'ws';
import { SqliteStore } from './storage/sqliteStore';
import { WorldRuntime, type WorldRuntimeOptions } from './world/WorldRuntime';

export interface CreateServerOptions {
  port?: number;
  host?: string;
  dbPath?: string;
  worldsDir?: string;
  bundles?: WorldBundle[];
  staticDir?: string;
  publishToken?: string;
  runtimeOptions?: WorldRuntimeOptions;
}

export interface MudServerInstance {
  httpServer: http.Server;
  wss: WebSocketServer;
  store: SqliteStore;
  runtimes: Map<Id, WorldRuntime>;
  getPort(): number;
  start(): Promise<number>;
  stop(): Promise<void>;
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
};

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
}

function sendJsonResponse(
  res: ServerResponse,
  statusCode: number,
  body: unknown,
): void {
  setCorsHeaders(res);
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

async function readJsonBody(
  req: IncomingMessage,
  maxBytes = 64 * 1024,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) {
      throw new Error('请求体过大');
    }
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) {
    return {};
  }
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('无效的 JSON 请求体');
  }
  return parsed as Record<string, unknown>;
}

async function compileWorldFromDirById(
  worldsDir: string,
  worldId: string,
): Promise<ReturnType<typeof compileWorld> | null> {
  if (!fs.existsSync(worldsDir)) {
    return null;
  }
  const entries = fs.readdirSync(worldsDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) {
      continue;
    }
    const dir = path.join(worldsDir, entry.name);
    const files = await readWorldDir(dir);
    const compiled = compileWorld(files);
    if (compiled.ok && compiled.bundle.manifest.id === worldId) {
      return compiled;
    }
    if (entry.name === worldId) {
      return compiled;
    }
  }
  return null;
}

function isAuthorizedPublisher(
  req: IncomingMessage,
  store: SqliteStore,
  publishToken: string | undefined,
): boolean {
  const authHeader = req.headers.authorization ?? '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : '';
  if (!token) {
    return false;
  }
  if (publishToken && token === publishToken) {
    return true;
  }
  return store.verifyToken(token) !== null;
}

async function loadWorldRuntimes(
  worldsDir: string,
  store: SqliteStore,
  target: Map<Id, WorldRuntime>,
  runtimeOptions?: WorldRuntimeOptions,
): Promise<void> {
  if (!fs.existsSync(worldsDir)) {
    return;
  }

  const entries = fs.readdirSync(worldsDir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('_') || entry.name.startsWith('.')) {
      continue;
    }
    const dir = path.join(worldsDir, entry.name);
    const files = await readWorldDir(dir);
    const compiled = compileWorld(files);
    if (!compiled.ok) {
      console.warn(
        `[server] 世界「${entry.name}」校验未通过，跳过挂载：`,
        compiled.errors.map((e) => e.message).join('；'),
      );
      continue;
    }
    const runtime = new WorldRuntime(compiled.bundle, store, runtimeOptions);
    target.set(compiled.bundle.manifest.id, runtime);
  }
}

function tryServeStatic(
  staticDir: string | undefined,
  pathname: string,
  res: ServerResponse,
): boolean {
  if (!staticDir || !fs.existsSync(staticDir)) {
    return false;
  }
  const normalizedRoot = path.resolve(staticDir);
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  let target = path.resolve(normalizedRoot, rel);
  if (!target.startsWith(normalizedRoot)) {
    res.writeHead(403);
    res.end('Forbidden');
    return true;
  }
  if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    const fallback = path.join(normalizedRoot, 'index.html');
    if (!fs.existsSync(fallback)) {
      return false;
    }
    target = fallback;
  }
  const ext = path.extname(target).toLowerCase();
  const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(target).pipe(res);
  return true;
}

/**
 * 创建元MUD 联机 HTTP + WebSocket 服务器实例。
 */
export function createMudServer(
  options: CreateServerOptions = {},
): MudServerInstance {
  const port = options.port ?? 3001;
  const host = options.host ?? '0.0.0.0';
  const dbPath =
    options.dbPath ??
    path.resolve(process.cwd(), 'data/meta-mud.sqlite');
  const worldsDir =
    options.worldsDir ??
    path.resolve(process.cwd(), '../../worlds');
  const staticDir = options.staticDir;
  const publishToken = options.publishToken ?? process.env.MUD_PUBLISH_TOKEN;

  const store = new SqliteStore(dbPath);
  const runtimes = new Map<Id, WorldRuntime>();
  let serverStarted = false;
  let worldsLoaded = false;

  if (options.bundles) {
    for (const bundle of options.bundles) {
      runtimes.set(
        bundle.manifest.id,
        new WorldRuntime(bundle, store, options.runtimeOptions),
      );
    }
    worldsLoaded = true;
  }

  const httpServer = http.createServer(async (req, res) => {
    setCorsHeaders(res);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (req.method === 'GET' && pathname === '/api/health') {
        sendJsonResponse(res, 200, {
          ok: true,
          serverTime: Date.now(),
          worlds: [...runtimes.values()].map((rt) => rt.getSummary()),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/register') {
        const body = await readJsonBody(req);
        const result = store.registerAccount(body.username, body.password);
        if (!result.ok) {
          sendJsonResponse(res, 400, result);
          return;
        }
        sendJsonResponse(res, 200, result);
        return;
      }

      if (req.method === 'POST' && pathname === '/api/auth/login') {
        const body = await readJsonBody(req);
        const result = store.loginAccount(body.username, body.password);
        if (!result.ok) {
          sendJsonResponse(res, 401, result);
          return;
        }
        sendJsonResponse(res, 200, result);
        return;
      }

      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const authHeader = req.headers.authorization ?? '';
        const token = authHeader.startsWith('Bearer ')
          ? authHeader.slice('Bearer '.length).trim()
          : '';
        const session = store.verifyToken(token);
        if (!session) {
          sendJsonResponse(res, 401, { ok: false, error: '登录态无效或已过期，请重新登录。' });
          return;
        }
        sendJsonResponse(res, 200, {
          ok: true,
          username: session.username,
          characters: store.listUserCharacters(session.username),
        });
        return;
      }

      if (req.method === 'POST' && pathname === '/api/worlds/publish') {
        if (!isAuthorizedPublisher(req, store, publishToken)) {
          sendJsonResponse(res, 401, {
            ok: false,
            error: '发布世界需要有效的联机账号登录 Token 或发布令牌。',
          });
          return;
        }
        const body = await readJsonBody(req, 2 * 1024 * 1024);
        const rawFiles = body.files;
        if (
          !rawFiles ||
          typeof rawFiles !== 'object' ||
          Array.isArray(rawFiles) ||
          Object.keys(rawFiles).length === 0
        ) {
          sendJsonResponse(res, 400, { ok: false, error: '请提供非空的世界文件集合 files。' });
          return;
        }
        const files: Record<string, string> = {};
        for (const [k, v] of Object.entries(rawFiles)) {
          if (typeof v !== 'string') {
            sendJsonResponse(res, 400, { ok: false, error: `文件「${k}」内容必须为文本。` });
            return;
          }
          files[k] = v;
        }
        const compiled = compileWorld(files);
        if (!compiled.ok) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: compiled.errors.map((e) => e.message).join('；'),
            errors: compiled.errors,
          });
          return;
        }

        const worldId = compiled.bundle.manifest.id;
        const existing = runtimes.get(worldId);
        if (existing) {
          const reloadRes = existing.reloadBundle(compiled.bundle);
          sendJsonResponse(res, 200, {
            ok: true,
            mode: 'reloaded',
            worldId,
            worldName: compiled.bundle.manifest.name,
            version: compiled.bundle.manifest.version,
            onlinePlayersMigrated: reloadRes.onlinePlayersMigrated,
            warnings: reloadRes.warnings,
          });
          return;
        }

        const runtime = new WorldRuntime(
          compiled.bundle,
          store,
          options.runtimeOptions,
        );
        if (serverStarted) {
          runtime.start();
        }
        runtimes.set(worldId, runtime);
        sendJsonResponse(res, 200, {
          ok: true,
          mode: 'mounted',
          worldId,
          worldName: compiled.bundle.manifest.name,
          version: compiled.bundle.manifest.version,
          onlinePlayersMigrated: 0,
          warnings: compiled.warnings.map((w) => w.message),
        });
        return;
      }

      const reloadMatch = /^\/api\/worlds\/([^/]+)\/reload$/.exec(pathname);
      if (req.method === 'POST' && reloadMatch) {
        if (!isAuthorizedPublisher(req, store, publishToken)) {
          sendJsonResponse(res, 401, {
            ok: false,
            error: '热重载世界需要有效的登录 Token 或发布令牌。',
          });
          return;
        }
        const worldId = decodeURIComponent(reloadMatch[1]!);
        const existing = runtimes.get(worldId);
        if (!existing) {
          sendJsonResponse(res, 404, { ok: false, error: `未找到世界：${worldId}` });
          return;
        }
        const compiled = await compileWorldFromDirById(worldsDir, worldId);
        if (!compiled) {
          sendJsonResponse(res, 404, {
            ok: false,
            error: `磁盘中未找到世界「${worldId}」的源文件目录，可使用 /api/worlds/publish 直接推送文件热更新。`,
          });
          return;
        }
        if (!compiled.ok) {
          sendJsonResponse(res, 400, {
            ok: false,
            error: compiled.errors.map((e) => e.message).join('；'),
            errors: compiled.errors,
          });
          return;
        }
        const reloadRes = existing.reloadBundle(compiled.bundle);
        sendJsonResponse(res, 200, {
          ok: true,
          mode: 'reloaded',
          worldId,
          worldName: compiled.bundle.manifest.name,
          version: compiled.bundle.manifest.version,
          onlinePlayersMigrated: reloadRes.onlinePlayersMigrated,
          warnings: reloadRes.warnings,
        });
        return;
      }

      const bundleMatch = /^\/api\/worlds\/([^/]+)\/bundle$/.exec(pathname);
      if (req.method === 'GET' && bundleMatch) {
        const worldId = decodeURIComponent(bundleMatch[1]!);
        const runtime = runtimes.get(worldId);
        if (!runtime) {
          sendJsonResponse(res, 404, { ok: false, error: `未找到世界：${worldId}` });
          return;
        }
        sendJsonResponse(res, 200, { ok: true, bundle: runtime.bundle });
        return;
      }

      if (req.method === 'GET' && tryServeStatic(staticDir, pathname, res)) {
        return;
      }

      sendJsonResponse(res, 404, { ok: false, error: '未找到接口' });
    } catch (err) {
      const message = err instanceof Error ? err.message : '服务器内部错误';
      sendJsonResponse(res, 400, { ok: false, error: message });
    }
  });

  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url ?? '/ws', `http://${req.headers.host ?? 'localhost'}`);
    const token = url.searchParams.get('token') ?? '';
    const worldId = url.searchParams.get('worldId') ?? '';

    const session = store.verifyToken(token);
    if (!session) {
      ws.close(4001, 'Invalid or expired token');
      return;
    }

    const runtime = runtimes.get(worldId);
    if (!runtime) {
      ws.close(4004, `Unknown world: ${worldId}`);
      return;
    }

    runtime.handleConnection(ws, session.username);
  });

  const getPort = (): number => {
    const addr = httpServer.address();
    if (addr && typeof addr === 'object') {
      return addr.port;
    }
    return port;
  };

  return {
    httpServer,
    wss,
    store,
    runtimes,
    getPort,
    async start(): Promise<number> {
      if (!worldsLoaded) {
        await loadWorldRuntimes(
          worldsDir,
          store,
          runtimes,
          options.runtimeOptions,
        );
        worldsLoaded = true;
      }
      serverStarted = true;
      for (const runtime of runtimes.values()) {
        runtime.start();
      }
      await new Promise<void>((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          httpServer.off('error', reject);
          resolve();
        });
      });
      return getPort();
    },
    async stop(): Promise<void> {
      for (const runtime of runtimes.values()) {
        runtime.stop();
      }
      await new Promise<void>((resolve) => {
        wss.close(() => {
          httpServer.close(() => resolve());
        });
      });
      store.close();
    },
  };
}
