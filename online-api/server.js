// online-api — replaces both mock-api and mock-services.
// All data and auth now come from real public APIs (DummyJSON).
//
// App-layer contracts stay unchanged, so no code in shared/, app-one, app-two
// or auth-zone has to change:
//   - POST /v1/auth/login {username,password} -> sets HttpOnly sessionId cookie (Path=/), returns user
//   - POST /v1/auth/logout                    -> clears the sessionId cookie
//   - GET  /v1/me                             -> { username } (what useSession expects)
//   - GET  /v1/notebooks                      -> { notebooks: [{ id, title, updatedAt }] }
//   - GET  /<service>/                        -> { service, items: [...] } (createInstance pattern)
//
// Zero dependencies on purpose (same as the gateway): only node:http + global fetch.

import http from "node:http";

const PORT = Number(process.env.PORT ?? 3910);
const API = process.env.ONLINE_API_BASE || "https://dummyjson.com";

const COOKIE = "sessionId";

// ---------- tiny helpers (no express) ----------

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
  });
}

function json(res, status, obj) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(obj));
}

function redirect(res, status, headers) {
  res.writeHead(status, headers);
  res.end();
}

const parseCookies = (req) =>
  (req.headers.cookie || "").split(";").reduce((acc, c) => {
    const i = c.indexOf("=");
    if (i > 0) acc[c.slice(0, i).trim()] = c.slice(i + 1).trim();
    return acc;
  }, {});

// ---------- backend mapping (service → DummyJSON resource) ----------
// Each zone-app calls GET /<service>/ through the central gateway; here it is
// proxied to a real DummyJSON resource and shaped into { service, items }.

const SERVICES = {
  "/object-manager": { resource: "products", label: (p) => p.title },
  "/task-manager":   { resource: "todos",    label: (t) => t.todo },
  "/messenger":      { resource: "comments", label: (c) => c.body },
  "/billing":        { resource: "carts",    label: (c) => `cart #${c.id} — ${c.totalProducts} items` },
};

// stable, deterministic pseudo-date so the UI date does not change per request
function stableDate(id) {
  const base = Date.UTC(2026, 0, 1);
  return new Date(base + id * 86400000).toISOString();
}

// ---------- DummyJSON calls ----------

async function dj(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = {};
  }
  return { status: res.status, data };
}

// ---------- request handler ----------

async function handler(req, res) {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const cookies = parseCookies(req);
  const token = cookies[COOKIE];

  // --- login: pass-through to DummyJSON, put token in our HttpOnly cookie ---
  if (p === "/v1/auth/login" && req.method === "POST") {
    const body = await readBody(req);
    const { status, data } = await dj("/auth/login", {
      method: "POST",
      body: { username: body.username, password: body.password },
    });
    if (status !== 200 || !data.accessToken) return send401(res);
    res.writeHead(200, {
      "content-type": "application/json",
      "set-cookie": `${COOKIE}=${data.accessToken}; HttpOnly; SameSite=Lax; Path=/`,
    });
    return res.end(JSON.stringify({ ok: true, user: { username: data.username, firstName: data.firstName } }));
  }

  // --- logout: clear the cookie ---
  if (p === "/v1/auth/logout" && req.method === "POST") {
    res.writeHead(200, {
      "content-type": "application/json",
      "set-cookie": `${COOKIE}=; Max-Age=0; Path=/`,
    });
    return res.end(JSON.stringify({ ok: true }));
  }

  // --- me: require the token, ask DummyJSON, reply with { username } ---
  if (p === "/v1/me" && req.method === "GET") {
    if (!token) return send401(res);
    const { status, data } = await dj("/auth/me", { token });
    if (status !== 200 || !data.username) return send401(res);
    return json(res, 200, {
      username: data.username,
      firstName: data.firstName,
      lastName: data.lastName,
      image: data.image,
    });
  }

  // --- notebooks: real tasks from DummyJSON, shaped with a stable date ---
  if (p === "/v1/notebooks" && req.method === "GET") {
    if (!token) return send401(res);
    const { status, data } = await dj("/todos?limit=6");
    if (status !== 200) return json(res, 502, { error: "upstream failed" });
    return json(res, 200, {
      notebooks: data.todos.map((t, i) => ({
        id: t.id,
        title: t.todo,
        updatedAt: stableDate(t.id),
      })),
    });
  }

  // --- microservices: GET /<service>/ -> DummyJSON resource, shaped ---
  const svcKey = "/" + p.split("/").filter(Boolean)[0];
  const svc = SERVICES[svcKey];
  if (svc && req.method === "GET") {
    // keep the demo simple: require a session like the rest of the API
    if (!token) return send401(res);
    const { status, data } = await dj(`/${svc.resource}?limit=4`);
    if (status !== 200) return json(res, 502, { error: "upstream failed" });
    const list = Array.isArray(data[svc.resource]) ? data[svc.resource] : [];
    return json(res, 200, {
      service: svcKey.replace("/", ""),
      items: list.map((item) => ({ id: item.id, title: svc.label(item) })),
    });
  }

  return json(res, 404, { error: `no route for ${p}` });
}

function send401(res) {
  return json(res, 401, { error: "unauthorized", status: 401 });
}

http
  .createServer((req, res) => {
    handler(req, res).catch((e) => {
      console.error("online-api error:", e);
      if (!res.headersSent) json(res, 500, { error: "internal" });
      else res.end();
    });
  })
  .listen(PORT, "0.0.0.0", () => {
    console.log(`online-api listening on :${PORT}  (backend: ${API})`);
  });
