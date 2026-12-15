// 工具 -> VidTidy API 接口映射。
// 来源：2026-12-14 核对 https://api.vidtidy.cn/doc（26 个接口）。
// 注意：parse-count / asr-count 已停售，不封装；无独立余额查询接口；
// eraser 无区域坐标参数（服务端自动识别）；异步创建响应 data 可能是
// 字符串任务 ID 或 {taskId/id, cost, balance} 对象，upstream 层做归一化。
export const ENDPOINTS = {
  // GET 同步，0.015 元/次；视频号链接走 wechat 接口
  parse_video_link: {
    method: "GET",
    path: (a) => (a.source === "wechat" ? "/api/v1/wechat-parse" : "/api/v1/parse"),
    build: (a) => ({ url: a.url }),
  },
  // POST 异步，0.15 元/次，最长 20 分钟；结果用 get_task(kind=transcript) 查
  extract_transcript: {
    method: "POST",
    path: "/api/v1/transcribe",
    build: (a) => ({ videoUrl: a.url, needSrt: a.need_srt }),
  },
  // POST 异步，按分钟计时；结果用 get_task(kind=infer) 查
  reverse_prompt: {
    method: "POST",
    path: "/api/v1/infer",
    build: (a) => ({ videoUrl: a.url, duration: a.duration_seconds }),
  },
  // POST 异步，0.45 元/分钟（整分钟取整，最长 10 分钟）；无区域参数
  create_erase_task: {
    method: "POST",
    path: "/api/v1/eraser",
    build: (a) => ({ fileUrl: a.url, duration: a.duration_seconds }),
  },
  // POST 异步，0.36 元/分钟（整分钟取整，最长 10 分钟）
  create_enhance_task: {
    method: "POST",
    path: "/api/v1/enhance",
    build: (a) => ({ fileUrl: a.url, duration: a.duration_seconds }),
  },
  // GET 免费，按 kind 路由到各状态接口
  get_task: {
    method: "GET",
    path: (a) =>
      ({
        erase: "/api/v1/task/status",
        enhance: "/api/v1/task/status",
        transcript: "/api/v1/transcribe/status",
        infer: "/api/v1/infer/status",
      })[a.kind] || "/api/v1/task/status",
    build: (a) => ({ taskId: a.task_id }),
  },
  // GET 免费，本地文件直传对象存储的预签名地址
  get_credits: {
    method: "GET",
    path: "/api/v1/balance",
    build: () => ({}),
  },
  get_balance: {
    method: "GET",
    path: "/api/v1/balance",
    build: () => ({}),
  },
  get_upload_url: {
    method: "GET",
    path: "/api/v1/upload-sign",
    build: (a) => ({ fileName: a.file_name }),
  },
};
