#!/bin/zsh
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-3000}"
URL="http://localhost:${PORT}"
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

if curl -fsS --max-time 1 "${URL}/api/health" 2>/dev/null | grep -q '"service":"GithubTrend"'; then
  open "${URL}"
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

pnpm start --hostname 127.0.0.1 --port "${PORT}" &
SERVER_PID=$!
trap 'kill "${SERVER_PID}" 2>/dev/null || true' INT TERM EXIT

for _ in {1..60}; do
  if curl -fsS --max-time 1 "${URL}/api/health" 2>/dev/null | grep -q '"service":"GithubTrend"'; then
    open "${URL}"
    wait "${SERVER_PID}"
    exit 0
  fi
  sleep 0.5
done

echo "GithubTrend 启动超时，请运行 pnpm start 查看错误。" >&2
exit 1
