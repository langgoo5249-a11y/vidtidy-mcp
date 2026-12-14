// 本地冒烟：mock 上游，验证 initialize / tools/list / tools/call / 计费确认门。
import { spawn } from "node:child_process";

const PORT = 8799;
const child = spawn("node", ["src/index.js"], {
  env: { ...process.env, PORT: String(PORT), VIDTIDY_MOCK: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
let stderr = "";
child.stderr.on("data", (d) => (stderr += d));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function rpc(method, params, id = 1) {
  const res = await fetch(`http://127.0.0.1:${PORT}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-API-KEY": "test-key-not-real",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  return res.json();
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`);
  if (!cond) failures++;
}

try {
  let health = null;
  for (let i = 0; i < 50 && !health; i++) {
    try {
      health = await (await fetch(`http://127.0.0.1:${PORT}/health`)).json();
    } catch {
      await sleep(200);
    }
  }
  if (!health) throw new Error("server did not start: " + stderr);
  check("health", health.ok === true);

  const init = await rpc("initialize", {
    protocolVersion: "2025-03-26",
    capabilities: {},
    clientInfo: { name: "smoke", version: "0.0.1" },
  });
  check("initialize", init.result?.serverInfo?.name === "vidtidy", JSON.stringify(init.result?.serverInfo || init.error));

  const list = await rpc("tools/list", {}, 2);
  const names = (list.result?.tools || []).map((t) => t.name);
  check("tools/list 7 tools", names.length === 7, names.join(","));

  const bal = await rpc("tools/call", { name: "get_upload_url", arguments: { file_name: "a.mp4" } }, 3);
  check("get_upload_url mock", (bal.result?.content?.[0]?.text || "").includes("mock"));

  const noConfirm = await rpc(
    "tools/call",
    { name: "extract_transcript", arguments: { url: "https://example.com/v", confirm: false } },
    4
  );
  check("paid guard blocks without confirm", noConfirm.result?.isError === true);

  const withConfirm = await rpc(
    "tools/call",
    { name: "extract_transcript", arguments: { url: "https://example.com/v", confirm: true } },
    5
  );
  check("paid call with confirm (mock)", (withConfirm.result?.content?.[0]?.text || "").includes("mock-task"));
} catch (err) {
  console.error("smoke error:", err, stderr);
  failures++;
} finally {
  child.kill();
}
process.exit(failures ? 1 : 0);
