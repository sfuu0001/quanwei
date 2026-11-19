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

# ---------- 1. 构建 ----------
if [ "$DO_BUILD" = "1" ]; then
  say "构建中（vite，通常 66–100s）…"
  npm run build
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
trap 'rm -rf "$WORK"; rm -f "$PKG"' EXIT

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
  RM_INDEX_MD5="$("${SSH[@]}" "$HOST" "md5sum $SITE/index.html | cut -d' ' -f1" | tr -d '\r')"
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

cat <<EOF

============== 部署完成（$MODE）==============
  基线 commit : $COMMIT（$BRANCH）
  入口文件    : $ENTRY
  index md5   : $MD5
  线上地址    : http://8.218.78.55/
  分片清单    : $BAK/releases/$TS.list（保留 $KEEP_GENS 代）
============================================
EOF
