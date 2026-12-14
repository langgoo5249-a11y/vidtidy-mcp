# 部署到 VidTidy 阿里云同机

老大已定：MCP 服务与 VidTidy 同机部署（2026-12-14）。

## 架构

```
WorkBuddy / DSH / Coze / Cursor
        │  HTTPS + X-API-KEY（用户自己的密钥）
        ▼
mcp.vidtidy.cn（nginx 反代，HTTPS）
        ▼
127.0.0.1:8787  vidtidy-mcp（systemd，低权限用户 vidtidymcp）
        ▼
api.vidtidy.cn（现有 API，扣费走现有钱包）
```

## 步骤

1. **DNS**：给 `mcp.vidtidy.cn` 加 A 记录，指向 VidTidy 服务器公网 IP（与 vidtidy.cn 相同）。
2. **上传源码**到服务器任意目录（如 `/root/vidtidy-mcp`），或由小四九 SSH 直连部署（需老大把小四九公钥加入服务器 `~/.ssh/authorized_keys` 并告知服务器 IP/端口/用户名）。
3. **安装服务**：`sudo bash deploy/install.sh`（需 Node >= 18；装 systemd 服务、健康检查）。
4. **nginx 反代**：把 `deploy/nginx-mcp.vidtidy.cn.conf` 放到 nginx 配置目录，`nginx -t && systemctl reload nginx`。
5. **HTTPS 证书**：`certbot --nginx -d mcp.vidtidy.cn`，或阿里云免费证书。WorkBuddy/Coze 要求远程 MCP 为 HTTPS。
6. **验收**（逐条核对，全过才报老大）：
   - 改 nginx 前先备份现有配置，`nginx -t` 通过再 reload；reload 后确认 vidtidy.cn / api.vidtidy.cn 原站仍可打开，没被新 vhost 影响。
   - `curl https://mcp.vidtidy.cn/health` 返回 `{"ok":true,...}`，且 HTTP 自动跳 HTTPS、证书域名正确。
   - MCP initialize / tools/list 冒烟：应为 7 个工具（parse_video_link、extract_transcript、reverse_prompt、create_erase_task、create_enhance_task、get_task、get_upload_url）。无独立余额查询工具，余额看付费响应里的 `balance`。
   - 计费确认门：付费工具不带 `confirm=true` 调用应被拦截且不扣费。
   - 用限额演示 Key 真实调用一次低额付费工具（如链接解析 0.015 元/次），核对响应 `cost`/`balance` 与参考价一致；再建一个异步任务并用 get_task 查到结果。
   - `systemctl status vidtidy-mcp` 正常、重启后自启；8787 未对公网开放（阿里云安全组只放行 22/80/443 即可）。
7. **回滚**：出问题先 `systemctl stop vidtidy-mcp` 并摘掉 mcp.vidtidy.cn 的 nginx vhost、reload，恢复备份配置；原站不受影响，排查完再重装。

## 安全

- MCP 服务不保存任何用户 API Key，只透传请求头；日志不打印密钥。
- systemd 低权限用户 + ProtectSystem；8787 只监听本机经 nginx 暴露（如需改监听地址同步改 nginx）。
- 限流：每 IP 每分钟 120 次（代码内），大流量时在 nginx/阿里云 WAF 再加一层。
- 更新：重新上传源码后重跑 install.sh 即可（systemctl restart vidtidy-mcp）。
