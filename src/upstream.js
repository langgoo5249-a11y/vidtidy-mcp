// VidTidy 上游 API 调用层。API Key 只透传，不落盘、不打日志。
const API_BASE = (process.env.VIDTIDY_API_BASE || "https://api.vidtidy.cn").replace(/\/$/, "");
const MOCK = process.env.VIDTIDY_MOCK === "1";
const TIMEOUT_MS = Number(process.env.VIDTIDY_TIMEOUT_MS || 25000);

// 异步创建接口的 data 形态不统一：可能是字符串任务 ID，
// 也可能是 {taskId/id, cost, balance}。统一成 {task_id, cost, balance, ...}。
function normalize(data) {
  if (typeof data === "string") return { task_id: data };
  if (data && typeof data === "object") {
    const out = { ...data };
    // upload-sign 返回相对路径 /s3/...，补成绝对地址方便外部客户端直传
    for (const k of ["uploadUrl", "fileUrl"]) {
      if (typeof out[k] === "string" && out[k].startsWith("/")) out[k] = API_BASE + out[k];
    }
    const { taskId, id, ...rest } = out;
    const task_id = taskId ?? id;
    return task_id !== undefined ? { task_id, ...rest } : out;
  }
  return data;
}

export class UpstreamError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export async function callUpstream({ method = "POST", path, body, query, apiKey }) {
  if (!apiKey) {
    throw new UpstreamError(
      "缺少 VidTidy API Key。请先在 https://vidtidy.cn 注册并在 API 开放平台创建密钥，再在连接器配置中填入。",
      401
    );
  }
  if (MOCK) {
    return {
      mock: true,
      method,
      path,
      echo: body ?? query ?? {},
      task_id: "mock-task-0001",
      status: "processing",
      balance: 100,
      note: "VIDTIDY_MOCK=1 本地联调返回，未调用真实接口、未扣费。",
    };
  }
  const url = new URL(API_BASE + path);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
      signal: controller.signal,
      redirect: "error",
    });
    const text = await res.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text.slice(0, 2000) };
    }
    if (!res.ok) {
      const msg =
        data?.message || data?.msg || data?.error || `VidTidy API 返回 HTTP ${res.status}`;
      throw new UpstreamError(String(msg), res.status);
    }
    // 响应信封 {code, msg, data}：code=0 成功（upload-sign 实测 code="SUCCESS"），其余为业务错误
    if (data && typeof data === "object" && "code" in data) {
      const okCode = data.code === 0 || data.code === "0" || data.code === "SUCCESS" || data.code === 200;
      if (!okCode) {
        throw new UpstreamError(String(data.msg || `VidTidy API 业务错误 code=${data.code}`), res.status);
      }
      return normalize(data.data);
    }
    return data;
  } catch (err) {
    if (err instanceof UpstreamError) throw err;
    if (err.name === "AbortError") {
      throw new UpstreamError("VidTidy API 响应超时，请稍后重试；若已创建任务，用任务 ID 查询结果。", 504);
    }
    throw new UpstreamError(`无法连接 VidTidy API：${err.message}`, 502);
  } finally {
    clearTimeout(timer);
  }
}
