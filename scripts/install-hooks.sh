#!/usr/bin/env bash
# 安装仓库级 git 钩子（.githooks → core.hooksPath）
# 新克隆/新任务树跑一次即可；不装则 §4 的提交前拦截不生效。
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

[ -d .githooks ] || { echo "✗ 找不到 .githooks 目录" >&2; exit 1; }
chmod +x .githooks/* 2>/dev/null || true
git config core.hooksPath .githooks
echo "✓ 已启用仓库钩子：core.hooksPath = $(git config core.hooksPath)"
echo "  当前生效的钩子："
ls -1 .githooks | sed 's/^/    - /'
