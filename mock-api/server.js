// mock-api — سشن در حافظه، گارد ۴۰۱، و SSE
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { randomBytes } from "node:crypto";

const app = express();
const PORT = process.env.PORT || 3000;

/* حافظه‌ی سشن‌ها — مثل جدول session در بعد؛ این‌جا برای دمو در حافظه است */
const sessions = new Map();

/* چون mock-api ← مستقیم پشت Traefik است (همان origin) CORS الزامی نیست،
   ولی برای تست مستقیم از مرورگر (بدون ترافیک) فعالش می‌گذاریم. */
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(cookieParser());

/* ---------- auth ---------- */
// POST /v1/auth/login — سشن بساز و کوکی HttpOnly بده
app.post("/v1/auth/login", (req, res) => {
  const { username, password } = req.body ?? {};
  if (!username || !password) {
    return res.status(400).json({ error: "username and password required" });
  }
  const sessionId = randomBytes(16).toString("hex");
  sessions.set(sessionId, { username, createdAt: Date.now() });
  res
    .cookie("sessionId", sessionId, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    })
    .json({ ok: true, user: { username } });
});

// ابزار تست: سشن فعلی را باطل می‌کند تا ببینی بعد از آن ۴۰۱ برمی‌گردد
app.post("/v1/_debug/revoke", (req, res) => {
  const sid = req.cookies?.sessionId;
  if (!sid || !sessions.has(sid)) {
    return res.status(401).json({ error: "no session to revoke" });
  }
  sessions.delete(sid);
  res.clearCookie("sessionId");
  return res.json({ ok: true, revoked: sid.slice(0, 6) });
});

/* ---------- middleware گارد ۴۰۱ ---------- */
function requireAuth(req, res, next) {
  const sid = req.cookies?.sessionId;
  if (!sid || !sessions.has(sid)) {
    return res.status(401).json({ error: "unauthorized", status: 401 });
  }
  req.session = sessions.get(sid);
  next();
}

/* ---------- me ---------- */
app.get("/v1/me", requireAuth, (req, res) => {
  res.json({ username: req.session.username });
});

/* ---------- notebooks ---------- */
let notebooks = [
  { id: 1, title: "یادداشت نمونه ۱", updatedAt: "2026-12-01T10:00:00Z" },
  { id: 2, title: "یادداشت نمونه ۲", updatedAt: "2026-12-10T09:30:00Z" },
  { id: 3, title: "یادداشت نمونه ۳", updatedAt: "2026-12-12T18:15:00Z" },
];
app.get("/v1/notebooks", requireAuth, (req, res) => {
  res.json({ notebooks });
});
app.post("/v1/notebooks", requireAuth, (req, res) => {
  const { title } = req.body ?? {};
  const nb = {
    id: notebooks.length + 1,
    title: title ?? "بدون عنوان",
    updatedAt: new Date().toISOString(),
  };
  notebooks.push(nb);
  res.status(201).json({ notebook: nb });
});

/* ---------- SSE /v1/chat/stream ----------
   بافر را با هدرها کنترل می‌کنیم (نه با میان‌افزار Traefik):
   - Content-Type: text/event-stream + Cache-Control: no-store
   - flushHeaders() بلافاصله هدرها را می‌فرستد تا رویدادها یکی‌یکی برسند
   - X-Accel-Buffering: no → پروکسی‌های بالادستی (مثل Traefik/Nginx) استریم را بافر نکنند
   - در Traefik هیچ middleware بافرگذاری نذاشتیم و compress روی text/event-stream خاموش است */
app.get("/v1/chat/stream", requireAuth, (req, res) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let count = 0;
  const send = (i) => {
    res.write(`data: ${JSON.stringify({ i, t: new Date().toISOString(), msg: "tick" })}\n\n`);
  };
  send(0); // اولین رویداد فوری

  const interval = setInterval(() => {
    count += 1;
    send(count);
    if (count >= 10) {
      clearInterval(interval);
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  }, 300);

  // اگر کلاینت قطع کرد، تایمر را پاک کن
  req.on("close", () => clearInterval(interval));
});

/* ---------- root ---------- */
app.get("/", (_req, res) => res.json({ ok: true, service: "mz-mock-api" }));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`mz-mock-api listening on :${PORT}`);
});
