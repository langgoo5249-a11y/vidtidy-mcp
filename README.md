# 净影 VidTidy MCP Server

[![mcptry status & score](https://mcptry.com/badge/cn.vidtidy/vidtidy-mcp.svg)](https://mcptry.com/servers/cn.vidtidy/vidtidy-mcp)
[![M8ven Score](https://m8ven.ai/badge/mcp/langgoo5249-a11y-vidtidy-mcp-3vedjv?v=80bbfbc0f66c2727c7af99cd2b0ffaf9)](https://m8ven.ai/mcp/langgoo5249-a11y-vidtidy-mcp-3vedjv?s=readme)
[![Listed in Awesome MCP Servers](https://sagargupta.online/awesome-mcp-servers/badge.svg)](https://github.com/Sagargupta16/awesome-mcp-servers)

把 [vidtidy.cn](https://vidtidy.cn) 的 AI 视频处理能力以 MCP（Model Context Protocol）形式提供给 WorkBuddy、DeepSeek Harness、扣子 Coze、Cursor、Claude Code 等 AI 工具调用。

仅处理用户自有或已获授权的视频内容，不得用于去除他人水印搬运等侵权用途。

## 工具

| 工具 | 用途 | 计费 |
| --- | --- | --- |
| `parse_video_link` | 解析 30+ 平台分享链接，返回视频直链 | 付费 |
| `extract_transcript` | 提取视频语音文案/字幕文本 | 付费 |
| `reverse_prompt` | 反推 AI 视频生成提示词 | 付费 |
| `create_erase_task` | 创建字幕/区域擦除异步任务 | 付费 |
| `create_enhance_task` | 创建高清修复异步任务 | 付费 |
| `get_task` | 查询异步任务状态与结果链接 | 免费 |
| `get_credits` | 查询积分/余额 | 免费 |
| `get_balance` | 查询账户余额（与 get_credits 同接口别名） | 免费 |
| `get_upload_url` | 获取本地文件预签名上传地址 | 免费 |

参考价格（文档核对 2026-12-14，实际扣费以服务端 cost 为准；调价只改 src/prices.js 并重启）：解析 0.015 元/次、文案 0.15 元/次、擦除 0.45 元/分钟、修复 0.36 元/分钟；余额也可经 get_credits / get_balance 查询。

付费工具带计费确认门：必须先向用户说明费用、取得同意后传 `confirm=true` 才会提交扣费；任务失败自动退回。

## 远程使用（推荐）

在支持远程 MCP 的客户端中添加：

```json
{
  "mcpServers": {
    "vidtidy": {
      "type": "streamableHttp",
      "url": "https://mcp.vidtidy.cn/mcp",
      "headers": { "X-API-KEY": "你的 VidTidy API Key" }
    }
  }
}
```

API Key 在 vidtidy.cn 注册后于 API 开放平台创建，费用从该密钥对应的 API 钱包扣除。

## 本地运行（stdio / 自托管）

```bash
npm install
VIDTIDY_API_KEY=你的密钥 node src/index.js --stdio   # stdio 模式
PORT=8787 node src/index.js                          # HTTP 模式，POST /mcp
```

环境变量：`VIDTIDY_API_BASE`（默认 `https://api.vidtidy.cn`）、`VIDTIDY_TIMEOUT_MS`、`VIDTIDY_MOCK=1`（本地联调，不调用真实接口）。

## 开发

```bash
npm test   # mock 上游冒烟测试
```

接口映射在 `src/endpoints.js`，以 VidTidy 开发者文档为准。

## 上架材料

- `workbuddy/`：WorkBuddy 连接器包（connector-meta.json + mcp.json + token-schema.json + icon + Skill）
- `server.json`：官方 MCP Registry 提交文件（命名空间 cn.vidtidy，DNS 验证）
- `docs/listing-plan.md`：各平台上架顺序与审核要点

## 教程与文档

- [MCP 接入页（复制指令给 AI 自动配置）](https://api.vidtidy.cn/mcp)
- [MCP 视频处理服务器接入指南](https://api.vidtidy.cn/guide/mcp-video-tools)
- [视频去水印 API 怎么选](https://api.vidtidy.cn/guide/video-watermark-api)
- [抖音去字幕接口教程](https://api.vidtidy.cn/guide/douyin-subtitle-api)
- [API 文档中心](https://api.vidtidy.cn/doc) · [定价](https://api.vidtidy.cn/pricing)
