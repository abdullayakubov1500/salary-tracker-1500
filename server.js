"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createDatabase } = require("./db");

const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(envPath);
  } catch (err) {
    console.warn("Не удалось прочитать .env:", err.message);
  }
}

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const SESSION_COOKIE_NAME = "sid";
const SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;

const STATIC_FILES = {
  "/": { file: "index.html", mime: "text/html; charset=utf-8" },
  "/index.html": { file: "index.html", mime: "text/html; charset=utf-8" },
  "/style.css": { file: "style.css", mime: "text/css; charset=utf-8" },
  "/app.js": { file: "app.js", mime: "application/javascript; charset=utf-8" }
};

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function parseCookies(req) {
  const header = req.headers.cookie || "";
  const out = {};
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function makeSessionCookie(token, maxAgeSec = SESSION_MAX_AGE_SEC, isSecure = false) {
  const sec = isSecure ? "; Secure" : "";
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSec}${sec}`;
}

function isValidISODate(str) {
  if (typeof str !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const [y, m, d] = str.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function sanitizeOperation(body, { requireId = false } = {}) {
  if (!body || typeof body !== "object") return null;
  const id = typeof body.id === "string" && body.id.trim() ? body.id.trim() : null;
  if (requireId && !id) return null;

  if (body.type !== "income" && body.type !== "expense") return null;
  if (!Number.isInteger(body.amountMinor) || body.amountMinor <= 0 || body.amountMinor > 99999999900) {
    return null;
  }
  if (typeof body.category !== "string" || !body.category.trim()) return null;
  if (!isValidISODate(body.date)) return null;

  const now = Date.now();
  return {
    id: id || crypto.randomUUID(),
    type: body.type,
    amountMinor: body.amountMinor,
    category: body.category.trim().slice(0, 80),
    date: body.date,
    comment: typeof body.comment === "string" ? body.comment.trim().slice(0, 200) : "",
    createdAt: Number.isFinite(body.createdAt) ? body.createdAt : now,
    updatedAt: Number.isFinite(body.updatedAt) ? body.updatedAt : now
  };
}

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...extraHeaders
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error("Payload too large"), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf-8");
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(Object.assign(new Error("Invalid JSON"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function createRequestHandler(db) {
  return async (req, res) => {
    const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    const pathname = urlObj.pathname;
    const method = req.method || "GET";
    const isSecure = req.headers["x-forwarded-proto"] === "https" || Boolean(req.socket && req.socket.encrypted);

    if ((method === "GET" || method === "HEAD") && Object.prototype.hasOwnProperty.call(STATIC_FILES, pathname)) {
      const entry = STATIC_FILES[pathname];
      const filePath = path.join(__dirname, "public", entry.file);
      try {
        const content = fs.readFileSync(filePath);
        res.writeHead(200, { "Content-Type": entry.mime });
        res.end(method === "HEAD" ? undefined : content);
      } catch {
        sendJson(res, 404, { error: "File not found" });
      }
      return;
    }

    try {
      if (method === "GET" && pathname === "/api/health") {
        sendJson(res, 200, { ok: true, db: db.mode });
        return;
      }

      // ===================================================================
      // Аутентификация
      // ===================================================================
      if (method === "POST" && pathname === "/api/auth/register") {
        const body = await readJsonBody(req);
        const username = typeof body.username === "string" ? body.username.trim() : "";
        const password = typeof body.password === "string" ? body.password : "";

        if (username.length < 3 || username.length > 32 || /\s/.test(username)) {
          sendJson(res, 400, { error: "Логин должен быть от 3 до 32 символов без пробелов" });
          return;
        }
        if (password.length < 6) {
          sendJson(res, 400, { error: "Пароль должен содержать минимум 6 символов" });
          return;
        }

        const existing = await db.findUserByUsername(username);
        if (existing) {
          sendJson(res, 409, { error: "Пользователь с таким логином уже существует" });
          return;
        }

        const user = await db.createUser({
          id: crypto.randomUUID(),
          username,
          passwordHash: hashPassword(password)
        });
        const session = await db.createSession(user.id, SESSION_MAX_AGE_SEC * 1000);
        sendJson(
          res,
          201,
          { user: { id: user.id, username: user.username } },
          { "Set-Cookie": makeSessionCookie(session.token, SESSION_MAX_AGE_SEC, isSecure) }
        );
        return;
      }

      if (method === "POST" && pathname === "/api/auth/login") {
        const body = await readJsonBody(req);
        const username = typeof body.username === "string" ? body.username.trim() : "";
        const password = typeof body.password === "string" ? body.password : "";

        if (!username || !password) {
          sendJson(res, 400, { error: "Введите логин и пароль" });
          return;
        }

        const found = await db.findUserByUsername(username);
        if (!found || !verifyPassword(password, found.passwordHash)) {
          sendJson(res, 401, { error: "Неверный логин или пароль" });
          return;
        }

        const session = await db.createSession(found.id, SESSION_MAX_AGE_SEC * 1000);
        sendJson(
          res,
          200,
          { user: { id: found.id, username: found.username } },
          { "Set-Cookie": makeSessionCookie(session.token, SESSION_MAX_AGE_SEC, isSecure) }
        );
        return;
      }

      if (method === "POST" && pathname === "/api/auth/logout") {
        const cookies = parseCookies(req);
        await db.deleteSession(cookies[SESSION_COOKIE_NAME]);
        sendJson(
          res,
          200,
          { ok: true },
          { "Set-Cookie": makeSessionCookie("", 0, isSecure) }
        );
        return;
      }

      // Проверка сессии для /api/auth/me и всех защищённых маршрутов
      const cookies = parseCookies(req);
      const user = await db.getUserBySession(cookies[SESSION_COOKIE_NAME]);

      if (method === "GET" && pathname === "/api/auth/me") {
        if (!user) {
          sendJson(res, 401, { error: "Требуется авторизация" });
          return;
        }
        sendJson(res, 200, { user });
        return;
      }

      if (!pathname.startsWith("/api/")) {
        sendJson(res, 404, { error: "Not found" });
        return;
      }

      if (!user) {
        sendJson(res, 401, { error: "Требуется авторизация" });
        return;
      }

      // ===================================================================
      // Защищённые маршруты (только данные авторизованного пользователя)
      // ===================================================================
      if (method === "GET" && pathname === "/api/state") {
        const state = await db.getState(user.id);
        sendJson(res, 200, { user, ...state });
        return;
      }

      if (method === "POST" && pathname === "/api/operations") {
        const body = await readJsonBody(req);
        const op = sanitizeOperation(body);
        if (!op) {
          sendJson(res, 400, { error: "Некорректные данные операции" });
          return;
        }
        const created = await db.createOperation(user.id, op);
        sendJson(res, 201, { operation: created });
        return;
      }

      if (method === "POST" && pathname === "/api/operations/bulk-delete") {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.ids)) {
          sendJson(res, 400, { error: "Ожидался массив ids" });
          return;
        }
        const deletedCount = await db.bulkDeleteOperations(user.id, body.ids);
        sendJson(res, 200, { deletedCount });
        return;
      }

      if (method === "POST" && pathname === "/api/operations/restore") {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.operations)) {
          sendJson(res, 400, { error: "Ожидался массив operations" });
          return;
        }
        const validOps = body.operations.map((o) => sanitizeOperation(o, { requireId: true })).filter(Boolean);
        const restoredCount = await db.restoreOperations(user.id, validOps);
        sendJson(res, 200, { restoredCount });
        return;
      }

      if (method === "POST" && pathname === "/api/operations/import") {
        const body = await readJsonBody(req);
        const mode = body.mode === "replace" ? "replace" : "merge";
        if (!Array.isArray(body.operations)) {
          sendJson(res, 400, { error: "Ожидался массив operations" });
          return;
        }
        const validOps = [];
        for (const item of body.operations) {
          const clean = sanitizeOperation(item, { requireId: true });
          if (!clean) {
            sendJson(res, 400, { error: "Некорректная операция в файле импорта" });
            return;
          }
          validOps.push(clean);
        }
        const result = await db.importOperations(user.id, mode, validOps);
        sendJson(res, 200, result);
        return;
      }

      if (method === "POST" && pathname === "/api/operations/reset-demo") {
        const operations = await db.resetDemo(user.id);
        sendJson(res, 200, { operations });
        return;
      }

      const opMatch = pathname.match(/^\/api\/operations\/([^/]+)$/);
      if (opMatch) {
        const id = decodeURIComponent(opMatch[1]);
        if (method === "PUT") {
          const body = await readJsonBody(req);
          const clean = sanitizeOperation({ ...body, id }, { requireId: true });
          if (!clean) {
            sendJson(res, 400, { error: "Некорректные данные операции" });
            return;
          }
          const updated = await db.updateOperation(user.id, id, clean);
          if (!updated) {
            sendJson(res, 404, { error: "Операция не найдена" });
            return;
          }
          sendJson(res, 200, { operation: updated });
          return;
        }
        if (method === "DELETE") {
          const deleted = await db.deleteOperation(user.id, id);
          if (!deleted) {
            sendJson(res, 404, { error: "Операция не найдена" });
            return;
          }
          sendJson(res, 200, { deleted: true });
          return;
        }
      }

      if (method === "POST" && pathname === "/api/views") {
        const body = await readJsonBody(req);
        const name = typeof body.name === "string" ? body.name.trim().slice(0, 30) : "";
        if (!name || !body.filters || typeof body.filters !== "object") {
          sendJson(res, 400, { error: "Некорректные данные представления" });
          return;
        }
        const view = {
          id: typeof body.id === "string" && body.id.trim() ? body.id.trim() : crypto.randomUUID(),
          name,
          filters: body.filters,
          sort: body.sort || { key: "date", dir: "desc" },
          createdAt: Number.isFinite(body.createdAt) ? body.createdAt : Date.now()
        };
        try {
          await db.createView(user.id, view);
          sendJson(res, 201, { view });
        } catch (err) {
          if (String(err.message).includes("UNIQUE")) {
            sendJson(res, 409, { error: "Вид с таким названием уже есть" });
          } else {
            throw err;
          }
        }
        return;
      }

      if (method === "PUT" && pathname === "/api/views/reorder") {
        const body = await readJsonBody(req);
        if (!Array.isArray(body.ids)) {
          sendJson(res, 400, { error: "Ожидался массив ids" });
          return;
        }
        await db.reorderViews(user.id, body.ids);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (method === "POST" && pathname === "/api/views/restore") {
        const body = await readJsonBody(req);
        if (!body.view || !body.view.id || !body.view.name) {
          sendJson(res, 400, { error: "Некорректное представление" });
          return;
        }
        await db.restoreView(user.id, body.view);
        sendJson(res, 200, { view: body.view });
        return;
      }

      const viewMatch = pathname.match(/^\/api\/views\/([^/]+)$/);
      if (viewMatch && method === "DELETE") {
        const id = decodeURIComponent(viewMatch[1]);
        await db.deleteView(user.id, id);
        sendJson(res, 200, { deleted: true });
        return;
      }

      if (method === "PUT" && pathname === "/api/settings") {
        const body = await readJsonBody(req);
        const settings = await db.updateSettings(user.id, body);
        sendJson(res, 200, { settings });
        return;
      }

      sendJson(res, 404, { error: "Not found" });
    } catch (err) {
      const status = err.status || 500;
      sendJson(res, status, { error: err.message || "Internal server error" });
    }
  };
}

function createAppServer(db) {
  return http.createServer(createRequestHandler(db));
}

if (require.main === module) {
  (async () => {
    const db = createDatabase();
    await db.init();
    const server = createAppServer(db);

    server.listen(PORT, HOST, () => {
      console.log(`Server listening on http://${HOST}:${PORT} (db: ${db.mode})`);
    });

    const shutdown = () => {
      server.close(() => {
        db.close();
        process.exit(0);
      });
    };
    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  })().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}

let vercelHandlerPromise = null;

async function vercelHandler(req, res) {
  if (!vercelHandlerPromise) {
    vercelHandlerPromise = (async () => {
      const db = createDatabase();
      await db.init();
      return createRequestHandler(db);
    })();
  }
  const handler = await vercelHandlerPromise;
  return handler(req, res);
}

vercelHandler.createAppServer = createAppServer;
vercelHandler.createRequestHandler = createRequestHandler;

module.exports = vercelHandler;
