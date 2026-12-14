import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { callUpstream, UpstreamError } from "./upstream.js";
import { ENDPOINTS } from "./endpoints.js";
import { priceNote } from "./prices.js";

const RIGHTS_NOTE =
  "仅处理用户自有或已获授权的视频内容，不得用于去除他人水印搬运等侵权用途。";
const BILLING_NOTE =
  "付费工具：调用会从用户自己的 VidTidy API 钱包扣费（响应含 cost 与 balance），失败自动退回。调用前应先向用户说明费用并取得确认，confirm 必须为 true 才会真正提交。";

function ok(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}
function fail(err) {
  const msg = err instanceof UpstreamError ? err.message : `调用失败：${err.message}`;
  return { content: [{ type: "text", text: msg }], isError: true };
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

function paidTool(server, name, config, apiKey) {
  server.registerTool(name, config, async (args) => {
    const guard = paidGuard(args);
    if (guard) return guard;
    try {
      return ok(await invoke(name, args, apiKey));
    } catch (e) {
      return fail(e);
    }
  });
}

function freeTool(server, name, config, apiKey) {
  server.registerTool(name, config, async (args) => {
    try {
      return ok(await invoke(name, args, apiKey));
    } catch (e) {
      return fail(e);
    }
  });
}

export function buildServer(apiKey) {
  const server = new McpServer({ name: "vidtidy", version: "0.1.0" });

  paidTool(
    server,
    "parse_video_link",
    {
      title: "解析视频链接",
      description: `解析抖音/快手/小红书/B站等 30+ 平台的视频分享链接，同步返回可下载的视频直链。${priceNote("parse_video_link")}${RIGHTS_NOTE}${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频分享链接"),
        source: z
          .enum(["auto", "wechat"])
          .default("auto")
          .describe("链接来源：微信视频号链接选 wechat，其余 auto"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    apiKey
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
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
        `${priceNote("create_erase_task")}异步任务：立即返回 task_id，处理需数分钟，之后用 get_task(kind=erase) 查询，不要重复创建。输入须为视频直链，分享链接请先用 parse_video_link 解析，本地文件先用 get_upload_url 上传。${BILLING_NOTE}`,
      inputSchema: {
        url: z.string().describe("视频直链（fileUrl）"),
        duration_seconds: z.number().optional().describe("视频时长（秒），建议传以便准确计费"),
        confirm: confirmField,
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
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
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: true },
    },
    apiKey
  );

  freeTool(
    server,
    "get_upload_url",
    {
      title: "获取本地文件上传地址",
      description:
        "免费。本地视频文件先调本工具拿到 uploadUrl 与 formFields，按返回的 method（POST multipart，formFields 逐项填入、文件字段名为 file）直传文件，再把返回的 fileUrl 传给 create_erase_task / create_enhance_task。",
      inputSchema: {
        file_name: z.string().describe("文件名，如 video.mp4"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: true },
    },
    apiKey
  );

  return server;
}
