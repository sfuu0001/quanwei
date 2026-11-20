#!/usr/bin/env bash
# 打印/校验项目公共规则（单一真源 = 开发树 AGENTS.md，不复制内容，避免两份说法漂移）
#
#   bash scripts/rules.sh            # 打印「规则总索引」全表 + 开工自检
#   bash scripts/rules.sh --brief    # 只打印最常被违反的三条（部署/提交时播报用）
#
# 用途：任何会话开工前先跑一次，替代"记得去翻文档"这种靠自觉的约定。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FILE="$ROOT/AGENTS.md"
[ -f "$FILE" ] || { echo "✗ 找不到公共记忆：$FILE" >&2; exit 1; }

BRIEF="${1:-}"

if [ "$BRIEF" = "--brief" ]; then
  cat <<'EOF'
── 开工必读（完整索引：bash scripts/rules.sh）─────────────────────────
  ① §0 部署只走 scripts/deploy-prod.sh；脏树禁止部署；发现别人的改动先停手走任务树
  ② §4 新增代码禁写 font-mono / 等线，数字对齐用 tabular-nums（提交前钩子会拦）
  ③ §6 输入框字号 ≥16px，聚焦加 preventScroll，禁止双击放大
  ④ §0·指纹 版本号只跟源码内容绑定，禁止 Date.now()/随机数进包
───────────────────────────────────────────────────────────────────────
EOF
  exit 0
fi

echo "═══ 项目公共规则（源：$FILE）═══"
echo

# 抽取「规则总索引」整节：从标题行开始，到该节结束的分隔线为止
awk '
  /^## 规则总索引/ { inside = 1 }
  inside { print }
  inside && /^---$/ && NR > 10 { exit }
' "$FILE"

echo
echo "提示：正文细则在 AGENTS.md 对应章节（§0 优先级最高）。"
echo "      改规则的顺序：先改 AGENTS.md → 再同步档案库 README 与《构建与发布方案》第十节。"
