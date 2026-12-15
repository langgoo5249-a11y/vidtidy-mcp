# Coze 与 DeepSeek Harness 上架材料

## 扣子 Coze（2026-12-14 实测修正：暂不上架商店）

- **关键发现（2026-12-14 在老大账号实测）**：扣子 MCP 插件是整个插件共用一把固定 Key，没有「每个用户填自己的 Key」模式。上架商店后所有调用都扣插件主的 Key，与 VidTidy 用户自带 Key 计费模式冲突，有被刷爆风险。**未创建、未提交，等老大定方向。**
- 两条路（已报老大，待选）：
  1. 跳过商店，发「自建接入教程」：扣子用户自己建 MCP 插件填自己的 Key，引流到 vidtidy.cn 注册充值（教程草稿见下）。
  2. 二期 OAuth：VidTidy 加 OAuth 授权后扣子用户扣自己账户，才能正经上架；WorkBuddy/Claude/ChatGPT 目录同样受益。
- 名称：净影 VidTidy 视频处理
- 简介：解析 30+ 平台视频链接、提取文案、反推提示词、AI 擦除硬字幕/水印、高清修复。处理自有或已获授权的视频，付费调用前确认计费，失败自动退回。

### 自建接入教程草稿（老大选路线 1 时直接发布）

标题：在扣子里接入净影 VidTidy：视频文案提取 / 反推提示词 / 高清修复

1. 到 vidtidy.cn 注册，在 API 开放平台创建 API Key 并充值（新用户有试用额度，实际以平台为准）。
2. 扣子编程 → 资源库 → +资源 → 插件 → 类型选 MCP。
3. 插件 URL 填 `https://mcp.vidtidy.cn/mcp`（Streamable HTTP）。
4. 鉴权请求头加 `X-API-KEY`，值填你自己的 VidTidy API Key。注意：这把 Key 只填在你自己创建的插件里，不要把带 Key 的插件发布到商店给别人用，否则别人调用扣的是你的钱。
5. 保存后试运行：先调免费的 `get_upload_url` 验证连通，再用自己的视频链接调 `parse_video_link` / `extract_transcript`，异步任务用 `get_task` 查结果。
6. 付费工具会先说明费用、需确认后才扣费；任务失败自动退回。仅处理自有或已获授权的视频。

## DeepSeek Harness（DSH 插件生态）

- 仓库：GitHub 公开仓库 `vidtidy-mcp`，加 topic `dsh-plugin`，写好简介（中英双语，含安装配置片段 examples/mcp-config.json）
- npm：发布 `vidtidy-mcp` 包（bin 已配，`npx -y vidtidy-mcp --stdio` 本地运行；package.json 含 dsh-plugin keyword 与 mcpName）
- 发布前核对 DSH 官方插件规范（engines.dsh / dsh.bundle 字段以发布时规范为准）
- 收录：满足公开仓库+topic+简介+可安装后进入每日自动审核队列，也可 PR 自荐
- 需老大：GitHub 仓库归属确认、npm 账号登录发布

## 官方 MCP Registry / 目录

- server.json 已备（cn.vidtidy/vidtidy-mcp）；`mcp-publisher login dns --domain vidtidy.cn` 需加 DNS TXT 记录（老大配合）
- 发布后 Glama 等目录自动同步；mcp.so 手动提交仓库链接
