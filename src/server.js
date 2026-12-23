import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { callUpstream, UpstreamError } from "./upstream.js";
import { ENDPOINTS } from "./endpoints.js";
import { priceNote } from "./prices.js";
import { extractUrl, linkVariants } from "./link.js";

const RIGHTS_NOTE =
  "仅处理用户自有或已获授权的视频内容，不得用于去除他人水印搬运等侵权用途。";
const BILLING_NOTE =
  "付费工具：调用会从用户自己的 VidTidy API 钱包扣费（响应含 cost 与 balance），失败自动退回。调用前应先向用户说明费用并取得确认，confirm 必须为 true 才会真正提交。";

function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

// 结构化错误：区分类型 + 给出可执行的恢复建议，避免只回一句「解析失败」
// 让 agent 无从判断下一步（2026-12-14 WorkBuddy 质量检测主要扣分项）。
function classifyError(err) {
  const msg = String(err?.message || err || "");
  const status = err instanceof UpstreamError ? err.status : undefined;
  if (status === 401 || /密钥|api.?key|unauthorized|invalid.*key/i.test(msg))
    return { error_type: "invalid_api_key", suggestion: "API Key 无效或未填写：请用户到 https://vidtidy.cn API 开放平台确认密钥，并在连接器配置中重新填入。" };
  if (status === 402 || /余额|insufficient/i.test(msg))
    return { error_type: "insufficient_balance", suggestion: "VidTidy 钱包余额不足：请用户到 https://vidtidy.cn 充值后再试，本次未扣费。" };
  if (status === 429 || /限流|rate/i.test(msg))
    return { error_type: "rate_limited", suggestion: "请求过于频繁：等待 30~60 秒后重试，不要连续重复调用。" };
  if (status === 504 || /超时|timeout/i.test(msg))
    return { error_type: "upstream_timeout", suggestion: "上游响应超时：稍后重试一次；若是异步任务，用已返回的 task_id 查询，不要重复创建。" };
  if (/解析失败|parse/i.test(msg))
    return {
      error_type: "parse_failed",
      suggestion:
        "链接解析失败。可能原因：作品已删除/设为私密、链接类型不支持（如主页/搜索页/直播间）、平台临时风控。" +
        "恢复建议：1) 让用户在原 App 里点「分享 → 复制链接」，把完整分享文案原样传入重试；" +
        "2) 确认链接指向单个公开视频作品，而非主页或合集；3) 若仍失败，等待几分钟再试，或换一条链接验证。",
    };
  return { error_type: "upstream_error", suggestion: "上游服务返回错误：可稍后重试；若持续失败，请用户检查链接有效性与 API Key 状态。" };
}

function fail(err, extra = {}) {
  const msg = err instanceof UpstreamError ? err.message : `调用失败：${err.message}`;
  const body = { success: false, error: msg, ...classifyError(err), ...extra };
  return { content: [{ type: "text", text: JSON.stringify(body, null, 2) }], isError: true };
}

async function invoke(toolName, args, apiKey) {
  const ep = ENDPOINTS[toolName];
  if (!ep && process.env.VIDTIDY_MOCK !== "1") {
    throw new UpstreamError(`工具 ${toolName} 的上游接口映射尚未配置，暂不可用。`, 501);
  }
  const { confirm, ...rest } = args;
  const spec = ep || { method: "POST", path: `/mock/${toolName}` };
  const rawPath = typeof spec.path === "function" ? spec.path(rest) : spec.path;
  const payload = spec.build ? spec.build(rest) : rest;
  // 去掉 undefined，避免把空参数发给上游
  for (const k of Object.keys(payload)) if (payload[k] === undefined) delete payload[k];
  return callUpstream({
    method: spec.method || "POST",
    path: rawPath,
    body: spec.method === "GET" ? undefined : payload,
    query: spec.method === "GET" ? payload : undefined,
    apiKey,
  });
}

const confirmField = z
  .boolean()
  .describe("计费确认：必须先向用户说明费用并取得同意后设为 true，否则不提交、不扣费。");

function paidGuard(args) {
  if (args.confirm !== true) {
    return {
      content: [
        {
          type: "text",
          text: "尚未提交：这是付费操作。请先向用户说明费用（失败自动退回），用户确认后再以 confirm=true 重新调用。",
        },
      ],
      isError: true,
    };
  }
  return null;
}

function paidTool(server, name, config, apiKey, handler) {
  server.registerTool(name, config, async (args) => {
    const guard = paidGuard(args);
    if (guard) return guard;
    try {
      // 分享文案整段传入时先抠出链接，避免上游直接解析失败
      const cleaned = args.url ? { ...args, url: extractUrl(args.url) } : args;
      return ok(handler ? await handler(cleaned, apiKey) : await invoke(name, cleaned, apiKey));
    } catch (e) {
      return fail(e, e.triedUrls ? { tried_urls: e.triedUrls } : {});
    }
  });
}

// 解析成功结果归一化：把直链/标题/作者等关键字段提到顶层，方便模型直接交付
function normalizeParse(data, inputUrl) {
  if (!data || typeof data !== "object") return { success: true, input_url: inputUrl, result: data };
  const pick = (...keys) => keys.map((k) => data[k]).find((v) => v !== undefined && v !== null && v !== "");
  const videoUrl = pick("video_url", "videoUrl", "url", "play_url", "playUrl", "download_url", "downloadUrl", "direct_url");
  return {
    success: true,
    input_url: inputUrl,
    title: pick("title", "desc", "description"),
    author: pick("author", "author_name", "authorName", "nickname", "user_name", "author_name_cn"),
    video_url: videoUrl,
    cover_url: pick("cover", "cover_url", "coverUrl", "thumbnail", "pic", "photo"),
    duration_seconds: pick("duration", "duration_seconds"),
    platform: pick("platform", "source"),
    cost: data.cost,
    balance: data.balance,
    note: videoUrl
      ? "video_url 为可下载的视频直链（可能有时效，请及时下载保存）；仅限用户自有或已获授权内容使用。"
      : "上游已返回结果但未识别到直链字段，完整数据见 raw。",
    raw: data,
  };
}

// parse_video_link 专用：提取链接 → 短链展开 → 多形态依次重试。
// 失败自动退回（上游规则），重试不会重复扣费；全部失败才返回结构化错误。
async function parseWithRetry(args, apiKey) {
  const variants = await linkVariants(args.url);
  const tried = [];
  let lastErr;
  for (const url of variants) {
    tried.push(url);
    try {
      const data = await invoke("parse_video_link", { ...args, url }, apiKey);
      return normalizeParse(data, url);
    } catch (e) {
      lastErr = e;
      // 密钥/余额类错误重试无意义，立即返回
      const t = classifyError(e).error_type;
      if (t === "invalid_api_key" || t === "insufficient_balance") break;
    }
  }
  const err = lastErr || new UpstreamError("解析失败", 500);
  err.triedUrls = tried;
  throw err;
}

function freeTool(server, name, config, apiKey, handler) {
  server.registerTool(name, config, async (args) => {
    try {
      return ok(handler ? await handler(args, apiKey) : await invoke(name, args, apiKey));
    } catch (e) {
      return fail(e);
    }
  });
}

export function buildServer(apiKey) {
  const server = new McpServer({ name: "vidtidy", version: "0.3.0" });

  paidTool(
    server,
    "parse_video_link",
    {
      title: "解析视频链接",
      description: `解析抖音/快手/小红书/B站等 30+ 平台的视频分享链接，同步返回视频直链、标题与作者。url 可直接传整段分享文案（含口令），服务端会自动提取链接、展开短链并多形态重试；失败时返回结构化错误与恢复建议。${priceNote("parse_video_link")}${RIGHTS_NOTE}${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频分享链接，或整段分享文案（自动提取其中链接）"),
        source: z
          .enum(["auto", "wechat"])
          .default("auto")
          .describe("链接来源：微信视频号链接选 wechat，其余 auto"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey,
    parseWithRetry
  );

  paidTool(
    server,
    "extract_transcript",
    {
      title: "提取视频文案",
      description: `提取视频语音文案/字幕文本，适合整理采访、课程、口播。${priceNote("extract_transcript")}最长 20 分钟。异步任务：返回 task_id 后用 get_task(kind=transcript) 查询，完成后含 content 文案。${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频链接（分享链接或直链）"),
        need_srt: z.boolean().optional().describe("是否同时返回 SRT 字幕"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey
  );

  paidTool(
    server,
    "reverse_prompt",
    {
      title: "反推视频提示词",
      description: `分析视频画面与内容，反推可用于 AI 视频生成的提示词。${priceNote("reverse_prompt")}异步任务：返回 task_id 后用 get_task(kind=infer) 查询。${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频链接（分享链接或直链）"),
        duration_seconds: z.number().optional().describe("视频时长（秒），建议传以便准确计费"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey
  );

  paidTool(
    server,
    "create_erase_task",
    {
      title: "创建字幕/区域擦除任务",
      description:
        `对自有或已获授权视频做 AI 消除：自动识别并擦除硬字幕、水印、贴纸等，像素级补绘不模糊。` +
        `用户指定位置时传 region_hint（如底部字幕 bottom_subtitles、右上角水印 top_right_watermark），或用 region 传归一化坐标框 {x,y,w,h}（0~1）；服务端全屏自动检测擦除，区域参数用于标注目标位置。` +
        `${priceNote("create_erase_task")}异步任务：立即返回 task_id，处理需数分钟，之后用 get_task(kind=erase) 查询，不要重复创建。输入须为视频直链，分享链接请先用 parse_video_link 解析，本地文件先用 get_upload_url 上传。${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频直链（fileUrl）"),
        duration_seconds: z.number().optional().describe("视频时长（秒），建议传以便准确计费"),
        region_hint: z
          .enum(["auto", "bottom_subtitles", "top_right_watermark", "top_left_logo", "bottom_right_watermark", "center_text"])
          .optional()
          .describe("擦除目标位置：底部字幕/右上角水印/左上角台标/右下角水印/画面中部文字；不传为 auto 全屏自动检测"),
        region: z
          .object({
            x: z.number().min(0).max(1),
            y: z.number().min(0).max(1),
            w: z.number().min(0).max(1),
            h: z.number().min(0).max(1),
          })
          .optional()
          .describe("自定义擦除区域归一化坐标（左上角 x,y 与宽高 w,h，均 0~1）"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey
  );

  paidTool(
    server,
    "create_enhance_task",
    {
      title: "创建高清修复任务",
      description:
        `对自有或已获授权视频做 AI 画质修复/高清增强。${priceNote("create_enhance_task")}` +
        `异步任务：立即返回 task_id，之后用 get_task(kind=enhance) 查询。输入须为视频直链，分享链接先解析、本地文件先上传。${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频直链（fileUrl）"),
        duration_seconds: z.number().optional().describe("视频时长（秒），建议传以便准确计费"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey
  );

  freeTool(
    server,
    "get_task",
    {
      title: "查询任务结果",
      description:
        "按 task_id 查询异步任务状态，免费。kind 须与创建工具对应：erase/enhance/transcript/infer。完成时返回结果（视频直链/文案/提示词），建议间隔 5~10 秒轮询。",
      inputSchema: {
        task_id: z.string().describe("创建任务时返回的 task_id"),
        kind: z
          .enum(["erase", "enhance", "transcript", "infer"])
          .describe("任务类型，与创建工具对应"),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    apiKey
  );

  freeTool(
    server,
    "get_credits",
    {
      title: "查询积分/余额",
      description:
        "免费。查询当前 API Key 所属账户的可用余额与积分（元）。返回 success 与 balance 字段；付费工具调用前先查，余额不足时提示用户充值。",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    apiKey
  );

  freeTool(
    server,
    "get_balance",
    {
      title: "查询账户余额",
      description:
        "免费。查询当前 API Key 所属账户的可用余额（元）。付费工具调用前先查余额：余额不足时不要反复重试付费调用，应提示用户到 https://api.vidtidy.cn 充值后再继续。",
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    apiKey
  );

  freeTool(
    server,
    "get_upload_url",
    {
      title: "获取本地文件上传地址",
      description:
        "免费。本地视频文件先调本工具拿到 uploadUrl 与 formFields，按 POST multipart 直传文件（formFields 逐项填入、文件字段名为 file），再把返回的 fileUrl 传给 create_erase_task / create_enhance_task。文件直传存储，不经服务器，几百 MB 也可以。",
      inputSchema: {
        file_name: z.string().describe("文件名，如 video.mp4"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    apiKey
  );

  return server;
}
