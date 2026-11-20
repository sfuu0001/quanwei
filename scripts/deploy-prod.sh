#!/usr/bin/env bash
# 生产部署唯一入口 —— UrbanRadar 流动餐车
#
# 核心：**增量发布**。Vite 产物文件名自带内容哈希（index-b1hm9_fh.js），
# 所以「文件名相同 = 内容相同」，只需上传远端没有的分片；静态资源（img/fonts 等
# 不带哈希）按字节数差异判断；入口 index.html 最后原子切换。
#   旧分片原地保留 → 正在用旧页面的用户按需加载旧 chunk 不会 404
#   中途失败无需回滚 → index.html 没换，线上一直是上一版
#
# 用法：
#   bash scripts/deploy-prod.sh               # 增量部署（默认，要求 git 干净）
#   bash scripts/deploy-prod.sh --dry-run     # 只算差异、打印清单，不上传
#   bash scripts/deploy-prod.sh --full        # 全量覆盖（首次/产物结构大改/兜底）
#   bash scripts/deploy-prod.sh --no-build    # 复用现有 dist
#   bash scripts/deploy-prod.sh --allow-dirty # 允许未提交改动（应急，不推荐）
set -euo pipefail
export LC_ALL=C

HOST="admin@8.218.78.55"
KEY="C:/Users/sfuu0/.ssh/aliyun_lh.pem"
SITE="/var/www/foodtruck"
BAK="/var/www/foodtruck-bak"
KEEP_BAK=8      # 服务器整站备份保留份数
KEEP_GENS=8     # 分片清单保留代数（决定旧 chunk 何时清理）
PROJ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$PROJ/dist"

MODE="incremental"
DO_BUILD=1
ALLOW_DIRTY=0
for a in "$@"; do
  case "$a" in
    --full) MODE="full" ;;
    --dry-run) MODE="dry" ;;
    --no-build) DO_BUILD=0 ;;
    --allow-dirty) ALLOW_DIRTY=1 ;;
    -h|--help) sed -n '2,17p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "未知参数：$a"; exit 2 ;;
  esac
done

say() { printf '\n[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }
die() { printf '\n✗ %s\n' "$*" >&2; exit 1; }

# ---------- 0. 前置检查 ----------
[ -f "$PROJ/package.json" ] || die "不在项目根目录：$PROJ"
[ -f "$KEY" ] || die "SSH 私钥不存在：$KEY"
cd "$PROJ"

COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo 'no-git')"
BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo '-')"
DIRTY="$(git status --porcelain 2>/dev/null | wc -l | tr -d ' ')"
# 每次部署都把最常违反的规则播报一遍（内容取自 AGENTS.md，不复制维护）
bash "$PROJ/scripts/rules.sh" --brief || true
say "项目：$PROJ"
say "基线：$BRANCH@$COMMIT  未提交文件：$DIRTY  模式：$MODE"

if [ "$DIRTY" != "0" ] && [ "$ALLOW_DIRTY" = "0" ]; then
  echo
  git status --short | head -20
  die "工作树有未提交改动 —— 先 commit（一个会话一个 commit）再部署；应急可加 --allow-dirty"
fi
[ "$DIRTY" != "0" ] && echo "⚠ 允许脏树部署：线上版本无法对应 commit"

LOCAL_IP="$(ipconfig 2>/dev/null | tr -d '\r' | grep -oE '192\.168\.[0-9]+\.[0-9]+' | head -1 || true)"
[ -n "$LOCAL_IP" ] || die "取不到本机 192.168.x.x 网卡 IP，无法安全 ssh"
SSH=(ssh -i "$KEY" -o "BindAddress=$LOCAL_IP" -o StrictHostKeyChecking=no -o ConnectTimeout=15)
SCP=(scp -i "$KEY" -o "BindAddress=$LOCAL_IP" -o StrictHostKeyChecking=no)
say "出口网卡：$LOCAL_IP"

# 源码新鲜度守卫：线上已上线的 commit 必须是本次部署 HEAD 的祖先。
# 防分叉树回退：从旧检出（如游离 worktree）构建部署，会把线上新功能整体挤掉。
LAST_META="$("${SSH[@]}" "$HOST" "cat $BAK/releases/latest.meta 2>/dev/null" | tr -d '\r' | awk '{print $1}')"
if [ -n "$LAST_META" ] && git cat-file -e "$LAST_META" 2>/dev/null; then
  if ! git merge-base --is-ancestor "$LAST_META" HEAD 2>/dev/null; then
    git log -1 --format='%h %s' "$LAST_META" 2>/dev/null
    die "回退式部署被拦截：线上已上线 $LAST_META，而本次要部署的 $COMMIT 不包含它（分叉/旧检出）。先合并最新代码再发"
  fi
fi

# ---------- 0.5 并发防护：指纹比对 + 服务器部署锁 ----------
# 多会话并发时的覆盖问题：A 部署后，B 用自己的（落后）构建切换 index.html，
# A 的功能就从入口消失。三道防线：
#   ① 部署开始/构建后/切换前 三点校验线上指纹，任何一处变化 = 有并发部署 → 中止
#   ② 服务器端 .deploy.lock 原子锁（mkdir 抢锁），两会话同时部署只有一个能进
#   ③ 本地 .deploy-state 记录上次部署，开始时发现线上被别人动过 → 提醒先看新提交
remote_index_md5() {
  local v=""
  v="$("${SSH[@]}" "$HOST" "md5sum $SITE/index.html 2>/dev/null | cut -d' ' -f1" | tr -d '\r')"
  [ -z "$v" ] && v="$("${SSH[@]}" "$HOST" "md5sum $SITE/index.html 2>/dev/null | cut -d' ' -f1" | tr -d '\r')"
  printf '%s' "$v"
}

LOCK_DIR="/tmp/wb-deploy.lock"
HOLD_LOCK=0
acquire_lock() {
  if "${SSH[@]}" "$HOST" "mkdir $LOCK_DIR 2>/dev/null && date +%s > $LOCK_DIR/ts" 2>/dev/null; then
    return 0
  fi
  local age
  age="$("${SSH[@]}" "$HOST" "ts=\$(cat $LOCK_DIR/ts 2>/dev/null || echo 0); echo \$(( \$(date +%s) - ts ))" 2>/dev/null | tr -d '\r')"
  if [ -n "$age" ] && [ "$age" -gt 900 ] 2>/dev/null; then
    echo "⚠ 部署锁已被占 ${age}s（>15min，视为上次异常退出残留），强制接管"
    "${SSH[@]}" "$HOST" "rm -rf $LOCK_DIR && mkdir $LOCK_DIR && date +%s > $LOCK_DIR/ts" && return 0
  fi
  return 1
}
release_lock() { "${SSH[@]}" "$HOST" "rm -rf $LOCK_DIR" 2>/dev/null || true; }

STATE_FILE="$PROJ/.deploy-state"
BEFORE_MD5="$(remote_index_md5)"
[ -n "$BEFORE_MD5" ] || die "取不到线上 index.html 指纹，检查 ssh 连通性"
if [ -f "$STATE_FILE" ]; then
  LAST_DEPLOY_MD5="$(cut -f2 "$STATE_FILE" | head -1)"
  if [ -n "$LAST_DEPLOY_MD5" ] && [ "$LAST_DEPLOY_MD5" != "$BEFORE_MD5" ]; then
    echo "⚠ 线上已被其他会话部署过（上次本机部署 md5=$LAST_DEPLOY_MD5，线上=$BEFORE_MD5）"
    echo "  建议先 git log --oneline -10 查看新提交，确认要不要先合并再构建"
  fi
fi
if acquire_lock; then
  HOLD_LOCK=1
  say "已取得服务器部署锁"
else
  die "另一场部署正在进行（服务器锁被占）。等它结束再跑，或 15 分钟后锁自动视为残留可接管"
fi

cleanup() {
  rm -rf "$WORK" 2>/dev/null
  rm -f "$PKG" 2>/dev/null
  [ "${HOLD_LOCK:-0}" = "1" ] && release_lock
}

# ---------- 1. 构建 ----------
# 源码指纹：构建 66–100s 窗口里若有人（另一个会话）改了源码，产物就是混合态 → 必须发现并中止
src_fingerprint() {
  { find src -type f -printf '%P %s %T@\n' 2>/dev/null
    stat -c '%n %s %Y' index.html vite.config.ts package.json tsconfig.json 2>/dev/null
  } | sort | md5sum | cut -d' ' -f1
}
SRC_FP_BEFORE="$(src_fingerprint)"
if [ "$DO_BUILD" = "1" ]; then
  say "构建中（vite，通常 66–100s）…"
  npm run build
  SRC_FP_AFTER="$(src_fingerprint)"
  if [ "$SRC_FP_AFTER" != "$SRC_FP_BEFORE" ]; then
    die "构建期间源码被改动（有并发编辑）——本次产物是混合态，已中止。等对方 commit 后重跑"
  fi
  say "源码指纹未变（构建期间无并发编辑）"
else
  say "跳过构建，复用现有 dist"
fi
[ -f "$DIST/index.html" ] || die "dist/index.html 不存在，构建失败"
ENTRY="$(grep -oE '/assets/index-[A-Za-z0-9_.-]+\.js' "$DIST/index.html" | head -1 | sed 's#.*/##')"
MD5="$(md5sum "$DIST/index.html" | cut -d' ' -f1)"
SHARD_N="$(find "$DIST/assets" -type f | wc -l | tr -d ' ')"
STATIC_N="$(find "$DIST" -type f -not -path "$DIST/assets/*" | wc -l | tr -d ' ')"
say "产物：$ENTRY  index.html md5=$MD5  分片 $SHARD_N 个 + 静态 $STATIC_N 个"

# 守卫：产物里不允许出现带日期/会话后缀的目录（历史污染形态）
if ls "$DIST" | grep -qiE '(^dist-|-[0-9]{8}|session|copy|final)'; then
  ls "$DIST"; die "dist/ 内出现疑似会话版本产物，清理后再部署"
fi

TS="$(date +%Y%m%d-%H%M%S)"
PKG="${TMPDIR:-/tmp}/wb-deploy-$TS.tar.gz"
WORK="$(mktemp -d)"
trap cleanup EXIT

# 构建窗口指纹校验：构建 66–100s，期间若别人部署了，说明有并发发布
AFTER_MD5="$(remote_index_md5)"
if [ "$AFTER_MD5" != "$BEFORE_MD5" ]; then
  die "构建期间线上被其他会话部署过（$BEFORE_MD5 → $AFTER_MD5）。先 git log --oneline -10 看新提交，再重跑本脚本"
fi

# ---------- 2. 两端文件清单（路径 \t 字节数） ----------
find "$DIST" -type f -printf '%P\t%s\n' | sort > "$WORK/local.tsv"
"${SSH[@]}" "$HOST" "find $SITE -type f -printf '%P\t%s\n'" 2>/dev/null | tr -d '\r' | sort > "$WORK/remote.tsv" || true
say "远端现有 $(wc -l < "$WORK/remote.tsv" | tr -d ' ') 个文件"

if [ "$MODE" = "full" ]; then
  # ---------- 3A. 全量覆盖 ----------
  say "全量模式：整站覆盖"
  tar czf "$PKG" -C "$DIST" .
  "${SCP[@]}" "$PKG" "$HOST:/tmp/wb-deploy.tar.gz"
  "${SSH[@]}" "$HOST" "set -e
    sudo mkdir -p $BAK
    sudo tar czf $BAK/site-bak-$TS.tar.gz -C $SITE .
    echo \"已备份 site-bak-$TS.tar.gz\"
    sudo rm -rf $SITE/assets
    sudo find $SITE -maxdepth 1 -type f -delete
    sudo tar xzf /tmp/wb-deploy.tar.gz -C $SITE
    sudo chown -R 197609:197609 $SITE
    rm -f /tmp/wb-deploy.tar.gz
    ls -1t $BAK/site-bak-*.tar.gz | tail -n +$((KEEP_BAK+1)) | xargs -r sudo rm -f"
  grep '^assets/' "$WORK/local.tsv" | cut -f1 > "$WORK/gen.list"
  "${SCP[@]}" "$WORK/gen.list" "$HOST:/tmp/wb-gen.list"
  "${SSH[@]}" "$HOST" "sudo mkdir -p $BAK/releases && sudo cp /tmp/wb-gen.list $BAK/releases/$TS.list && rm -f /tmp/wb-gen.list && sudo chown -R 197609:197609 $BAK/releases"
else
  # ---------- 3B. 计算差异 ----------
  # 远端没有 / 字节数不同 → 需要上传；index.html 由第 6 步单独原子处理
  awk -F'\t' -v OFS='\t' '
    NR==FNR { rs[$1]=$2; next }
    ($1 != "index.html") && (!($1 in rs) || rs[$1] != $2) { print $1, $2 }
  ' "$WORK/remote.tsv" "$WORK/local.tsv" > "$WORK/upload.tsv"

  NEW_SHARD=$(grep -c '^assets/' "$WORK/upload.tsv" || true)
  CHG_STATIC=$(grep -vc '^assets/' "$WORK/upload.tsv" || true)
  UP_BYTES=$(awk -F'\t' '{s+=$2} END{print s+0}' "$WORK/upload.tsv")
  TOTAL_BYTES=$(awk -F'\t' '{s+=$2} END{print s+0}' "$WORK/local.tsv")
  [ "$TOTAL_BYTES" -gt 0 ] || die "本地清单为空"
  PCT=$(( UP_BYTES * 100 / TOTAL_BYTES ))

  say "差异：新分片 $NEW_SHARD 个 + 变化静态 $CHG_STATIC 个"
  say "上传 $((UP_BYTES/1024)) KB / 全量 $((TOTAL_BYTES/1024)) KB（${PCT}%，省 $((100-PCT))%）"
  if [ "${NEW_SHARD:-0}" -gt 0 ]; then
    echo "  变化分片（前 8）："
    grep '^assets/' "$WORK/upload.tsv" | head -8 | cut -f1 | sed 's/^/    /'
  fi

  if [ -s "$WORK/upload.tsv" ]; then
    cut -f1 "$WORK/upload.tsv" > "$WORK/upload.list"
  else
    : > "$WORK/upload.list"
  fi

  if [ "$MODE" = "dry" ]; then
    say "dry-run：不执行上传（入口 index.html 每次都需同步引用串）"
    exit 0
  fi

  # ---------- 4. 上传变化文件（不删除任何远端文件） ----------
  if [ -s "$WORK/upload.list" ]; then
    tar czf "$PKG" -C "$DIST" -T "$WORK/upload.list"
    PKG_KB=$(( $(stat -c%s "$PKG") / 1024 ))
    say "打包 ${PKG_KB} KB，上传中…"
    "${SCP[@]}" "$PKG" "$HOST:/tmp/wb-deploy.tar.gz"
    "${SSH[@]}" "$HOST" "set -e
      sudo tar xzf /tmp/wb-deploy.tar.gz -C $SITE
      sudo chown -R 197609:197609 $SITE
      rm -f /tmp/wb-deploy.tar.gz"
    say "分片/静态已就位（旧文件原地保留）"
  else
    say "无新分片，仅需切换入口"
  fi

  # ---------- 5. 入口 index.html 原子切换 ----------
  # 切换前最后一刻指纹校验：上传分片期间若别人部署了，绝不能切入口
  LAST_MD5="$(remote_index_md5)"
  [ "$LAST_MD5" = "$AFTER_MD5" ] || die "上传分片期间线上又被其他会话部署（$AFTER_MD5 → $LAST_MD5）。本轮中止，重跑即可"
  RM_INDEX_MD5="$LAST_MD5"
  if [ "$RM_INDEX_MD5" = "$MD5" ]; then
    say "入口已是同版，跳过切换"
  else
    say "切换入口（先落临时文件再 mv，原子替换）"
    "${SCP[@]}" "$DIST/index.html" "$HOST:/tmp/wb-index.html"
    "${SSH[@]}" "$HOST" "set -e
      sudo cp /tmp/wb-index.html $SITE/.index.html.new
      sudo chown 197609:197609 $SITE/.index.html.new
      sudo mv -f $SITE/.index.html.new $SITE/index.html
      rm -f /tmp/wb-index.html"
  fi

  # ---------- 6. 记录本代分片清单 ----------
  grep '^assets/' "$WORK/local.tsv" | cut -f1 > "$WORK/gen.list"
  "${SCP[@]}" "$WORK/gen.list" "$HOST:/tmp/wb-gen.list"
  "${SSH[@]}" "$HOST" "sudo mkdir -p $BAK/releases && sudo cp /tmp/wb-gen.list $BAK/releases/$TS.list && rm -f /tmp/wb-gen.list && sudo chown -R 197609:197609 $BAK/releases"

  # ---------- 7. 清理被淘汰的旧分片（不在最近 N 代清单里） ----------
  # 安全闸门：① 首次切增量不清理（历史分片还要给旧页面兜底）
  #           ② 保留集为空时绝不清理（防止误删整站）
  if [ "$("${SSH[@]}" "$HOST" "test -f $BAK/.incremental && echo yes || echo no" | tr -d '\r')" = "no" ]; then
    "${SSH[@]}" "$HOST" "sudo tar czf $BAK/site-bak-$TS.tar.gz -C $SITE . && sudo touch $BAK/.incremental && echo '首次增量部署：已做整站兜底备份，本轮不清理旧分片'"
    DROPPED=0
  else
    DROPPED="$("${SSH[@]}" "$HOST" "set -e
      cd $BAK/releases && ls -1t *.list 2>/dev/null | head -$KEEP_GENS | xargs -r cat | sort -u > /tmp/wb-keep.txt
      [ -s /tmp/wb-keep.txt ] || { echo 0; exit 0; }
      cd $SITE && find assets -type f -printf 'assets/%P\n' | sort > /tmp/wb-have.txt
      comm -23 /tmp/wb-have.txt /tmp/wb-keep.txt > /tmp/wb-drop.txt
      wc -l < /tmp/wb-drop.txt | tr -d ' '
      while read -r f; do sudo rm -f \"$SITE/\$f\"; done < /tmp/wb-drop.txt
      rm -f /tmp/wb-keep.txt /tmp/wb-have.txt /tmp/wb-drop.txt" | tr -d '\r')"
  fi
  say "清理淘汰分片 ${DROPPED:-0} 个（保留最近 $KEEP_GENS 代）"
fi

# ---------- 8. 校验 ----------
say "校验线上"
REMOTE_MD5="$("${SSH[@]}" "$HOST" "md5sum $SITE/index.html | cut -d' ' -f1" | tr -d '\r')"
[ "$REMOTE_MD5" = "$MD5" ] || die "index.html md5 不一致：本地 $MD5 / 远端 $REMOTE_MD5"
CODE="$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "http://8.218.78.55/index.html" || true)"
[ "${CODE:-000}" = "200" ] || die "线上 HTTP ${CODE:-000}（期望 200）"

if [ -f "$WORK/upload.list" ] && [ -s "$WORK/upload.list" ]; then
  grep '^assets/' "$WORK/upload.list" | head -3 | while read -r f; do
    C="$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "http://8.218.78.55/$f" || true)"
    printf '  抽检 %-58s %s\n' "$f" "${C:-000}"
    [ "${C:-000}" = "200" ] || die "分片不可访问：$f"
  done
fi
say "线上 OK：md5=$REMOTE_MD5  HTTP=$CODE"

# 记录本次部署指纹（下次部署开头比对，发现别人部署过会提醒）
printf '%s\t%s\t%s\t%s\n' "$ENTRY" "$MD5" "$COMMIT" "$(date '+%Y-%m-%d %H:%M:%S')" > "$STATE_FILE"
# 写远端源码新鲜度记录（任何树下次部署都会比对，防回退式部署）
# 2026-11-20：附带记录「源码树哈希 / node 版本 / lockfile 哈希」——
# 产物哈希对不上时，能立刻判断是源码变了、还是构建环境漂移了。
# 构建版本串由 vite.config 写入 .build-version，与产物内 __APP_BUILD_VERSION__ 完全一致
BUILD_VER="$(cat .build-version 2>/dev/null | tr -d '
')"
[ -n "${BUILD_VER:-}" ] || BUILD_VER='-'
NODE_VER="$(node -v 2>/dev/null | tr -d 'v' || echo '-')"
LOCK_HASH="$([ -f package-lock.json ] && sha1sum package-lock.json | cut -c1-8 || echo none)"
META_LINE="$COMMIT $TS build=$BUILD_VER node=$NODE_VER lock=$LOCK_HASH"
if ! "${SSH[@]}" "$HOST" "echo '$META_LINE' | sudo tee $BAK/releases/latest.meta > /dev/null && sudo chown 197609:197609 $BAK/releases/latest.meta" 2>/dev/null; then
  echo "⚠ 警告：latest.meta 写入失败——下次部署的「回退式部署拦截」将失效，请手动补写：$META_LINE"
fi

cat <<EOF

============== 部署完成（$MODE）==============
  基线 commit : $COMMIT（$BRANCH）
  构建版本    : $BUILD_VER   node $NODE_VER   lock $LOCK_HASH
  入口文件    : $ENTRY
  index md5   : $MD5
  线上地址    : http://8.218.78.55/
  分片清单    : $BAK/releases/$TS.list（保留 $KEEP_GENS 代）
============================================
EOF
