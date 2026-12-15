#!/usr/bin/env node
// VidTidy MCP Server：Streamable HTTP（远程）+ stdio（本地/npx）双模式。
// 用法：node src/index.js            -> HTTP，监听 PORT（默认 8787），端点 /mcp
//       node src/index.js --stdio    -> stdio，API Key 读环境变量 VIDTIDY_API_KEY
import express from "express";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { buildServer } from "./server.js";

function extractApiKey(req) {
  const h = req.headers || {};
  const direct = h["x-api-key"] || h["x-vidtidy-api-key"];
  if (direct) return String(direct);
  const auth = h["authorization"];
  if (auth && /^Bearer\s+/i.test(auth)) return auth.replace(/^Bearer\s+/i, "").trim();
  return process.env.VIDTIDY_API_KEY || "";
}

// 简单限流：每 IP 每分钟 120 次，防滥用（生产可换 Redis/网关）。
const buckets = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || "unknown";
  const now = Date.now();
  const bucket = buckets.get(ip) || [];
  const fresh = bucket.filter((t) => now - t < 60000);
  if (fresh.length >= 120) {
    return res.status(429).json({ error: "请求过于频繁，请稍后再试" });
  }
  fresh.push(now);
  buckets.set(ip, fresh);
  next();
}

async function main() {
  if (process.argv.includes("--stdio")) {
    const server = buildServer(process.env.VIDTIDY_API_KEY || "");
    await server.connect(new StdioServerTransport());
    return;
  }
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => res.json({ ok: true, service: "vidtidy-mcp", version: "0.2.0" }));
  app.get("/", (_req, res) =>
    res.json({
      name: "VidTidy 净影 MCP Server",
      endpoint: "/mcp",
      transport: "streamableHttp",
      auth: "请求头 X-API-KEY（在 https://vidtidy.cn API 开放平台创建）",
      docs: "https://vidtidy.cn",
    })
  );

  app.post("/mcp", rateLimit, async (req, res) => {
    // 无状态模式：每请求新建 server+transport，API Key 从请求头取，不跨请求保存。
    const server = buildServer(extractApiKey(req));
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (err) {
      console.error("mcp handle error:", err.message);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        });
      }
    }
  });

  // 无状态模式不支持 GET/SSE 长连接与 DELETE 会话
  const methodNotAllowed = (_req, res) =>
    res.status(405).json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed (stateless server)" },
      id: null,
    });
  app.get("/mcp", methodNotAllowed);
  app.delete("/mcp", methodNotAllowed);

  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || "127.0.0.1";
  app.listen(port, host, () => console.log(`vidtidy-mcp listening on ${host}:${port}  POST /mcp`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
