#!/usr/bin/env bash
# 在 VidTidy 阿里云服务器上安装/更新 MCP 服务。用法：sudo bash install.sh [源码目录]
set -euo pipefail
SRC="${1:-$(cd "$(dirname "$0")/.." && pwd)}"
DEST=/opt/vidtidy-mcp

command -v node >/dev/null || { echo "未找到 node，请先安装 Node.js >= 18"; exit 1; }
NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
[ "$NODE_MAJOR" -ge 18 ] || { echo "Node 版本过低：$(node -v)，需要 >= 18"; exit 1; }

id vidtidymcp >/dev/null 2>&1 || useradd --system --no-create-home --shell /usr/sbin/nologin vidtidymcp

mkdir -p "$DEST"
cp -r "$SRC/src" "$SRC/package.json" "$SRC/package-lock.json" "$DEST/"
cd "$DEST"
npm ci --omit=dev
chown -R vidtidymcp:vidtidymcp "$DEST"

# systemd 服务里写死 /usr/bin/node 在 nvm/手动安装的机器上会起不来，替换成实际 node 路径
NODE_BIN="$(command -v node)"
sed "s|^ExecStart=/usr/bin/node|ExecStart=$NODE_BIN|" "$SRC/deploy/vidtidy-mcp.service" > /etc/systemd/system/vidtidy-mcp.service
systemctl daemon-reload
systemctl enable --now vidtidy-mcp
sleep 1
curl -fsS http://127.0.0.1:8787/health && echo
echo "MCP 服务已启动。下一步：配置 nginx 反代 mcp.vidtidy.cn 并申请 HTTPS 证书（见 deploy/DEPLOY.md）。"
