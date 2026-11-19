#!/usr/bin/env bash
# 收尾任务树：合并回 master（或放弃），清理 worktree 与分支
#
# 用法：
#   bash scripts/session-finish.sh <任务名>            # 合并回 master 并清理
#   bash scripts/session-finish.sh <任务名> --abort    # 放弃本次任务
set -euo pipefail

NAME="${1:-}"
MODE="${2:-merge}"
if [ -z "$NAME" ]; then sed -n '2,6p' "${BASH_SOURCE[0]}"; exit 2; fi

COMMON="$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)"
MAIN="$(cd "$COMMON/.." && pwd)"
WT="$(dirname "$MAIN")/wb-task-$NAME"
BRANCH="task/$NAME"

WT_W="$(cygpath -m "$WT" 2>/dev/null || echo "$WT")"
git -C "$MAIN" worktree list --porcelain | grep -qi "^worktree $WT_W\$" || { echo "✗ 找不到任务树：$WT（可能已清理）"; exit 2; }

if [ "$MODE" = "--abort" ]; then
  echo "放弃任务 $NAME（丢弃分支与目录）"
  git -C "$MAIN" worktree remove --force "$WT"
  git -C "$MAIN" branch -D "$BRANCH"
  echo "✅ 已清理"
  exit 0
fi

# 收尾前任务树必须干净：不把半成品合并回主线
DIRTY="$(git -C "$WT" status --porcelain | wc -l | tr -d ' ')"
if [ "$DIRTY" != "0" ]; then
  git -C "$WT" status --short | head -10
  echo "✗ 任务树还有 $DIRTY 个未提交改动 —— 先 commit，或用 --abort 放弃"
  exit 1
fi

CUR="$(git -C "$MAIN" branch --show-current)"
[ "$CUR" = "master" ] || { echo "✗ 主树当前在 $CUR 分支，需要 master 才能合并"; exit 1; }

echo "[1/3] 合并 $BRANCH → master"
git -C "$MAIN" merge "$BRANCH" -m "merge: task/$NAME"

echo "[2/3] 清理任务树与分支"
git -C "$MAIN" worktree remove "$WT"
git -C "$MAIN" branch -d "$BRANCH"

cat <<EOF

[3/3] ✅ 已合并进 master。部署在主树执行：
  cd "$MAIN"
  bash scripts/deploy-prod.sh
EOF
