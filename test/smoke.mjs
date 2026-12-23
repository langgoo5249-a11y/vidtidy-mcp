// 本地冒烟：mock 上游，验证 initialize / tools/list（9 工具 + annotations）/
// 全部 9 个工具的 tools/call / 计费确认门。
import { spawn } from "node:child_process";

const PORT = 8799;
const child = spawn("node", ["src/index.js"], {
  env: { ...process.env, PORT: String(PORT), VIDTIDY_MOCK: "1" },
  stdio: ["ignore", "pipe", "pipe"],
});
let stderr = "";
child.stderr.on("data", (d) => (stderr += d));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let rpcId = 0;
async function rpc(method, params) {
  const res = await fetch(`http://127.0.0.1:${PORT}/mcp`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      "X-API-KEY": "test-key-not-real",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: ++rpcId, method, params }),
  });
  return res.json();
}

let failures = 0;
function check(name, cond, extra = "") {
  console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " " + extra : ""}`);
  if (!cond) failures++;
}

// 期望的 annotation hints：付费工具扣费/建任务，非只读、非破坏、非幂等、开放世界；
// 查询类只读且幂等；get_upload_url 生成预签名地址，非只读、非幂等。
const PAID = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true };
const READ = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const EXPECTED_HINTS = {
  parse_video_link: PAID,
  extract_transcript: PAID,
  reverse_prompt: PAID,
  create_erase_task: PAID,
  create_enhance_task: PAID,
  get_task: READ,
  get_credits: READ,
  get_balance: READ,
  get_upload_url: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
};

// 全部 9 个工具的 mock 调用参数（付费工具带 confirm=true）。
const CALLS = {
  parse_video_link: { url: "https://example.com/v", confirm: true },
  extract_transcript: { url: "https://example.com/v", confirm: true },
  reverse_prompt: { url: "https://example.com/v", confirm: true },
  create_erase_task: { url: "https://example.com/v.mp4", confirm: true },
  create_enhance_task: { url: "https://example.com/v.mp4", confirm: true },
  get_task: { task_id: "mock-task-0001", kind: "erase" },
  get_credits: {},
  get_balance: {},
  get_upload_url: { file_name: "a.mp4" },
};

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

  const list = await rpc("tools/list", {});
  const tools = list.result?.tools || [];
  const names = tools.map((t) => t.name);
  check("tools/list 9 tools", names.length === 9, names.join(","));
  for (const name of Object.keys(EXPECTED_HINTS)) {
    check(`tools/list has ${name}`, names.includes(name));
  }
  for (const tool of tools) {
    const want = EXPECTED_HINTS[tool.name];
    const got = tool.annotations || {};
    check(
      `annotations ${tool.name}`,
      want && Object.entries(want).every(([k, v]) => got[k] === v),
      JSON.stringify(got)
    );
  }

  for (const [name, args] of Object.entries(CALLS)) {
    const res = await rpc("tools/call", { name, arguments: args });
    const text = res.result?.content?.[0]?.text || "";
    check(`call ${name} (mock)`, res.result?.isError !== true && text.includes("mock"), text.slice(0, 120));
  }

  const noConfirm = await rpc("tools/call", {
    name: "extract_transcript",
    arguments: { url: "https://example.com/v", confirm: false },
  });
  check("paid guard blocks without confirm", noConfirm.result?.isError === true);
} catch (err) {
  console.error("smoke error:", err, stderr);
  failures++;
} finally {
  child.kill();
}
process.exit(failures ? 1 : 0);
