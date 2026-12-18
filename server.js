const http = require("node:http");
const { proxy } = require("./lib/proxy");

const mcpHandler = proxy("/mcp");
const healthHandler = proxy("/api/health");
const port = Number(process.env.PORT || 3000);

function sendJson(res, status, value) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url || "/", "http://localhost").pathname;
  if (pathname === "/mcp") {
    mcpHandler(req, res);
    return;
  }
  if (pathname === "/api/health") {
    healthHandler(req, res);
    return;
  }
  if (pathname === "/" && req.method === "GET") {
    sendJson(res, 200, { ok: true, service: "lean-muscle-coach-proxy" });
    return;
  }
  for (const [name, value] of Object.entries({
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
    "Access-Control-Expose-Headers": "MCP-Session-Id",
  })) res.setHeader(name, value);
  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    res.end();
    return;
  }
  sendJson(res, 404, { error: "not_found" });
});

server.keepAliveTimeout = 65_000;
server.headersTimeout = 70_000;

server.listen(port, "0.0.0.0", () => {
  console.log(`lean-muscle-coach-proxy listening on port ${port}`);
});
