#!/usr/bin/env bash
# 会话任务隔离：为本次任务创建独立的 git worktree
#
# 背景：多个 AI 会话在同一棵工作树上并发改码，会互相覆盖——构建读到
# 对方半成品、部署把对方功能从入口挤掉。标准解法 = 每个任务一棵独立
# 工作树（git worktree），物理隔离，互不可见。
#
# 用法：
#   bash scripts/session-new.sh <任务名> [dev端口]
#   例：bash scripts/session-new.sh fix-bottomnav 4301
#
# 干完后收尾：
#   bash scripts/session-finish.sh <任务名>            # 合并回 master 并清理
#   bash scripts/session-finish.sh <任务名> --abort    # 放弃本次任务
set -euo pipefail

NAME="${1:-}"
PORT="${2:-4300}"
if [ -z "$NAME" ]; then sed -n '2,17p' "${BASH_SOURCE[0]}"; exit 2; fi
echo "$NAME" | grep -qE '^[a-z0-9][a-z0-9-]{1,30}$' || { echo "✗ 任务名只能用小写字母/数字/短横线（如 fix-bottomnav）"; exit 2; }

COMMON="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
MAIN="$(cd "$COMMON/.." && pwd)"
WT="$(dirname "$MAIN")/wb-task-$NAME"
BRANCH="task/$NAME"

WT_W="$(cygpath -m "$WT" 2>/dev/null || echo "$WT")"
git -C "$MAIN" worktree list --porcelain | grep -qi "^worktree $WT_W\$" && { echo "✗ 任务树已存在：$WT"; exit 2; }
git -C "$MAIN" rev-parse --verify -q "refs/heads/$BRANCH" >/dev/null && { echo "✗ 分支已存在：$BRANCH"; exit 2; }

echo "[1/3] 创建任务树 $WT（基于 master）"
git -C "$MAIN" worktree add "$WT" -b "$BRANCH"

echo "[2/3] 安装依赖（约 40–90s）"
(cd "$WT" && npm install --no-audit --no-fund --prefer-offline --loglevel=error)

cat <<EOF

[3/3] ✅ 任务树就绪：$WT

接下来在这个目录里干活（别回主树改代码）：
  cd "$WT"
  npm run dev -- --port $PORT        # 本任务专用端口，不与别的会话撞
  npm run build                      # 构建/验证都在这棵树

收尾（改完 commit 之后）：
  git add <本次改的文件> && git commit -m "session: 一句话说明"
  bash scripts/session-finish.sh $NAME          # 合并回 master，然后部署
  bash scripts/session-finish.sh $NAME --abort  # 不要了，直接丢弃
EOF
