// 上游信封归一化测试：本地 stub 模拟 api.vidtidy.cn 两种 data 形态与业务错误。
import http from "node:http";

const stub = http.createServer((req, res) => {
  res.setHeader("Content-Type", "application/json");
  if (req.headers["x-api-key"] !== "k") {
    res.statusCode = 401;
    return res.end(JSON.stringify({ code: 401, msg: "密钥无效", data: null }));
  }
  if (req.url.startsWith("/api/v1/eraser")) {
    return res.end(JSON.stringify({ code: 0, msg: "ok", data: "task-string-1" }));
  }
  if (req.url.startsWith("/api/v1/hd")) {
    return res.end(
      JSON.stringify({ code: 0, msg: "ok", data: { taskId: "task-obj-2", cost: "0.3600", balance: "9.6400" } })
    );
  }
  if (req.url.startsWith("/api/v1/parse")) {
    return res.end(
      JSON.stringify({ code: 0, msg: "ok", data: { url: "https://cdn.example/v.mp4", cost: "0.0150", balance: "9.9850" } })
    );
  }
  res.end(JSON.stringify({ code: -1, msg: "业务失败示例", data: null }));
});
await new Promise((r) => stub.listen(0, "127.0.0.1", r));
process.env.VIDTIDY_API_BASE = `http://127.0.0.1:${stub.address().port}`;
const { callUpstream } = await import("../src/upstream.js");

let failures = 0;
const check = (name, cond, extra = "") => {
  console.log(`${cond ? "PASS" : "FAIL"} ${name} ${extra}`);
  if (!cond) failures++;
};

const a = await callUpstream({ method: "POST", path: "/api/v1/eraser", body: {}, apiKey: "k" });
check("data string -> task_id", a.task_id === "task-string-1", JSON.stringify(a));
const b = await callUpstream({ method: "POST", path: "/api/v1/hd", body: {}, apiKey: "k" });
check("data object -> task_id+cost+balance", b.task_id === "task-obj-2" && b.cost === "0.3600" && b.balance === "9.6400");
const c = await callUpstream({ method: "GET", path: "/api/v1/parse", query: { url: "https://x" }, apiKey: "k" });
check("parse envelope unwrap", c.url.includes("cdn.example"));
try {
  await callUpstream({ method: "GET", path: "/api/v1/unknown", apiKey: "k" });
  check("business error throws", false);
} catch (e) {
  check("business error throws", e.message.includes("业务失败"));
}
try {
  await callUpstream({ method: "GET", path: "/api/v1/parse", apiKey: "bad" });
  check("401 throws", false);
} catch (e) {
  check("401 throws", e.status === 401);
}
stub.close();
process.exit(failures ? 1 : 0);
