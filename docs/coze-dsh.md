# Coze 与 DeepSeek Harness 上架材料

## 扣子 Coze（插件商店）

- 创建方式：扣子编程 → 资源库 → +资源 → 插件 → 类型选 MCP
- 插件 URL：`https://mcp.vidtidy.cn/mcp`（Streamable HTTP，域名格式）
- 鉴权：请求头 `X-API-KEY`，用户填自己的 VidTidy API Key
- 名称：净影 VidTidy 视频处理
- 简介：解析 30+ 平台视频链接、提取文案、反推提示词、AI 擦除硬字幕/水印、高清修复。处理自有或已获授权的视频，付费调用前确认计费，失败自动退回。
- 试运行用例：get_upload_url（免费）→ parse_video_link（演示链接）→ extract_transcript → get_task
- 发布后上架扣子插件商店（与企业商店二选一）；需老大扣子账号登录配合。

## DeepSeek Harness（DSH 插件生态）

- 仓库：GitHub 公开仓库 `vidtidy-mcp`，加 topic `dsh-plugin`，写好简介（中英双语，含安装配置片段 examples/mcp-config.json）
- npm：发布 `vidtidy-mcp` 包（bin 已配，`npx -y vidtidy-mcp --stdio` 本地运行；package.json 含 dsh-plugin keyword 与 mcpName）
- 发布前核对 DSH 官方插件规范（engines.dsh / dsh.bundle 字段以发布时规范为准）
- 收录：满足公开仓库+topic+简介+可安装后进入每日自动审核队列，也可 PR 自荐
- 需老大：GitHub 仓库归属确认、npm 账号登录发布

## 官方 MCP Registry / 目录

- server.json 已备（cn.vidtidy/vidtidy-mcp）；`mcp-publisher login dns --domain vidtidy.cn` 需加 DNS TXT 记录（老大配合）
- 发布后 Glama 等目录自动同步；mcp.so 手动提交仓库链接
