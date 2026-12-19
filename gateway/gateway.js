// gateway — zero-dependency central proxy: forwards by path prefix to the right service.
// Routing comes from gateway.config.json or env (no hardcoded addresses).
import http from "node:http";
import https from "node:https";
import fs from "node:fs";

// ---------- read config ----------
const cfgFile = process.env.GATEWAY_CONFIG || new URL("./gateway.config.json", import.meta.url);
const cfg = JSON.parse(fs.readFileSync(cfgFile, "utf8"));
const PORT = Number(process.env.GATEWAY_PORT || cfg.port || 8000);
const HOST = process.env.GATEWAY_HOST || cfg.host || "127.0.0.1";
// routes: longest prefix matched first
const routes = [...cfg.routes].sort((a, b) => b.prefix.length - a.prefix.length);

// match: prefix must end exactly at a "/", "?" or the end (/app-one ≠ /app-onex)
function match(url) {
  return routes.find((r) => url === r.prefix || url.startsWith(r.prefix + "/") || url.startsWith(r.prefix + "?"));
}

// ---------- build request to the upstream service ----------
function upstreamOptions(route, req) {
  const t = new URL(route.target);
  let path = req.url;
  let qs = "";
  if (route.strip) path = path.slice(route.prefix.length) || "/"; // /api/v1/me → /v1/me
  if (route.path) {                                     // fixed path (e.g. /login → "/"); query is kept
    path = route.path;
    const qi = req.url.indexOf("?");
    if (qi >= 0) qs = req.url.slice(qi);
  }
  if (!path.startsWith("/")) path = "/" + path;
  path += qs;
  const lib = t.protocol === "https:" ? https : http;
  return {
    lib,
    opts: {
      hostname: t.hostname,
      port: t.port || (t.protocol === "https:" ? 443 : 80),
      path,
      method: req.method,
      // tell the upstream where the user came from (needed for redirects and cookies)
      headers: {
        ...req.headers,
        "x-forwarded-host": req.headers.host,
        "x-forwarded-proto": req.socket.encrypted ? "https" : "http",
      },
      rejectUnauthorized: route.insecureTls ? false : true, // for self-signed https upstreams
    },
  };
}

function handler(req, res) {
  if (req.url === "/") { res.writeHead(302, { Location: cfg.home || "/" }).end(); return; }
  const route = match(req.url);
  if (!route) { res.writeHead(404, { "content-type": "text/plain" }).end("gateway: no route for " + req.url); return; }
  const { lib, opts } = upstreamOptions(route, req);
  const up = lib.request(opts, (ur) => {
    res.writeHead(ur.statusCode, ur.headers); // headers written immediately (no buffering for SSE)
    ur.pipe(res);
  });
  up.on("error", (e) => {
    if (!res.headersSent) res.writeHead(502, { "content-type": "text/plain" });
    res.end(`gateway: ${route.prefix} is down (${e.code})`);
  });
  req.pipe(up);
}

// ---------- WebSocket (for HMR in next dev) ----------
function onUpgrade(req, socket, head) {
  const route = match(req.url);
  if (!route) return socket.destroy();
  const { lib, opts } = upstreamOptions(route, req);
  const up = lib.request(opts);
  up.on("upgrade", (ur, usock, uhead) => {
    let raw = `HTTP/1.1 101 Switching Protocols\r\n`;
    for (const [k, v] of Object.entries(ur.headers)) raw += `${k}: ${v}\r\n`;
    socket.write(raw + "\r\n");
    if (uhead?.length) socket.write(uhead);
    usock.pipe(socket); socket.pipe(usock);
    usock.on("error", () => socket.destroy()); socket.on("error", () => usock.destroy());
  });
  up.on("error", () => socket.destroy());
  up.end(head);
}

// ---------- start: http or https (if key/cert given) ----------
const tls = cfg.https && { key: fs.readFileSync(cfg.https.key), cert: fs.readFileSync(cfg.https.cert) };
const server = tls ? https.createServer(tls, handler) : http.createServer(handler);
server.on("upgrade", onUpgrade);
server.listen(PORT, HOST, () => {
  console.log(`gateway listening on ${tls ? "https" : "http"}://${HOST}:${PORT}`);
  for (const r of routes) console.log(`  ${r.prefix}  →  ${r.target}${r.strip ? "  (strip prefix)" : ""}`);
});
