"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createClient } = require("@libsql/client");

const DATA_DIR = path.join(__dirname, "data");
const DEFAULT_LOCAL_URL = `file:${path.join(DATA_DIR, "finance.db").replace(/\\/g, "/")}`;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  username_lower TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS operations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('income', 'expense')),
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  category TEXT NOT NULL,
  date TEXT NOT NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_operations_user_date
  ON operations(user_id, date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS saved_views (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  filters_json TEXT NOT NULL,
  sort_json TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE(user_id, name)
);

CREATE TABLE IF NOT EXISTS settings (
  user_id TEXT NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);
`;

function toLocalISODate(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function buildSeedOperations() {
  const now = new Date();
  const todayDay = now.getDate();
  const baseTs = now.getTime() - 1000 * 60 * 60 * 24;

  const specs = [
    { offset: 0, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
    { offset: 0, day: 3, type: "expense", category: "Коммуналка", amount: 6200, comment: "Электричество, вода, отопление" },
    { offset: 0, day: 4, type: "expense", category: "Подписки", amount: 299, comment: "Яндекс Плюс" },
    { offset: 0, day: 4, type: "expense", category: "Подписки", amount: 199, comment: "iCloud 200 ГБ" },
    { offset: 0, day: 5, type: "expense", category: "Продукты", amount: 3420, comment: "Пятёрочка, закупка на неделю" },
    { offset: 0, day: 6, type: "expense", category: "Транспорт", amount: 1200, comment: "Пополнение тройки" },
    { offset: 0, day: 7, type: "expense", category: "Кафе и рестораны", amount: 890, comment: "Обед с коллегами" },
    { offset: 0, day: 8, type: "expense", category: "Продукты", amount: 2180, comment: "ВкусВилл" },
    { offset: 0, day: 9, type: "income", category: "Фриланс", amount: 25000, comment: "Лендинг для кофейни" },
    { offset: 0, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
    { offset: 0, day: 11, type: "expense", category: "Связь", amount: 650, comment: "Мобильная связь" },
    { offset: 0, day: 12, type: "expense", category: "Развлечения", amount: 1500, comment: "Кино" },
    { offset: 0, day: 13, type: "expense", category: "Продукты", amount: 2760, comment: "Рынок, овощи и фрукты" },
    { offset: 0, day: Math.min(14, todayDay), type: "expense", category: "Здоровье", amount: 1800, comment: "Аптека" },

    { offset: -1, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
    { offset: -1, day: 3, type: "expense", category: "Коммуналка", amount: 5900, comment: "Ноябрь" },
    { offset: -1, day: 4, type: "expense", category: "Подписки", amount: 299, comment: "Яндекс Плюс" },
    { offset: -1, day: 4, type: "expense", category: "Подписки", amount: 199, comment: "iCloud" },
    { offset: -1, day: 5, type: "expense", category: "Продукты", amount: 3150, comment: "Закупка" },
    { offset: -1, day: 8, type: "expense", category: "Одежда", amount: 4900, comment: "Зимняя куртка" },
    { offset: -1, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
    { offset: -1, day: 12, type: "expense", category: "Транспорт", amount: 1200, comment: "Проездной" },
    { offset: -1, day: 15, type: "expense", category: "Продукты", amount: 2890, comment: "Супермаркет" },
    { offset: -1, day: 18, type: "income", category: "Премия", amount: 20000, comment: "Квартальная премия" },
    { offset: -1, day: 20, type: "expense", category: "Образование", amount: 3500, comment: "Курс английского" },
    { offset: -1, day: 22, type: "expense", category: "Кафе и рестораны", amount: 1240, comment: "Ужин" },
    { offset: -1, day: 25, type: "income", category: "Зарплата", amount: 95000, comment: "Зарплата" },
    { offset: -1, day: 27, type: "expense", category: "Продукты", amount: 3310, comment: "Закупка" },

    { offset: -2, day: 1, type: "expense", category: "Аренда", amount: 25000, comment: "Аренда квартиры" },
    { offset: -2, day: 3, type: "expense", category: "Коммуналка", amount: 5400, comment: "Октябрь" },
    { offset: -2, day: 5, type: "expense", category: "Продукты", amount: 2980, comment: "Закупка" },
    { offset: -2, day: 10, type: "income", category: "Зарплата", amount: 60000, comment: "Аванс" },
    { offset: -2, day: 14, type: "income", category: "Подработка", amount: 12000, comment: "Сборка мебели" },
    { offset: -2, day: 16, type: "expense", category: "Здоровье", amount: 2600, comment: "Стоматолог" },
    { offset: -2, day: 20, type: "expense", category: "Продукты", amount: 3050, comment: "Супермаркет" },
    { offset: -2, day: 25, type: "income", category: "Зарплата", amount: 95000, comment: "Зарплата" },
    { offset: -2, day: 28, type: "income", category: "Подарок", amount: 5000, comment: "День рождения" }
  ];

  const result = [];
  specs.forEach((item, idx) => {
    if (item.offset === 0 && item.day > todayDay) return;
    const targetMonth = new Date(now.getFullYear(), now.getMonth() + item.offset, 1);
    const daysInMonth = new Date(targetMonth.getFullYear(), targetMonth.getMonth() + 1, 0).getDate();
    const clampedDay = Math.min(item.day, daysInMonth);
    const dt = new Date(targetMonth.getFullYear(), targetMonth.getMonth(), clampedDay);
    const ts = baseTs + idx * 1000;

    result.push({
      id: crypto.randomUUID(),
      type: item.type,
      amountMinor: item.amount * 100,
      category: item.category,
      date: toLocalISODate(dt),
      comment: item.comment,
      createdAt: ts,
      updatedAt: ts
    });
  });

  return result;
}

function mapOperationRow(row) {
  return {
    id: String(row.id),
    type: String(row.type),
    amountMinor: Number(row.amount_minor),
    category: String(row.category),
    date: String(row.date),
    comment: String(row.comment || ""),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  };
}

function createDatabase({ url = process.env.TURSO_DATABASE_URL, authToken = process.env.TURSO_AUTH_TOKEN } = {}) {
  const resolvedUrl = (url && url.trim()) ? url.trim() : DEFAULT_LOCAL_URL;
  const isRemote = /^libsql:|^https?:/i.test(resolvedUrl);

  if (resolvedUrl.startsWith("file:") && resolvedUrl !== "file::memory:") {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  const client = createClient({
    url: resolvedUrl,
    authToken: authToken ? authToken.trim() : undefined
  });

  async function migrateLegacyTablesIfNeeded() {
    // Если база была создана до добавления пользователей (без user_id), пересоздаём старые таблицы
    const opCols = await client.execute("PRAGMA table_info(operations)");
    if (opCols.rows.length > 0 && !opCols.rows.some((r) => String(r.name) === "user_id")) {
      await client.executeMultiple(`
        DROP TABLE IF EXISTS operations;
        DROP TABLE IF EXISTS saved_views;
        DROP TABLE IF EXISTS settings;
        DROP TABLE IF EXISTS meta;
      `);
    }
  }

  async function init() {
    if (resolvedUrl.startsWith("file:") && resolvedUrl !== "file::memory:") {
      await client.execute("PRAGMA journal_mode = WAL");
    }
    await migrateLegacyTablesIfNeeded();
    await client.executeMultiple(SCHEMA_SQL);
  }

  return {
    mode: isRemote ? "turso" : "local-sqlite",
    url: resolvedUrl,
    client,
    init,

    // =====================================================================
    // Пользователи и сессии
    // =====================================================================
    async findUserByUsername(username) {
      const lower = username.trim().toLowerCase();
      const res = await client.execute({
        sql: "SELECT id, username, password_hash, created_at FROM users WHERE username_lower = ?",
        args: [lower]
      });
      if (res.rows.length === 0) return null;
      const r = res.rows[0];
      return {
        id: String(r.id),
        username: String(r.username),
        passwordHash: String(r.password_hash),
        createdAt: Number(r.created_at)
      };
    },

    async createUser({ id, username, passwordHash }) {
      const now = Date.now();
      const lower = username.trim().toLowerCase();
      const seedOps = buildSeedOperations();

      const stmts = [
        {
          sql: "INSERT INTO users (id, username, username_lower, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
          args: [id, username.trim(), lower, passwordHash, now]
        },
        {
          sql: "INSERT INTO settings (user_id, key, value) VALUES (?, 'theme', 'light')",
          args: [id]
        },
        {
          sql: "INSERT INTO settings (user_id, key, value) VALUES (?, 'currency', 'RUB')",
          args: [id]
        }
      ];

      for (const op of seedOps) {
        stmts.push({
          sql: `INSERT INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [op.id, id, op.type, op.amountMinor, op.category, op.date, op.comment, op.createdAt, op.updatedAt]
        });
      }

      await client.batch(stmts, "write");
      return { id, username: username.trim(), createdAt: now };
    },

    async createSession(userId, ttlMs = 7 * 24 * 60 * 60 * 1000) {
      const token = crypto.randomBytes(32).toString("hex");
      const now = Date.now();
      const expiresAt = now + ttlMs;
      await client.execute({
        sql: "INSERT INTO sessions (token, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        args: [token, userId, expiresAt, now]
      });
      return { token, expiresAt };
    },

    async getUserBySession(token) {
      if (!token) return null;
      const now = Date.now();
      const res = await client.execute({
        sql: `SELECT u.id, u.username, s.expires_at
              FROM sessions s
              JOIN users u ON u.id = s.user_id
              WHERE s.token = ?`,
        args: [token]
      });
      if (res.rows.length === 0) return null;
      const row = res.rows[0];
      if (Number(row.expires_at) <= now) {
        await client.execute({ sql: "DELETE FROM sessions WHERE token = ?", args: [token] });
        return null;
      }
      return { id: String(row.id), username: String(row.username) };
    },

    async deleteSession(token) {
      if (!token) return;
      await client.execute({ sql: "DELETE FROM sessions WHERE token = ?", args: [token] });
    },

    // =====================================================================
    // Данные пользователя (изолированы по userId)
    // =====================================================================
    async getState(userId) {
      const [opsRes, viewsRes, settingsRes] = await Promise.all([
        client.execute({
          sql: "SELECT * FROM operations WHERE user_id = ? ORDER BY date DESC, created_at DESC",
          args: [userId]
        }),
        client.execute({
          sql: "SELECT * FROM saved_views WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC",
          args: [userId]
        }),
        client.execute({
          sql: "SELECT key, value FROM settings WHERE user_id = ?",
          args: [userId]
        })
      ]);

      const operations = opsRes.rows.map(mapOperationRow);
      const views = viewsRes.rows.map((row) => ({
        id: String(row.id),
        name: String(row.name),
        filters: JSON.parse(String(row.filters_json)),
        sort: JSON.parse(String(row.sort_json)),
        createdAt: Number(row.created_at)
      }));

      const settings = { theme: "light", currency: "RUB" };
      for (const r of settingsRes.rows) {
        if (r.key === "theme" && (r.value === "light" || r.value === "dark")) {
          settings.theme = String(r.value);
        }
        if (r.key === "currency" && ["RUB", "USD", "EUR", "KZT"].includes(String(r.value))) {
          settings.currency = String(r.value);
        }
      }

      return { operations, views, settings };
    },

    async createOperation(userId, op) {
      await client.execute({
        sql: `INSERT INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [op.id, userId, op.type, op.amountMinor, op.category, op.date, op.comment, op.createdAt, op.updatedAt]
      });
      return op;
    },

    async updateOperation(userId, id, patch) {
      const res = await client.execute({
        sql: `UPDATE operations
              SET type = ?, amount_minor = ?, category = ?, date = ?, comment = ?, updated_at = ?
              WHERE id = ? AND user_id = ?`,
        args: [patch.type, patch.amountMinor, patch.category, patch.date, patch.comment, patch.updatedAt, id, userId]
      });
      if (res.rowsAffected === 0) return null;
      const rowRes = await client.execute({
        sql: "SELECT * FROM operations WHERE id = ? AND user_id = ?",
        args: [id, userId]
      });
      return rowRes.rows[0] ? mapOperationRow(rowRes.rows[0]) : null;
    },

    async deleteOperation(userId, id) {
      const res = await client.execute({
        sql: "DELETE FROM operations WHERE id = ? AND user_id = ?",
        args: [id, userId]
      });
      return res.rowsAffected > 0;
    },

    async bulkDeleteOperations(userId, ids) {
      if (!Array.isArray(ids) || ids.length === 0) return 0;
      const stmts = ids.map((id) => ({
        sql: "DELETE FROM operations WHERE id = ? AND user_id = ?",
        args: [id, userId]
      }));
      const results = await client.batch(stmts, "write");
      return results.reduce((sum, r) => sum + (r.rowsAffected || 0), 0);
    },

    async restoreOperations(userId, ops) {
      if (!Array.isArray(ops) || ops.length === 0) return 0;
      const stmts = ops.map((op) => ({
        sql: `INSERT OR IGNORE INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [op.id, userId, op.type, op.amountMinor, op.category, op.date, op.comment || "", op.createdAt, op.updatedAt]
      }));
      const results = await client.batch(stmts, "write");
      return results.reduce((sum, r) => sum + (r.rowsAffected || 0), 0);
    },

    async importOperations(userId, mode, ops) {
      const stmts = [];
      if (mode === "replace") {
        stmts.push({ sql: "DELETE FROM operations WHERE user_id = ?", args: [userId] });
      }
      for (const op of ops) {
        stmts.push({
          sql: `INSERT OR IGNORE INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [op.id, userId, op.type, op.amountMinor, op.category, op.date, op.comment || "", op.createdAt, op.updatedAt]
        });
      }
      const results = stmts.length > 0 ? await client.batch(stmts, "write") : [];
      const offset = mode === "replace" ? 1 : 0;
      const added = results.slice(offset).reduce((sum, r) => sum + (r.rowsAffected || 0), 0);
      const allRes = await client.execute({
        sql: "SELECT * FROM operations WHERE user_id = ? ORDER BY date DESC, created_at DESC",
        args: [userId]
      });
      return { added, operations: allRes.rows.map(mapOperationRow) };
    },

    async resetDemo(userId) {
      const seedOps = buildSeedOperations();
      const stmts = [{ sql: "DELETE FROM operations WHERE user_id = ?", args: [userId] }];
      for (const op of seedOps) {
        stmts.push({
          sql: `INSERT INTO operations (id, user_id, type, amount_minor, category, date, comment, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [op.id, userId, op.type, op.amountMinor, op.category, op.date, op.comment, op.createdAt, op.updatedAt]
        });
      }
      await client.batch(stmts, "write");
      return seedOps;
    },

    async createView(userId, view) {
      const maxRes = await client.execute({
        sql: "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM saved_views WHERE user_id = ?",
        args: [userId]
      });
      const sortOrder = Number(maxRes.rows[0].max_order) + 1;
      await client.execute({
        sql: `INSERT INTO saved_views (id, user_id, name, filters_json, sort_json, sort_order, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          view.id,
          userId,
          view.name,
          JSON.stringify(view.filters),
          JSON.stringify(view.sort || { key: "date", dir: "desc" }),
          sortOrder,
          view.createdAt
        ]
      });
      return view;
    },

    async deleteView(userId, id) {
      const res = await client.execute({
        sql: "DELETE FROM saved_views WHERE id = ? AND user_id = ?",
        args: [id, userId]
      });
      return res.rowsAffected > 0;
    },

    async restoreView(userId, view) {
      const maxRes = await client.execute({
        sql: "SELECT COALESCE(MAX(sort_order), -1) AS max_order FROM saved_views WHERE user_id = ?",
        args: [userId]
      });
      const sortOrder = Number(maxRes.rows[0].max_order) + 1;
      await client.execute({
        sql: `INSERT OR IGNORE INTO saved_views (id, user_id, name, filters_json, sort_json, sort_order, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
        args: [
          view.id,
          userId,
          view.name,
          JSON.stringify(view.filters),
          JSON.stringify(view.sort || { key: "date", dir: "desc" }),
          sortOrder,
          view.createdAt
        ]
      });
      return view;
    },

    async reorderViews(userId, ids) {
      if (!Array.isArray(ids) || ids.length === 0) return;
      const stmts = ids.map((id, idx) => ({
        sql: "UPDATE saved_views SET sort_order = ? WHERE id = ? AND user_id = ?",
        args: [idx, id, userId]
      }));
      await client.batch(stmts, "write");
    },

    async updateSettings(userId, patch) {
      const stmts = [];
      if (patch.theme === "light" || patch.theme === "dark") {
        stmts.push({
          sql: "INSERT OR REPLACE INTO settings (user_id, key, value) VALUES (?, 'theme', ?)",
          args: [userId, patch.theme]
        });
      }
      if (["RUB", "USD", "EUR", "KZT"].includes(patch.currency)) {
        stmts.push({
          sql: "INSERT OR REPLACE INTO settings (user_id, key, value) VALUES (?, 'currency', ?)",
          args: [userId, patch.currency]
        });
      }
      if (stmts.length > 0) {
        await client.batch(stmts, "write");
      }
      const state = await this.getState(userId);
      return state.settings;
    },

    close() {
      client.close();
    }
  };
}

module.exports = { createDatabase };
