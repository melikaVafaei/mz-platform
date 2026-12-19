// mock-services — simulates several microservices for testing the createInstance pattern
// (in the company each one is a real, separate service)
import http from "node:http";

const PORT = Number(process.env.PORT ?? 3900);

const data = {
  "/object-manager": { service: "object-manager", items: [{ id: 1, name: "شیء نمونه ۱" }] },
  "/task-manager":   { service: "task-manager",   items: [{ id: 1, title: "وظیفه‌ی نمونه ۱" }] },
  "/messenger":      { service: "messenger",      items: [{ id: 1, text: "پیام نمونه ۱" }] },
  "/billing":        { service: "billing",        items: [{ id: 1, amount: 1000 }] },
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  const prefix = "/" + url.pathname.split("/").filter(Boolean)[0];

  const payload = data[prefix];
  if (!payload) {
    res.writeHead(404, { "content-type": "application/json" });
    return res.end(JSON.stringify({ error: `unknown service: ${prefix}` }));
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify(payload));
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`mock-services listening on :${PORT}`);
  for (const k of Object.keys(data)) console.log(`  ${k}  ✓`);
});
