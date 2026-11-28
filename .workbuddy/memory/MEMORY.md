# UrbanRadar 流动餐车 · 项目长期记忆

> **唯一真源（2026-11-25 定案）**：本文件 + 同目录 `YYYY-MM-DD.md` 是**全项目唯一活记忆**。
> 不管哪个工作区、哪个会话，写记忆一律写这里；其他位置只允许放指针，不复制内容。
> 只放「长期有效、每次都要用」的事实。按天的工作流水在 `YYYY-MM-DD.md`，细节与踩坑原因在那里；这里只留结论与入口。

**三源地图（别再搞混）**

| 源 | 路径 | 时效 | 用法 |
|---|---|---|---|
| ✅ 活记忆 | `C:\Users\Public\wb-p0-ws\.workbuddy\memory\` | 持续更新 | **只写这里** |
| 📚 只读档案 | `C:\Users\Public\WBShared\流动餐车-UrbanRadar-3210基准版\` | 止于 2026-11-23 | 查历史取证、会话记录、旧产物；不改不写 |
| 🗄 历史记忆（停更） | `C:\Users\sfuu0\WorkBuddy\2026-10-11-15-13-45\.workbuddy\memory\` | 止于 2026-11-20 01:35 | 只读；其结论已浓缩进本文件第五节 |

---

## 一、入口地址（2026-11-21 归档）

| 用途 | 地址 | 说明 |
|---|---|---|
| **前台 · 食客网站** | **https://urbradar.com/** | 恒为客食端；不继承上次登录角色 |
| **后台 · 商户入口** | **https://urbradar.com/merchant** | 未登录直接出商户登录门；登录后进操作台 |
| 商户别名 | https://urbradar.com/admin | 会规范化成 `/merchant` |
| **骑手入口** | **https://urbradar.com/rider** | 未登录出骑手登录门（AuthGateView · 骑手端） |
| **平台入口** | **https://urbradar.com/platform** | 未登录直接弹「LEVEL-4 平台总控安全门禁」（PlatformAuthModal） |
| 备用直连 | http://8.218.78.55/ | 同一套构建；无 HTTPS，`crypto.subtle` 不可用 |

四个角色各有路径：`/`（客食）、`/merchant`、`/rider`、`/platform`。
另支持 `?role=merchant|rider|platform` 查询参数写法。

**入口归位原则（产品要求）：非客食端不放在食客网站里，全部与商户端归在一处。**
后台门禁顶部有「商户 / 骑手 / 平台」三段切换（宽屏显示 MERCHANT CONSOLE /
RIDER DISPATCH / PLATFORM，窄屏中文短标签），点「平台」会关掉员工门禁、
弹出平台总控门禁并把地址同步为 `/platform`。客食端零员工入口。

### 三端门禁的实现差异（改的时候别混）

| 端 | 未登录时的表现 | 组件 | 状态位 |
|---|---|---|---|
| 商户 | 全屏登录门 | `AuthGateView` | `authGateRole`（初值由路由推导） |
| 骑手 | 全屏登录门 | `AuthGateView` | `authGateRole`（同上） |
| 平台 | 居中门禁弹窗 | `PlatformAuthModal` | `isPlatformAuthModalOpen`（初值由路由推导） |

平台门禁放弃认证时会 `syncRouteToBrowser({role:'customer'})` 把地址退回 `/`，
避免 URL 停在 `/platform` 而画面是客食端。

同一套部署、同一个 SPA 包，靠路径区分入口；**不是**两套独立构建。

### 入口隔离规则（改动时别破坏）

- 客食端**没有任何**进入商户/骑手的入口（底部导航不再传 `onSelectRole`）
- `/merchant` 未登录 → `AuthGateView` 全屏登录门，× 返回前台
- `/` 恒 `customer`，不读 localStorage 上次角色
- 后台启动时不挂载客食端容器（`mountedRoles.customer = currentRole === 'customer'`）
- 路由语义：`navigateToEditTab('profile')` = 资料设置索引页；`'addresses'/'finance'` 等才是直达分区

---

## 二、部署与验证

```bash
bash scripts/deploy-prod.sh                 # 增量部署（要求 git 干净）
bash scripts/deploy-prod.sh --dry-run       # 只算差异
bash scripts/deploy-prod.sh --no-build      # 复用当前 dist
bash scripts/deploy-prod.sh --full          # 整站覆盖（兜底）
node scripts/verify-prod-smoke.mjs <版本号>  # 冒烟：12 项，需传 buildVersion
```

- 服务器：阿里云 `8.218.78.55`，SSH 需 `-o "BindAddress=192.168.x.x"`（见 deploy 脚本，Clash TUN 会劫持）
- 站点目录 `/var/www/foodtruck`（属主 197609，解压后必须 `sudo chown -R 197609:197609`）
- Caddy 配置 `/etc/caddy/Caddyfile`，有**两个 site 块**：`:80` 与 `urbradar.com, www.urbradar.com`，配置一致
  （`/.cloud/database/rest/*` 反代 3100、`/ws` 反代 3200、`/api/sms/*` 反代 3300、
  assets 一年 immutable、`try_files {path} /index.html`、`encode gzip`）
- 证书：Let's Encrypt，Caddy 自动签发续期；域名走 HTTP/2
- **端口实测（2026-11-25 18:45 `ss -lnt`，别凭记忆）**：对外只有 22 / 80 / 443；其余全绑 `127.0.0.1`：
  `3100` PostgREST 主库（`/etc/postgrest/foodtruck.conf`，anon role `foodtruck_app`）、
  `3101` PostgREST 服务库（`foodtruck-svc.conf`，role `foodtruck_svc`，**Caddy 未代理，公网打不进**）、
  `3200` ws-gateway（node 20.20.2）、`3300` sms-service、`5432` postgres 16.15、`2019` Caddy admin API。
  版本：Ubuntu 24.04.2 / Caddy 2.6.2 / PostgREST 12.2.3。
  Caddyfile 98 行，两块剔除注释后 43/42 行**仅 site 地址行不同**；`root * /var/www/foodtruck` 与 `reverse_proxy` 各 6 处。
  `:80` 实测返回 200 **不跳转** HTTPS。h3 由 `Alt-Svc: h3=":443"` 广播；本机 curl 8.19.0 未编译 HTTP2，协商只能是 1.1（客户端限制）。
  完整文档：`docs/规范-线上端口与菜品沽清视觉-2026-11-25.md`
- **构建指纹**：版本串只绑源码内容（`vite.config.ts` → `resolveBuildStamp()`，`v2.9.<构建输入 sha1 前8>`，脏树加 `-dirty.<diff6>`）；
  禁止任何构建时刻量进包，否则增量发布退化成全量（历史实测：改一页 = 139 分片换名 + 7MB 上传）
- `latest.meta` = `COMMIT TS build= node= lock=`；发布前自检：连续两次 build 的 `dist/index.html` md5 必须一致，无改动 `--dry-run` 必须 0 分片 0KB
- 冒烟判定约定：`ERR_ABORTED` 不算失败请求（导航/懒加载取消）
- **并发纪律**：`git status` 出现不属于自己的改动 → 立刻停手，改走任务树 `scripts/session-new.sh`；主树只合并不开发
- 部署闸门：脏树拒发、保留集为空不清理、首次切增量先整站兜底、服务器部署锁 `/tmp/wb-deploy.lock`、源码新鲜度守卫（线上 commit 必须是本次 HEAD 祖先）

### 线上真值（2026-11-25 13:12 实测，三方一致）

| 项 | 值 |
|---|---|
| 生产 commit | `472b7ad` fix(ops-deck): 员工名单为空时回退内置种子 |
| 部署批次 | `20261125-115910`（109 分片，站点根 assets 累计 491 文件） |
| 构建戳 | `v2.9.3f240b78`（node 22.22.2 / lock `d1c877bb`） |
| entry | `assets/index-RsK2rtvT.js` · md5 `50939cf4eb20e2c8e68f62bdff84e3e8` · 133,670 B |
| index.html | md5 `21e8fc5cd6a3c30200af575b9e43b96b` · 24,613 B |
| shared-utils | `assets/shared-utils-cHf1u7Pt.js` · md5 `dab8af691f641e16f0eb375010a3a54f` · 855,154 B |

**核实三步（缺一不可，任一不一致即停手）**：
1. 服务器：`sudo -n cat /var/www/foodtruck-bak/releases/latest.meta` + `md5sum /var/www/foodtruck/index.html`
2. HTTPS 实取：`curl -s --noproxy '*' https://urbradar.com/ | md5sum`——**必须 `--noproxy`**，且 `%{remote_ip}` 应是 `8.218.78.55`；落到 CF 段说明代理没关（曾实测被调度到 LAX，慢 10×）
3. 本地：`md5sum dist/index.html`

> 构建戳**不在** index.html 里，藏在 `assets/shared-utils-*.js` 的 `const _t="v2.9.xxxxxxxx"`——grep index.html 找不到是正常的，别误判成构建退化。
> Caddy root 共 6 处（`:80` 与 `urbradar.com` 两个 site 块各 3 处）全指向 `/var/www/foodtruck`，改根目录要一处不漏。

**本地最新构建（2026-11-25 17:40，尚未部署）**：`v2.9.8bd1cb56`，产物 `OperationsControlHub-D3NIlgta.js` + `shared-utils-CRnpS77x.js`。
相对线上多了运营台 P0 修复（按日聚合恒 0）+ 四项补全 + 三个视觉缺陷修复（见 `deliverables/ops-deck-audit/FUNCTION-AUDIT.md` §十、§十一）。

---

## 三、性能基线（430×932 冷缓存，2026-11-21）

| 指标 | 数值 |
|---|---|
| 客食端首屏 | 33 请求 / ~958KB / 4G(1.6Mbps) load 5.1s |
| 后台首开 | 44 请求 / ~2140KB（MerchantSystemView 自身 1000KB） |
| 已排除的坑 | 199 个 merchant chunk 预载、3MB 图标字体、首次访问误触发版本清理、身份认领整页重载、leaflet 全站常驻 |

> 2026-11-23 PERF-AUDIT 结论：当前瓶颈是 **40KB/s 级带宽**，不是代码；继续抠体积收益递减。

---

## 四、改动前先看的坑

- `BottomNavBar` 的 `onSelectRole` 曾有默认空函数，导致条件恒真、入口去不掉
- `vite.config.ts` 里 `manualChunks` 的 `/components/merchant/**` 若按文件拆块，会把整条依赖链
  提升为入口静态依赖（曾导致 199 个 chunk 随首屏并发）——不要恢复逐文件拆块
- `build.modulePreload.resolveDependencies` 已过滤 merchant 依赖，别删
- 批量替换 CSS 类名时注意前缀误伤：`bg-emerald-50` 会命中 `bg-emerald-500` 的前半段
- 用脚本改 `src/App.tsx` 时，Python 必须 `newline=''` 读，否则 CRLF 会让字符偏移与 TS 的
  UTF-16 偏移错位；定位大段 JSX 用 TypeScript AST，不要靠缩进目测
- 新增 `src/utils/*.ts` **必须登记进 `SHARED_UTILS_WHITELIST`**，否则被谁用就归到谁的 chunk，
  若「使用者是商家 lazy 组件 + 引用者含 App」会把整条业务链拖进首屏
- **Tailwind v4 只写 `border` 不给色 = 黑边**（落 `currentColor`），grep 查不出，只能 DOM 取 computed style
- **弹窗一律 `createPortal` 到 `document.body`**：带 transform 的卡片自建层叠上下文，压不过 `uiZoom.ts` 的 z=99998
- **emoji 不能当图标**（`🛡️` 在 Windows Chromium 渲染成字母「D」）→ lucide 12px
- 金额断言等动画走完（3.5s）；测购物车金额禁止 `page.goto()`（cart 是 React state）
- 多通道 fallback 断链通病：**搜 catch 里的 `return`**（`return {cloudPersisted:false}` 会让后续通道永远走不到）
- PostgREST 新表 **grant 必须带序列**（`grant usage, select on sequence <表>_id_seq`），否则 INSERT 报 42501
- **`UserAuthModal.tsx` 是死代码**（2026-11-25 实测）：1712 行、全屏白毛玻璃、仍被 git 跟踪，但**无人 import 组件本体**（`App.tsx:90` 只取 `DEVICE_TOKEN_KEY` 常量，tree-shaking 后组件不进包）；`dist/assets/*.js` 全量 grep `z-[99999]` / `UR-AUTH` **零命中**，线上 `assets/` 也无 `UserAuthModal-*.js`。
  当前「我的」页登录是 **`ProfilePageView.tsx` 内联表单**（约 L1187–1400，短信免密 / 账密 / 设备指纹三页签，走 `sendSmsCode` / `verifySmsCode` / `performAutoLogin`）。
  → **要改登录门就改 `ProfilePageView.tsx`；改 `UserAuthModal.tsx` 不会生效**。另：`ProfilePageView.tsx:2377` 有一句提到它的过期注释，别被误导。（详见 `docs/sessions/2026-11-19_会话-79-登录门禁全屏白毛玻璃.md`）
- **支付方式有两个字段，只有 `paymentMethod` 是真的**（2026-11-25 实测）：`types.ts:394 payMethod?`（支付域票联段，早已废弃）与 `types.ts:476 paymentMethod?`（渠道段）并存；全仓 `payMethod` 11 处 / `paymentMethod` 87 处，结账页 `currentMethod.channelId` 只写后者。
  → 任何按支付方式聚合的地方都要 `o.payMethod || o.paymentMethod` 再归一化（见 `useOpsDeckData.ts` 的 `normalizePayKey`）。
  → **通用教训：同名概念两个字段并存时，写入侧才是真值来源**；只读不写的那个字段类型完整、引用遍地，读代码毫无破绽，只有跑真实数据才会暴露成「永远只有一个桶」。

---

## 五、历史基线（2026-10-11 ~ 11-19，旧库浓缩）

1. **性能手术**：modulepreload 226→10，首屏 load 7.6s→1.04s、LCP 2.19s；后加静态骨架，FCP 21s→356ms。
   `manualChunks` 显式分组曾引入 chunk 级循环 → 首页 TDZ 崩溃，拆分组必须做产物环检测 + 真实浏览器冒烟。
2. **金额引擎自噬**：`GlobalMoneyCounter` 先写同位种子（`100.00`）再 rAF 滚到真值；种子写入触发
   MutationObserver → 重读 DOM → 把自己的种子当外部新值 → 永久停在 100.00。修法 = `node.data === existing.written` 时维持原目标。
3. **金额翻倍**：`orderTotals` 用 `calculatedPrice * quantity`，而 `calculatedPrice` 已是行小计 → 数量>1 按平方放大。改为直接累加。
4. **订单中心移植**：手机端 NODE-04·RTK（53 文件/29623 行）→ 缺陷 A–K 全修（sticky 被 overflow 截胡、fixed 漂移、
   全宽化暴露带、滚到底回归、scope 令牌冻结）；电脑端 1:1 复刻手机工单页，**单卡宽必须≈390，靠列数不靠拉宽**。
5. **HTTPS 破局**：域名 urbradar.com 的 clientHold 根因是「域名级未实名」（不是模板未实名）→ 快速过户到已实名模板 → 注册局 active → Caddy 自动 ACME。
6. **实时同步三通道**：`CustomEvent ≤1 帧 / BroadcastChannel <5ms / WS 跨设备亚秒级`（别写 0ms）；
   广播必须带**增量 payload**（只带 rev 对方界面不变）；合并窗必须**按键浅合并**（整条覆盖会丢 channel 字段）；
   新增域数据要同时注册 `realtimeMerge` GENERIC_RULES + 写路径广播 + 订阅方重读。
7. **沽清三层根因**：① `getChannelOverrides()` 空存储返回 12 招牌 DEFAULT ② 只写本机覆盖层、事件不落盘
   ③ `dishToRow` 带 available 造成上行竞态。修法：空返回 `{}`、删强制分支、`dishToRow` 排除 available、专用防抖 PATCH。
8. **商家端归一 34→26**（11-19 四批次）：合并壳模式 = 小壳持子页签 state + 原组件 props 全透传，数据通道零改动；
   **合并页面 ≠ 合并数据**（云/存储键、realtimeMerge 映射、云备份清单原样保留）。
9. **券体系闭环**：设计器 6 风格 + HTML 沙箱 sanitize、持券人字段、核销流水、CSV 导入导出、Canvas 海报。

---

## 六、记忆写入规则（收尾必做）

1. 每次会话收尾：`git commit`（按文件挑，不 `add -A`）→ `bash scripts/deploy-prod.sh`（脏树会被拒）→ **追加本目录 `YYYY-MM-DD.md`**。
2. 长期有效的结论才写本文件；流水、过程、一次性数值写日志。
3. 状态类结论（生产指纹、模块数、性能数字）**必须带日期**，改了就在原处更新而不是再写一条。
4. 不允许在 WorkBuddy 工作区目录或档案库里另建记忆副本；那里只留指向本目录的一行指针。
5. **凭证只写位置不写值**：`wbpk_` / `LTAI` / `SecretId` / `SecretKey` / 密码 → 只写「见服务器 `sms.env` / `Caddyfile`」；发现明文先脱敏再合并（2026-11-25 已脱敏 4 处）。
6. **收尾跑自检**：`node scripts/memory-audit.mjs`（唯一性 / 凭证 / 入库 / 脏树 / 日志日期），FAIL 必须清零；过程记录写 `docs/sessions/`。
7. 本目录**已纳入 git**（`.gitignore`：`.workbuddy/*` + `!.workbuddy/memory/`），改错可 `git diff` 回溯。

## 菜品规格详情 V2 原生组件（2026-11-28 部署，commit d7e7c8d / v2.9.b2bf33f3）

- AI Studio 全新源码（Downloads/untitled）移植到 `src/components/customer/dishSpecSheetV2/`，替代 V1 HTML 注入；**数据仍走 buildSpecSheetModel**，adapter 折算 DishConfig（basePrice=基准价−渠道立减）
- App.tsx 三级回滚：`USE_NATIVE_DISH_SPEC_SHEET` → V2；false → V1 注入；`USE_NEW_DISH_SPEC_SHEET=false` → 老 DishDetailModal
- 活动区无真实模型整块不渲染；领券走 code；加购复用 onAddToCart；新源码无备注/选项组区块（能力集取舍）
- 验证：`.verify/v2-wired.mjs` + `v2-cart.mjs`（preview:4173 + playwright）；线上入口 index-f1qX3k-r.js

## V2 线上反馈修复：空区块 + 无图占位（2026-11-28 03:59 部署，commit cf373c4 / v2.9.d91eb924）

- **线上空壳根因**：线上菜品未配 ingredients/weightGroups 时，NativeSheet 的配料/佐料 section 无条件渲染 → 标题在卡片 0 张 → "线上端未渲染"；修复 = 两个 section 加 `length > 0` 条件
- **无图占位**：model.ts 去 5 处 `|| dish.imageUrl` 兜底（V1/V2 共用，份量/配料/佐料无专属图一律空串）；ResilientImage 占位过滤 img 专属类（mix-blend/brightness 洗淡占位）+ 图标 image；入口 index-HNrVVCC3.js
- **教训**：新 UI 移植时 section 级条件渲染必须对照"缺失即隐藏"铁律逐区检查，区块头渲染 ≠ 有数据
- 验证 `.verify/v2-noimg.mjs`（A 空数据区块隐藏 / B 全无图 6 处占位 visible）+ v2-wired 回归

## 商家端佐料/联动配置 UI（2026-11-28 11:32 部署，commit 0b5bcf1 / v2.9.33bfb521）

- **WeightGroupEditor**（新组件）：食材溯源SOP页签内，条目式编辑佐料（名称/min/max/步长/默认g/辣度模式/0g文案/图片上传 compressImageFile maxEdge320），保存写 `dish.weightGroups`——补上线上佐料区空白的根因（之前商家端零写入）
- **份量×配料联动矩阵**：DishParameterRulesModal 规格变体矩阵下方，行=配料(editIngredients)/列=份量/格=覆盖用量留空用默认，写 `variant.ingredientOverrides`；sticky 首列，min-w-max 横滚
- 验证 `.verify/merchant-wg.mjs` 全链路：新增佐料落库 ✓ / 联动落库 ✓ / 食客端佐料卡「辣椒10g」✓ / 切大份碱水面 250g→350g ✓
- **踩坑**：Playwright `addInitScript(fn, arg)` 只收单参数，双参 `addInitScript(fn, dish, SESSION)` 第二参被丢 → SESSION=undefined → localStorage 写入字面 "undefined" → 商户门禁挡死（排查半天，非 App bug）；正确写法打包对象单参
- 商家端编辑入口：菜单页菜品卡片容器内「编辑」按钮 → DishParameterRulesModal；页签「食材溯源 SOP」(ingredient_trace) /「规格变体矩阵」(variants)；保存按钮「保存并全网同步至餐车前台」
- 入口 index-BJ2SZhuC.js / md5 e361b8c38967a2cdeb204a0bb8a25251
