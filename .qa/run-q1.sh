#!/usr/bin/env bash
# Q1 环境 rAF 天花板实测：默认 flag vs 解除帧率限制 flag
# 起 preview + Edge + 跑两轮探针，全部在同一次 Bash 调用内完成（进程 2 分钟回收约束）
set -u
export PATH="/c/Users/wb-third/.workbuddy/binaries/PortableGit/versions/1.2.0/usr/bin:/c/Users/wb-third/.workbuddy/binaries/PortableGit/versions/1.2.0/bin:/usr/bin:/bin:/c/Windows/System32:/c/Windows:."
cd "C:/Users/Public/WBShared/流动餐车-UrbanRadar-3210基准版/项目主线"
NODE="C:/Users/wb-third/.workbuddy/binaries/node/versions/22.22.2-3/node.exe"
EDGE="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
export NO_PROXY='*' no_proxy='*'
DUR="${DURATION_MS:-8000}"

COMMON_FLAGS="--headless=new --remote-debugging-port=9223 \
  --disable-background-timer-throttling --disable-backgrounding-occluded-windows \
  --disable-renderer-backgrounding --disable-features=CalculateNativeWinOcclusion \
  --no-first-run --no-default-browser-check --disable-extensions \
  --window-size=1440,900"

start_server() {
  "$NODE" node_modules/vite/bin/vite.js preview --port 3000 --strictPort >/tmp/qa-preview.log 2>&1 &
  VPID=$!
  for i in $(seq 1 40); do
    curl -s --noproxy '*' -o /dev/null "http://127.0.0.1:3000/" && break
    sleep 0.5
  done
}

wait_cdp() {
  for i in $(seq 1 40); do
    curl -s --noproxy '*' "http://127.0.0.1:9223/json/version" >/dev/null 2>&1 && return 0
    sleep 0.5
  done
  return 1
}

cleanup() {
  [ -n "${EPID:-}" ] && kill "$EPID" 2>/dev/null
  [ -n "${VPID:-}" ] && kill "$VPID" 2>/dev/null
  taskkill //F //IM msedge.exe //T >/dev/null 2>&1
  sleep 1
  [ -n "${PROFILE:-}" ] && rm -rf "$PROFILE" 2>/dev/null
  return 0
}

run_round() {
  local tag="$1"; shift
  local extra="$*"
  PROFILE="/c/Users/wb-third/.workbuddy/tmp/qa-$tag-$$"
  mkdir -p "$PROFILE"
  # shellcheck disable=SC2086
  "$EDGE" $COMMON_FLAGS $extra --user-data-dir="$PROFILE" "http://127.0.0.1:3000/" >/tmp/qa-edge-$tag.log 2>&1 &
  EPID=$!
  if ! wait_cdp; then echo "CDP 未就绪 ($tag)"; cleanup; return 1; fi
  echo "### 浏览器 flag: $tag  (extra='$extra')"
  APP_URL="http://127.0.0.1:3000/" CDP_PORT=9223 DURATION_MS="$DUR" \
    "$NODE" .qa/qa-ceiling.mjs "$tag" 2>&1 | grep -v '^ ' | grep -v '^{' | grep -v '^}$'
  cleanup
  EPID=""; PROFILE=""
}

start_server
echo "preview 127.0.0.1:3000 => $(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/)"

run_round DEFAULT
run_round NOVSYNC "--disable-gpu-vsync --disable-frame-rate-limit"

cleanup
echo "=== done ==="
