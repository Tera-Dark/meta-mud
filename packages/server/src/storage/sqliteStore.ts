import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Id } from '@mud/engine-core';

const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface CharacterRecord {
  playerId: Id;
  username: string;
  worldId: Id;
  playerName: string;
  playerJson: string;
  lastSavedAt: number;
}

export interface WorldRecord {
  worldId: Id;
  worldJson: string;
  updatedAt: number;
}

export interface CharacterSummary {
  playerId: Id;
  worldId: Id;
  playerName: string;
  lastSavedAt: number;
}

export type AuthResult =
  | { ok: true; username: string; token: string; expiresAt: number }
  | { ok: false; error: string };

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) {
    return false;
  }
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

function validateCredentials(
  rawUsername: unknown,
  rawPassword: unknown,
): { username: string; password: string } | { error: string } {
  if (typeof rawUsername !== 'string' || typeof rawPassword !== 'string') {
    return { error: '请输入账号和密码。' };
  }
  const username = rawUsername.trim();
  if (username.length < 2 || username.length > 24) {
    return { error: '账号长度需在 2 至 24 个字符之间。' };
  }
  if (!/^[\u4e00-\u9fa5A-Za-z0-9_-]+$/.test(username)) {
    return { error: '账号仅支持中文、字母、数字、下划线或短横线。' };
  }
  if (rawPassword.length < 4 || rawPassword.length > 64) {
    return { error: '密码长度需在 4 至 64 个字符之间。' };
  }
  return { username, password: rawPassword };
}

/**
 * 基于 Node 24 原生 `node:sqlite` 的单文件持久化存储（账号、会话、世界状态与独立角色存档）。
 */
export class SqliteStore {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ':memory:') {
      this.db.exec('PRAGMA journal_mode = WAL;');
    }
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS accounts (
        username TEXT PRIMARY KEY,
        password_hash TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        FOREIGN KEY (username) REFERENCES accounts(username) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS worlds (
        world_id TEXT PRIMARY KEY,
        world_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS characters (
        player_id TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        world_id TEXT NOT NULL,
        player_name TEXT NOT NULL,
        player_json TEXT NOT NULL,
        last_saved_at INTEGER NOT NULL,
        UNIQUE(username, world_id),
        FOREIGN KEY (username) REFERENCES accounts(username) ON DELETE CASCADE
      );
    `);
  }

  registerAccount(
    rawUsername: unknown,
    rawPassword: unknown,
    now = Date.now(),
  ): AuthResult {
    const validated = validateCredentials(rawUsername, rawPassword);
    if ('error' in validated) {
      return { ok: false, error: validated.error };
    }
    const { username, password } = validated;
    const existing = this.db
      .prepare('SELECT username FROM accounts WHERE username = ?')
      .get(username) as { username: string } | undefined;
    if (existing) {
      return { ok: false, error: '该账号名已被注册，请直接登录或更换账号名。' };
    }

    const passwordHash = hashPassword(password);
    this.db
      .prepare(
        'INSERT INTO accounts (username, password_hash, created_at) VALUES (?, ?, ?)',
      )
      .run(username, passwordHash, now);

    return this.issueSession(username, now);
  }

  loginAccount(
    rawUsername: unknown,
    rawPassword: unknown,
    now = Date.now(),
  ): AuthResult {
    const validated = validateCredentials(rawUsername, rawPassword);
    if ('error' in validated) {
      return { ok: false, error: validated.error };
    }
    const { username, password } = validated;
    const row = this.db
      .prepare('SELECT username, password_hash FROM accounts WHERE username = ?')
      .get(username) as { username: string; password_hash: string } | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      return { ok: false, error: '账号或密码不正确。' };
    }

    return this.issueSession(username, now);
  }

  private issueSession(username: string, now: number): AuthResult {
    const token = randomBytes(24).toString('hex');
    const expiresAt = now + TOKEN_TTL_MS;
    this.db
      .prepare(
        'INSERT INTO sessions (token, username, expires_at) VALUES (?, ?, ?)',
      )
      .run(token, username, expiresAt);
    return { ok: true, username, token, expiresAt };
  }

  verifyToken(token: string, now = Date.now()): { username: string } | null {
    if (!token) {
      return null;
    }
    const row = this.db
      .prepare('SELECT username, expires_at FROM sessions WHERE token = ?')
      .get(token) as { username: string; expires_at: number } | undefined;
    if (!row) {
      return null;
    }
    if (row.expires_at <= now) {
      this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return { username: row.username };
  }

  listUserCharacters(username: string): CharacterSummary[] {
    const rows = this.db
      .prepare(
        'SELECT player_id, world_id, player_name, last_saved_at FROM characters WHERE username = ? ORDER BY last_saved_at DESC',
      )
      .all(username) as Array<{
      player_id: string;
      world_id: string;
      player_name: string;
      last_saved_at: number;
    }>;

    return rows.map((r) => ({
      playerId: r.player_id,
      worldId: r.world_id,
      playerName: r.player_name,
      lastSavedAt: r.last_saved_at,
    }));
  }

  loadWorldRecord(worldId: Id): WorldRecord | null {
    const row = this.db
      .prepare('SELECT world_id, world_json, updated_at FROM worlds WHERE world_id = ?')
      .get(worldId) as
      | { world_id: string; world_json: string; updated_at: number }
      | undefined;
    if (!row) {
      return null;
    }
    return {
      worldId: row.world_id,
      worldJson: row.world_json,
      updatedAt: row.updated_at,
    };
  }

  saveWorldRecord(record: WorldRecord): void {
    this.db
      .prepare(
        `INSERT INTO worlds (world_id, world_json, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(world_id) DO UPDATE SET
           world_json = excluded.world_json,
           updated_at = excluded.updated_at`,
      )
      .run(record.worldId, record.worldJson, record.updatedAt);
  }

  loadCharacterRecord(username: string, worldId: Id): CharacterRecord | null {
    const row = this.db
      .prepare(
        'SELECT player_id, username, world_id, player_name, player_json, last_saved_at FROM characters WHERE username = ? AND world_id = ?',
      )
      .get(username, worldId) as
      | {
          player_id: string;
          username: string;
          world_id: string;
          player_name: string;
          player_json: string;
          last_saved_at: number;
        }
      | undefined;
    if (!row) {
      return null;
    }
    return {
      playerId: row.player_id,
      username: row.username,
      worldId: row.world_id,
      playerName: row.player_name,
      playerJson: row.player_json,
      lastSavedAt: row.last_saved_at,
    };
  }

  saveCharacterRecord(record: CharacterRecord): void {
    this.db
      .prepare(
        `INSERT INTO characters (player_id, username, world_id, player_name, player_json, last_saved_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(player_id) DO UPDATE SET
           player_name = excluded.player_name,
           player_json = excluded.player_json,
           last_saved_at = excluded.last_saved_at`,
      )
      .run(
        record.playerId,
        record.username,
        record.worldId,
        record.playerName,
        record.playerJson,
        record.lastSavedAt,
      );
  }

  close(): void {
    this.db.close();
  }
}
