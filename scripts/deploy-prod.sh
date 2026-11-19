#!/usr/bin/env bash
# 生产部署唯一入口 —— UrbanRadar 流动餐车
#
# 设计目标：**一个项目、一个站点、一条主线**。
#   - 产物固定 dist/，临时包固定落在系统临时目录，项目里不生成任何带日期的产物
#   - 部署目标固定 admin@8.218.78.55:/var/www/foodtruck，不新建站点/环境
#   - 默认要求工作树干净：线上版本必须能对应到一个 git commit
#   - 服务器侧每次自动备份，只保留最近 8 份（自动清理，不无限膨胀）
#
# 用法：
#   bash scripts/deploy-prod.sh                 # 构建 + 部署（要求 git 干净）
#   bash scripts/deploy-prod.sh --no-build      # 复用现有 dist 直接部署
#   bash scripts/deploy-prod.sh --allow-dirty   # 允许未提交改动（不推荐，仅应急）
set -euo pipefail

HOST="admin@8.218.78.55"
KEY="C:/Users/sfuu0/.ssh/aliyun_lh.pem"
SITE="/var/www/foodtruck"
BAK="/var/www/foodtruck-bak"
KEEP_BAK=8
PROJ="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST="$PROJ/dist"

DO_BUILD=1
ALLOW_DIRTY=0
for a in "$@"; do
  case "$a" in
    --no-build) DO_BUILD=0 ;;
    --allow-dirty) ALLOW_DIRTY=1 ;;
    -h|--help) sed -n '2,14p' "${BASH_SOURCE[0]}"; exit 0 ;;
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
say "基线：$BRANCH@$COMMIT  未提交文件：$DIRTY"

if [ "$DIRTY" != "0" ] && [ "$ALLOW_DIRTY" = "0" ]; then
  echo
  git status --short | head -20
  die "工作树有未提交改动 —— 先 commit（一个会话一个 commit）再部署；应急可加 --allow-dirty"
fi
if [ "$DIRTY" != "0" ]; then
  echo "⚠ 允许脏树部署：线上版本无法对应 commit，请自行记录"
fi

# 本机网卡 IP（Clash TUN 会劫持不带 BindAddress 的 ssh）
LOCAL_IP="$(ipconfig 2>/dev/null | tr -d '\r' | grep -oE '192\.168\.[0-9]+\.[0-9]+' | head -1 || true)"
[ -n "$LOCAL_IP" ] || die "取不到本机 192.168.x.x 网卡 IP，无法安全 ssh（检查 ipconfig）"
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
ENTRY="$(basename "$(grep -oE 'assets/index-[A-Za-z0-9_-]+\.js' "$DIST/index.html" | head -1)")"
MD5="$(md5sum "$DIST/index.html" | cut -d' ' -f1)"
say "产物：$ENTRY  index.html md5=$MD5"

# 守卫：产物里不允许出现带日期/会话后缀的目录（历史污染形态）
if ls "$DIST" | grep -qiE '(^dist-|-[0-9]{8}|session|copy|final)'; then
  ls "$DIST"
  die "dist/ 内出现疑似会话版本产物，清理后再部署"
fi

# ---------- 2. 打包到临时目录（不落项目） ----------
TS="$(date +%Y%m%d-%H%M%S)"
PKG="${TMPDIR:-/tmp}/wb-deploy-$TS.tar.gz"
rm -f "$PKG"
tar czf "$PKG" -C "$DIST" .
PKG_KB=$(( $(stat -c%s "$PKG") / 1024 ))
say "打包：$PKG（${PKG_KB} KB，临时文件，部署后即删）"
[ "$PKG_KB" -gt 100 ] || die "包体积异常（${PKG_KB} KB），中止"

# ---------- 3. 上传 ----------
say "上传到 $HOST:/tmp/"
"${SCP[@]}" "$PKG" "$HOST:/tmp/wb-deploy.tar.gz"

# ---------- 4. 服务器备份 + 覆盖 ----------
say "服务器备份上一版并覆盖站点根"
"${SSH[@]}" "$HOST" "set -e
  sudo mkdir -p $BAK
  sudo tar czf $BAK/site-bak-$TS.tar.gz -C $SITE .
  echo \"已备份 $BAK/site-bak-$TS.tar.gz\"
  sudo rm -rf $SITE/assets
  sudo find $SITE -maxdepth 1 -type f -delete
  sudo tar xzf /tmp/wb-deploy.tar.gz -C $SITE
  sudo chown -R 197609:197609 $SITE
  rm -f /tmp/wb-deploy.tar.gz
  # 备份只保留最近 N 份
  ls -1t $BAK/site-bak-*.tar.gz | tail -n +$((KEEP_BAK+1)) | xargs -r sudo rm -f
  echo \"保留备份：\$(ls -1 $BAK/site-bak-*.tar.gz | wc -l) 份\"
"

# ---------- 5. 校验 ----------
say "校验线上文件"
REMOTE_MD5="$("${SSH[@]}" "$HOST" "md5sum $SITE/index.html | cut -d' ' -f1")"
if [ "$REMOTE_MD5" != "$MD5" ]; then
  die "md5 不一致：本地 $MD5 / 远端 $REMOTE_MD5"
fi
CODE="$(curl -s --noproxy '*' -o /dev/null -w '%{http_code}' "http://8.218.78.55/index.html" || true)"
CODE="${CODE:-000}"
if [ "$CODE" != "200" ]; then
  die "线上 HTTP $CODE（期望 200）"
fi
say "线上 OK：md5=$REMOTE_MD5  HTTP=$CODE"

rm -f "$PKG"

cat <<EOF

================ 部署完成 ================
  基线 commit : $COMMIT（$BRANCH）
  入口文件    : $ENTRY
  index md5   : $MD5
  线上地址    : http://8.218.78.55/
  服务器备份  : $BAK/site-bak-$TS.tar.gz
  本地产物    : $DIST（已被 .gitignore 忽略，不入库）
=========================================
EOF
