#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-3000}"
HOST="${HOST:-0.0.0.0}"
LOCAL_URL="http://localhost:${PORT}"
LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
LAN_URL="${LAN_IP:+http://${LAN_IP}:${PORT}}"

# Node's built-in fetch does not read system proxy settings on its own.
# Import standard proxy variables while leaving them untouched when unset.
if [[ -n "${HTTPS_PROXY:-}" || -n "${https_proxy:-}" ]]; then
  export HTTPS_PROXY="${HTTPS_PROXY:-${https_proxy:-}}"
  export https_proxy="${https_proxy:-${HTTPS_PROXY:-}}"
fi
if [[ -n "${HTTP_PROXY:-}" || -n "${http_proxy:-}" ]]; then
  export HTTP_PROXY="${HTTP_PROXY:-${http_proxy:-}}"
  export http_proxy="${http_proxy:-${HTTP_PROXY:-}}"
fi

if curl -fsS --max-time 1 "${LOCAL_URL}/api/health" 2>/dev/null | grep -q '"service":"GithubTrend"'; then
  echo "GithubTrend 已在运行：${LOCAL_URL}"
  [[ -n "${LAN_URL}" ]] && echo "安卓手机访问：${LAN_URL}"
  open "${LOCAL_URL}"
  exit 0
fi

if ! command -v pnpm >/dev/null 2>&1; then
  echo "需要先安装 pnpm：npm install -g pnpm" >&2
  exit 1
fi

if [[ ! -d node_modules ]]; then
  pnpm install
fi

if [[ ! -f .next/BUILD_ID ]] || [[ -n "$(find app components lib next.config.ts -type f -newer .next/BUILD_ID -print -quit)" ]]; then
  pnpm build
fi

pnpm start --hostname "${HOST}" --port "${PORT}" &
SERVER_PID=$!
trap 'kill "${SERVER_PID}" 2>/dev/null || true' INT TERM EXIT

for _ in {1..60}; do
  if curl -fsS --max-time 1 "${LOCAL_URL}/api/health" 2>/dev/null | grep -q '"service":"GithubTrend"'; then
    echo "GithubTrend 已启动：${LOCAL_URL}"
    if [[ -n "${LAN_URL}" ]]; then
      echo "安卓手机访问（需与电脑连接同一 Wi-Fi）：${LAN_URL}"
    else
      echo "未检测到局域网 IP；请确认电脑已连接 Wi-Fi。"
    fi
    open "${LOCAL_URL}"
    wait "${SERVER_PID}"
    exit 0
  fi
  sleep 0.5
done

echo "GithubTrend 启动超时，请运行 pnpm start 查看错误。" >&2
exit 1
