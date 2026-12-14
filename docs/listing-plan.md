# VidTidy MCP 上架计划

授权：2026-12-14 老大「按你的最优方案去执行」。一份通用远程 MCP（mcp.vidtidy.cn/mcp，Streamable HTTP，用户自带 X-API-KEY）多平台复用。

## 前置（全部平台共用）

1. API 文档接口核对 → 填 `src/endpoints.js` 映射 → 真实 Key 联调（低额任务）。
2. 部署 MCP 服务到老大服务器 + mcp.vidtidy.cn DNS + HTTPS；健康检查 /health。
3. 审核材料：隐私政策（vidtidy.cn/privacy 已存在，需补 MCP/API Key 处理说明）、服务条款、失败退分说明、审核演示账号与演示 Key（限额）。
4. 合规口径统一：自有或已获授权视频处理；不宣传去水印搬运。

## 顺序

### 1. WorkBuddy 连接器市场（优先）
- 材料：`workbuddy/` 已备（connector-meta/mcp/token-schema/icon/Skill），auth_mode=token，用户自填 API Key。
- 流程：open.workbuddy.cn 开发者实名（个人可做连接器）→ 提交连接器包 → 审核（安全扫描+AI 审核+人工抽检）→ 发布上架。
- 需老大：开放平台账号实名（身份证/人脸）。

### 2. DeepSeek Harness（DSH）
- 路径：GitHub 公开仓库 + `dsh-plugin` topic + npm 发布（package.json 声明 engines.dsh / dsh.bundle 以官方插件规范为准，发布前核对）。
- 本包已含 stdio 模式，DSH 用户可 npx 本地运行或配置远程 MCP。
- 需老大：GitHub 仓库归属确认（langgoo5249-a11y 下新建 vidtidy-mcp）、npm 账号。

### 3. 扣子 Coze 插件商店
- 路径：扣子编程基于 MCP 服务创建插件（填远程 MCP URL + 鉴权头）→ 试运行 → 发布 → 上架插件商店。
- 需老大：扣子账号登录配合。

### 4. 官方 MCP Registry + 目录
- `server.json` 已备（cn.vidtidy 命名空间）；mcp-publisher login dns 需在 vidtidy.cn 加 TXT 记录（老大 DNS 配合）。
- 之后 Glama / mcp.so 等目录提交远程地址与仓库链接。

### 5. 后续
- Claude Connectors Directory / ChatGPT Apps：通常要求 OAuth，待 API 平台支持 OAuth 后再做。
- MCP Apps 内嵌框选界面：二期。

## 风险与对策

- 审核把「去字幕/去水印」判搬运工具 → 名称描述定位区域擦除与自有授权，Skill 内写明拒绝侵权用途，演示用自有素材。
- AI 误调用扣费 → confirm 计费确认门 + 工具描述明示计费。
- 密钥泄露 → Key 只透传不落盘不打日志；演示 Key 限额可撤销。
- 服务可用性 → /health 监控、限流、上游超时 25 秒内返回。
