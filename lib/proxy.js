const UPSTREAM_ORIGIN = (process.env.LEAN_MUSCLE_UPSTREAM_ORIGIN || "https://lean-muscle-coach-mcp.1157502338.workers.dev").replace(/\/+$/, "");
const MAX_BODY_BYTES = 256 * 1024;

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, MCP-Protocol-Version, MCP-Session-Id, Last-Event-ID",
  "Access-Control-Expose-Headers": "MCP-Session-Id",
  "Access-Control-Max-Age": "86400",
};

const REQUEST_HEADERS = [
  "authorization",
  "content-type",
  "accept",
  "mcp-protocol-version",
  "mcp-session-id",
  "last-event-id",
];

const HOP_BY_HOP_HEADERS = new Set([
  "connection",
  "content-length",
  "content-encoding",
  "transfer-encoding",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "upgrade",
]);

function setStatus(res, status) {
  if (typeof res.status === "function") res.status(status);
  else res.statusCode = status;
}

function sendJson(res, status, value) {
  if (!res.headersSent) setStatus(res, status);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("request_body_too_large");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

function setCorsHeaders(res) {
  for (const [name, value] of Object.entries(CORS_HEADERS)) res.setHeader(name, value);
}

function copyUpstreamHeaders(upstream, res) {
  for (const [name, value] of upstream.headers.entries()) {
    if (!HOP_BY_HOP_HEADERS.has(name.toLowerCase())) res.setHeader(name, value);
  }
  setCorsHeaders(res);
}

function proxy(pathname) {
  return async function handler(req, res) {
    try {
      setCorsHeaders(res);
      if (req.method === "OPTIONS") {
        setStatus(res, 204);
        res.end();
        return;
      }

      const incoming = new URL(req.url || pathname, "http://localhost");
      const target = new URL(pathname + incoming.search, UPSTREAM_ORIGIN);
      const headers = {};
      for (const name of REQUEST_HEADERS) {
        const value = req.headers[name];
        if (typeof value === "string" && value.length > 0) headers[name] = value;
      }

      const body = req.method === "GET" || req.method === "HEAD" ? undefined : await readBody(req);
      const upstream = await fetch(target, { method: req.method, headers, body });
      copyUpstreamHeaders(upstream, res);
      setStatus(res, upstream.status);
      const buffer = Buffer.from(await upstream.arrayBuffer());
      res.end(buffer);
    } catch (error) {
      setCorsHeaders(res);
      const status = error && error.statusCode === 413 ? 413 : 502;
      sendJson(res, status, {
        jsonrpc: "2.0",
        id: null,
        error: { code: status === 413 ? -32600 : -32603, message: status === 413 ? "请求体过大" : "转发服务暂时不可用" },
      });
    }
  };
}

module.exports = { proxy };
