# 项目记忆与配置文档 (Project Memory & Guidelines)

本文档记录本项目（Urban Radar 流动餐车 GPS 极速专送平台）的核心云服务配置、部署流水线、环境变量与关键开发备忘，供开发与 AI Agent 自动读取和持久化记忆。

---

## 规则总索引（任何会话开工第一件事：读这张表）

> 本文件是**全项目公共记忆**：任何会话（人 / AI）在动手前必须过一遍本索引，按「触发时机」跳读对应章节。
> 冲突裁决：**§0 优先级最高**，其余章节与 §0 冲突时以 §0 为准。

| § | 主题 | 一句话规则 | 什么时候必须读 |
| :--- | :--- | :--- | :--- |
| 0 | 构建 / 部署唯一入口 | 一个项目、一套源码、一个站点；只走 `bash scripts/deploy-prod.sh`，禁止手工 scp/tar | **每次会话开工 + 每次发布** |
| 0·并发 | 多会话隔离 | `git status` 出现不属于自己的改动 → 立刻停手，改走任务树（`session-new.sh`） | 开工看到脏树 / 看到别人的文件 |
| 0·增量 | 增量发布原理 | 文件名=内容哈希，只传新分片；入口 index.html 最后原子切换 | 第一次发布前 |
| 0·指纹 | 构建指纹与可复现性 | 版本号只跟源码内容绑定，禁止任何构建时刻量进包 | **改 `vite.config.ts` / 依赖 / 版本逻辑前** |
| 1 | COS 静态托管 | 历史方案，**当前生产不走 COS**；`npm run deploy:cos` 只做侧验 | 看到旧文档提 COS 时 |
| 2 | 环境变量与安全 | 密钥只放本地 `.env`，`.env.example` 只留键名 | 改配置 / 接新服务 |
| 3 | 功能与权限设计 | 调试入口默认隐藏；四端（食客/商家/骑手/平台）边界不得混淆 | 动权限、动角色切换 |
| 4 | 零等宽排版铁律 | **新增代码禁止写 `font-mono` / 等线**（视觉上已被 index.css 全局中和）；数字对齐用 `tabular-nums` | **写任何 UI 前**（最常被违反） |
| 5 | UI/UX 工业极简规范 | 单排顶栏、h-8 黄金高度、圆角对称、白底分段控制器、防溢出 | 做界面 / 改布局 |
| 6 | 输入框防缩放 | 输入字号 ≥16px、编程聚焦加 `preventScroll`、禁双击放大 | 做任何表单 |
| 7 | 工作台宽度裁决 | 宽度偏好**云端优先**，禁止硬编码 88% 之类的本地默认 | 动工作台 / 表单宽度 |
| 8 | 动态图标设计 | 禁止把文字截断塞进小按钮做横向滑动找字，用图标 + 短标签 | 做工具条 / 快捷操作 |
| 9 | 双端精密控制台 | 主控胶囊形态统一；移动端高密度卡流、桌面端 12 栅格 | 做商家端页面 |
| 10 | 金额动效与格式 | 金额格式化走唯一入口；动效有前置条件与降级开关 | 动金额展示 |
| 11 | 移植保真与令牌防污染 | 移植不得改上下文；声明令牌不可被通配规则夺走；`!important` 反制；验收一条命令 | 移植参考实现 / 改全局样式 |
| 11.12–13 | 打印与出单链路 | 本机打印桥是唯一出纸通道；出单去向由统一解析器裁决 | 动打印 / 出单 |
| 14 | 版本快照与回滚 | 回滚靠 git + 服务器备份，不靠目录副本 | 想"备份一下再改"时 |
| 15 | 工作区沙箱与会话连续性 | 会话开始/结束固定流程，变更必须可追溯 | 每次会话首尾 |
| 16 | **记忆单一真源** | 活记忆只写本项目 `.workbuddy/memory/`，其他工作区/档案库只留指针 | **每次会话收尾 + 换工作区开工** |

**60 秒开工自检（照着敲）**

```bash
cd C:/Users/Public/wb-p0-ws
bash scripts/rules.sh     # ① 先看规则总索引（也可 --brief 只看四条高频红线）
git log --oneline -3      # ② 上一个会话做了什么
git status --porcelain    # ③ 有没有不属于自己的改动 → 有则走任务树（§0·并发）
# 读 §0（部署/并发/指纹）+ 本次任务相关章节（UI 必读 §4/§5/§6）
```

**规则不是靠自觉，有两道被动提醒**：

| 机制 | 触发时机 | 作用 |
| :--- | :--- | :--- |
| `bash scripts/rules.sh` / `--brief` | 随时手动；**每次部署开头自动播报** | 从 AGENTS.md 现抽索引，不会有两份说法 |
| `.githooks/pre-commit`（`bash scripts/install-hooks.sh` 安装） | `git commit` 时 | 新增代码若出现 `font-mono` 直接拦下（§4），存量 3000+ 处不挡人 |

**收尾三件套**：`git commit`（按文件挑，不 `add -A`）→ `bash scripts/deploy-prod.sh`（脏树会被拒）→ 追加 `.workbuddy/memory/YYYY-MM-DD.md` 日志。

---

## 0. 当前唯一有效的构建 / 部署方式（2026-11-19 定案，优先级高于本文其他章节）

**一个项目、一套源码、一个站点。会话只做增量小改，不产生会话版本。**

| 事项 | 定案 |
| :--- | :--- |
| 唯一开发树 | `C:\Users\Public\wb-p0-ws`（本仓库，已建本地 git，无远端） |
| 唯一产物目录 | `dist/`（每次覆盖，**禁止** `dist-日期` / `dist-会话N` / `*-final`） |
| 唯一部署入口 | `bash scripts/deploy-prod.sh`（默认**增量**发布） |
| 唯一生产站点 | `admin@8.218.78.55:/var/www/foodtruck`（HTTP only，无 TLS） |
| 版本区分方式 | **git commit**，不是目录名 / 部署槽 / 时间戳 |
| 每会话收尾 | 一次 commit（`session: <任务>`）+ 一次部署 + 一条工作日志 |

纪律（新会话开工先看这 5 条）：

1. **不复制项目**。不要新建 `wb-backup-*`、`项目-副本`、`dist-<日期>`。要回滚用 `git log` / `git checkout <commit> -- <file>`。
2. **一个会话一个 commit**。开工先 `git status`：出现不属于本次任务的改动/新文件，说明**另一个会话正在同一棵树上干活**，先停下确认，别替它提交、也别 `checkout` 掉它的文件。提交时按文件挑，不无脑 `git add -A`。
3. **部署只走 `scripts/deploy-prod.sh`**，脏树默认拒绝部署，部署后 md5 + HTTP 双校验。
4. **旧分片按代清理，不整站覆盖**。每次部署会把本代分片清单写到服务器 `/var/www/foodtruck-bak/releases/<ts>.list`，只保留最近 8 代；不在任何一代里的旧分片才删。首次切增量会做一次整站兜底备份并跳过清理。
5. **临时包只落 `%TEMP%`**，项目目录里不允许出现 `.tar.gz` 构建包（历史遗留的 `dist-deploy.tar.gz`、`ft-dist-*.tgz` 待清理）。

### 多会话并发隔离（2026-11-20 新增，出现并发时强制使用）

**三层防护链**：任务树隔离源码 → 部署锁+三点指纹隔离发布 → 增量上传只传变化分片。

- **单会话干活**：直接在主树（现状不变）。
- **发现并发**（`git status` 出现不属于自己的改动/新文件）：**立刻停止在主树改码**，改走任务树：
  ```bash
  bash scripts/session-new.sh <任务名> <dev端口>   # 建独立树 + 装依赖，例：session-new.sh fix-bottomnav 4301
  cd C:/Users/Public/wb-task-<任务名>              # 之后所有改动、构建、验证都在这棵树
  bash scripts/session-finish.sh <任务名>          # 改完 commit 后：合并回 master + 清理
  bash scripts/session-finish.sh <任务名> --abort  # 或放弃
  ```
- **主树只做三件事**：合并（session-finish 自动做）、构建、部署。不在主树编辑代码。
- 收尾硬规则：任务树不干净（有未提交改动）时 session-finish 拒绝合并——半成品不允许回主线。
- 部署永远在主树跑 `deploy-prod.sh`（脚本自带服务器锁 + 三点指纹校验 + 构建期源码指纹 + 源码新鲜度守卫，构建/上传期间被别人部署或编辑会自动中止）。
- **唯一发布入口，不许绕过**：手工 `scp`/`tar`、`npm run deploy:cos`、从其他目录直接发——一律禁止。绕过脚本等于同时放弃锁、三点指纹、新鲜度守卫三道防线，历史上两次线上回退都是这么来的。
- dev 端口约定：任务树用 4300+（4301/4302…），主树预览用 4201 起，互不抢占。

### 增量发布是怎么工作的（发布前先懂这个）

Vite 产物文件名自带内容哈希（`index-b1hm9_fh.js`、`Chat-HistoryMessageFoldBanner-CeEpamHO.js`），所以：

- **分片**：文件名相同 = 内容相同 → 远端已有的直接跳过，只传新出现的文件名。一次小改通常 5–30 个分片，几百 KB。
- **静态资源**（`img/` `fonts/` `audio/` `leaflet/` 等 258 个不带哈希的文件）：按字节数比对，变了才传。
- **入口 `index.html`**：引用串（`/assets/xxx-HASH.js` 共 200+ 条）每次构建都会变，所以**最后一步原子切换**——先 scp 到服务器临时名，再 `mv` 覆盖。切换前线上一直是旧版，中途失败不用回滚。
- **旧分片不立刻删**：还开着旧页面的用户按需加载旧 chunk 不会 404，等它自然滚出 8 代再清理。

| 命令 | 用途 |
| :--- | :--- |
| `bash scripts/deploy-prod.sh` | 构建 + 增量发布（日常） |
| `bash scripts/deploy-prod.sh --dry-run` | 只看"这次要传几个文件、多少 KB"，不上传 |
| `bash scripts/deploy-prod.sh --full` | 整站覆盖（首次接手、产物目录结构大改、增量出问题时的兜底） |
| `bash scripts/deploy-prod.sh --no-build` | 复用当前 `dist/` 直接发（构建很贵时） |

> 第 1 节「腾讯云 COS / 静态托管」是历史方案，**当前生产不走 COS**；`npm run deploy:cos` 仅在做 COS 侧验时使用，不作为发布动作。

### 构建指纹与可复现性（2026-11-20 定案，改构建配置前必读）

**一句话：版本号只能跟「源码内容」绑定，绝不能跟「构建时刻」绑定。**

为什么：Vite 的文件名 = 内容哈希。任何随构建变化的量（`Date.now()`、`new Date()`、随机 id、pid）
只要进了 bundle，同一份源码每次构建的产物名就不一样 → 「同名 = 同内容」失效 → 增量发布退化成全量。
历史事故：`v2.9.${Date.now()}` 曾让「改一个页面」变成「139 个分片换名、每次上传 7MB」。

**唯一的版本串来源**：`vite.config.ts` → `resolveBuildStamp()`，产物形如

| 状态 | 版本串 | 含义 |
| :--- | :--- | :--- |
| 干净树 | `v2.9.<hash8>` | 构建输入内容的哈希（`git ls-tree -r HEAD -- <BUILD_INPUTS>` 的 sha1 前 8 位） |
| 有未提交改动 | `v2.9.<hash8>-dirty.<diff6>` | 额外带上改动 diff 的指纹，不同改法不同号 |
| 环境变量覆盖 | `APP_BUILD_VERSION` 原值 | CI / 指定发布号时使用 |
| 无 git | `v2.9.local` | **会告警**；该产物不参与版本对比，不要拿来发布 |

`BUILD_INPUTS` = `src` / `public` / `index.html` / `vite.config.ts` / `package.json` / `package-lock.json` / `tsconfig.json`。
**只对这些路径做哈希**，所以改 `AGENTS.md`、`docs/`、截图不会让版本号和 100+ 分片重算。
⚠ 新增「影响产物的根级配置」（例如 `postcss.config.js`、新的代码生成目录）时，**必须同步把路径加进这张表**，否则版本号不跟着变。

**四条硬规则**

1. `vite.config.ts` 的 `define` 里**禁止**出现任何随构建变化的量（时间、随机、pid、机器名、路径）。
   需要展示构建时间 → 用运行时时间，不要塞进包。
2. `__APP_BUILD_TIMESTAMP__` 固定空串（全仓无消费方，留着只是噪声）。
3. 每次部署都记录**源码内容指纹 + 环境指纹**：`latest.meta` = `COMMIT TS build=v2.9.<hash8> node=<ver> lock=<lockfile hash8>`（build 必须与产物内 `__APP_BUILD_VERSION__` 逐字一致，由 `.build-version` sidecar 传递）。
   首字段必须是 commit —— 部署脚本靠它做「回退式部署拦截」的祖先校验。
4. 脏树产物**禁止上生产**。`--allow-dirty` 只用于本地排查；线上版本必须能对应一个 commit。

**发布前自检（改了构建配置 / 依赖 / 版本逻辑后必跑）**

```bash
npm run build && md5sum dist/index.html
npm run build && md5sum dist/index.html   # 两行 md5 必须完全一致
bash scripts/deploy-prod.sh --dry-run      # 无源码改动时应为：新分片 0 个 / 上传 0 KB
```

**产物 md5 与线上对不上时的排查表**

| 现象 | 判断 | 处理 |
| :--- | :--- | :--- |
| `build=` 不同 | 构建输入内容真的变了 | 正常发布 |
| `build=` 相同、`lock=` 不同 | 依赖树漂移 | 恢复 lockfile → `npm ci` → 重建 |
| `build=` 相同、`node=` 不同 | 构建环境漂移 | 用 meta 记录的 node 版本重建 |
| 版本串带 `-dirty` | 有未提交的构建输入改动 | 先 commit；不要 `--allow-dirty` 上线 |
| 版本串是 `v2.9.local` | 构建机上没有 `.git` | 在仓库内构建，或注入 `APP_BUILD_VERSION` |

**已知边界（不改，认了）**

- 「内容相同」不等于「版本相同」：只改文档不影响版本号（已做路径隔离），但改注释/空行属于 `src` 内容，仍会变一次。
- 同一份内容跨机器构建，node / 依赖版本不同仍可能产出不同哈希 —— 这是环境漂移的**可见信号**，靠 `node=` / `lock=` 对比定位，不要试图抹平。
- `git diff HEAD` 对二进制改动只记「Binary files differ」，极端情况下不同图片改动可能撞同一个 diff 指纹（实际影响：脏树版本号重复，而脏树本就不允许发布）。

---

## 1. 腾讯云静态网站托管与 COS 配置

本项目已配置腾讯云自动化静态网站构建与部署流水线。相关凭证与存储桶信息如下：

| 配置项 | 配置值 / 说明 |
| :--- | :--- |
| **TENCENT_SECRET_ID** | `<YOUR_TENCENT_SECRET_ID>` |
| **TENCENT_SECRET_KEY** | `<YOUR_TENCENT_SECRET_KEY>` |
| **静态托管存储桶 (推荐)** | `529f-static-tc100-d9gz0e2ko5929e360-1445454244` (用于网页部署，免强制下载) |
| **文件存储存储桶** | `7463-tc100-d9gz0e2ko5929e360-1445454244` (用于应用附件存储) |
| **TENCENT_COS_REGION** | `ap-shanghai` (华东·上海) |
| **🌐 网页公网直接访问地址** | `https://tc100-d9gz0e2ko5929e360-1445454244.tcloudbaseapp.com` |
| **为什么访问 COS 默认域名会强制下载** | 按照中国工信部及腾讯云安全合规政策（2024 年 1 月 1 日后），任何通过 COS 默认 `*.myqcloud.com` 域名在浏览器中打开 HTML 均会被注入 `x-cos-force-download: true` 强制下载文件；唯有通过腾讯云静态托管专属域名 `*.tcloudbaseapp.com` 或绑定已备案自定义域名才可直接渲染浏览网页。 |

### 部署命令
```bash
# 自动执行构建 (npm run build) 并增量/并发上传全量静态资产至静态托管存储桶
npm run deploy:cos
```

### 部署脚本位置
- 部署脚本：`scripts/deploy-cos.mjs`
- 环境变量：根目录 `.env` 文件（由 `.gitignore` 保护，不提交至公共仓库）
- 静态网站特性：部署脚本已配置 SPA 404 回退至 `index.html`，保障单页路由刷新正常。

---

## 2. 环境变量与安全规范

### `.env` 变量定义
```ini
TENCENT_SECRET_ID=<YOUR_TENCENT_SECRET_ID>
TENCENT_SECRET_KEY=<YOUR_TENCENT_SECRET_KEY>
TENCENT_COS_BUCKET=529f-static-tc100-d9gz0e2ko5929e360-1445454244
TENCENT_COS_REGION=ap-shanghai
```

- `.env.example` 记录变量键名供模板参考；真实敏感凭证仅保存在本地/容器 `.env` 中。

---

## 3. 核心功能与权限设计备忘

1. **开发者调试模式 (Dev Simulation)**
   - 普通用户访问：浮动调试入口（`DevFloatingDock`）默认**隐藏**，避免干扰普通用户与食客体验。
   - 开发者/管理员权限：通过顶部角色切换器底部「开发者登录」、个人中心「开发者账号登录认证」、或全局快捷键 `Ctrl+Shift+D` 唤出认证弹窗；登录后自动激活浮动调试中枢。

2. **多端协同 (Customer / Merchant / Rider / Platform)**
   - 食客端（点餐、雷达配送追踪、卡券、订单协同联络室）
   - 商家端（扫码核销台、分站打印中心、版本回滚容灾）
   - 骑手端（订单派发、状态汇报、车载 GPS 仿真）
   - 平台端（综合监控与云函数调用排查）

---

## 4. 全局排版规范铁律 (Zero Monospace / 等线)
- **绝对禁止沿用等宽等线令牌 (Zero Monospace / DengXian Token Policy)**：
  - 本项目已永久废除全站所有界面的等宽、等线字体（包括 `font-mono`、JetBrains Mono、Courier、等线等硬编码或回退）；
  - 全站排版（包括金额、微标、状态标签、UID、时间戳、代码块、个人中心、餐车动态与控制台）统一采用现代比例无衬线工控标准族（`Space Grotesk` / 系统标准无衬线），严禁任何新开发或重构代码再次引入或沿用 `font-mono`、等线等机械字体。

**执行细则（2026-11-20 补充，避免「规则与现状不符」的误判）**

1. **视觉层已强制中和**：`src/index.css` 有一条 `[class*="font-mono"] { font-family: … !important }`，
   任何带 `font-mono` 的节点实际渲染的都是系统无衬线栈，**不会再出现等宽字形**。
   所以「页面看着像等宽」不是本规则被破坏，而是别处字体栈/`!important` 冲突（按 §11.2 排查）。
2. **禁令针对「新代码」**：新增/重构的代码禁止再写 `font-mono`；数字、金额、UID、时间戳需要纵向对齐时用
   `tabular-nums`（比例字体 + 等宽数字），不要用等宽字体解决对齐。
3. **存量不清零**：全仓仍有约 3100 处 `font-mono`（历史存量，视觉无害）。禁止为此发起「全站替换」式大改——
   收益只是代码整洁，风险是满站视觉漂移；改到哪个文件就顺手清哪个文件。
4. **本次已清理**：登录门禁 / 调度雷达 / 卡片背景页签三个文件共 114 处已改为 `tabular-nums`（2026-11-20）。
5. **提交前自动拦截**：`.githooks/pre-commit` 会扫暂存区 `src/**` 的新增行，出现 `font-mono` 直接拒绝提交。
   安装一次即可（`bash scripts/install-hooks.sh`，设 `core.hooksPath=.githooks`）；新克隆/任务树要各自装。

---

## 5. UI/UX 极致美学与单排布局设计沉淀规范 (Minimalist Industrial UI Design System)

后续任何新增界面、页面重构或组件微调，AI Agent 必须严格继承并遵循以下设计哲学与布局规范：

### 1. 单排一体化调度顶栏与半透明毛玻璃弹出菜单 (Single-Row Toolbar & Minimalist Popovers)
- **严格单排布局**：所有顶部检索、筛选、排序与工具必须收拢为 `flex-nowrap items-center justify-between` 单排布局，严禁换行堆叠导致界面割裂。
- **废除原生下拉框，统一 Popover**：选择器一律采用极简弹出式菜单（Popover），杜绝任何浏览器原生 `<select>`。
- **毛玻璃与阴影标准**：弹出容器统一采用半透明高阶毛玻璃与超柔阴影：
  ```tsx
  className="rounded-xl backdrop-blur-xl bg-white/92 border border-neutral-200/90 shadow-xl shadow-neutral-950/10 p-1.5 z-50"
  ```
- **互斥展开与顺滑动效**：各 Popover 必须保持状态互斥（打开其一时自动收起其余），展开与收起使用 `framer-motion` 的 `AnimatePresence`（平滑缩放与轻微 Y 轴位移）。
- **优化触控热区**：菜单项采用宽触控区域（`px-2.5 py-2 rounded-lg`），选中态使用高透灰底微凸起（`bg-neutral-900/[0.07] text-neutral-950 font-bold`）搭配深绿对勾图标（`Check`）。

### 2. 工业黄金标尺高度与倒角绝对对称统一 (Strict h-8 & Rounded Symmetry)
- **统一 h-8 (32px) 交互标尺**：按钮、输入框、下拉触发器、微标与标签页一律严格遵循 `h-8`（32px）或外层等高约束，绝对禁止 `h-7`、`h-7.5`、`h-9` 混用导致的高低不对称。
- **严谨倒角规范**：
  - **分类筛选与折叠控制器（胶囊按钮）**：严格统一为 **`rounded-full` (极简全圆角胶囊)**，搭配 `px-3.5` 黄金比例水平内边距，提供轻盈流线型的触控体验。
  - **通用操作按键与输入单元**：统一为 `rounded-lg` (8px)。
  - **承载容器（外层卡片、弹出菜单、抽屉区块）**：严格统一为 `rounded-xl` (12px)。
  - 彻底杜绝尖锐直角（`rounded-none`）或过小倒角（`rounded`）与圆角容器产生的冲突感。

### 3. 白色极简纯净哲学与同色高亮规范 (White Minimalist & Chromatic Unity Rule)
- **绝对禁止全黑按钮背景**：页面所有交互按钮全面废除 `bg-neutral-900`、`bg-black` 等大面积厚重黑底。
- **极简胶囊按钮形态 (Capsule Pill Design)**：
  - 分类筛选条、内容折叠控制器统一采用 `h-8 px-3.5 rounded-full` 极简胶囊形态；
  - 按钮无论在激活态（Selected）还是未激活态（Unselected）均恒定保持纯白卡片基底（`bg-white`），杜绝厚重大色块或荧光色污染视觉。
- **边框、图标、文本「三位一体同色高亮」铁律**：
  - 按钮被选中高亮时，其**边框 (Border)、图标 (Icon)、文本 (Text)** 必须使用严格统一的主题高亮色，外圈配以同色超轻柔光晕（`ring-1.5 ring-offset-0`），达成绝对的视觉和谐一致：
    - **全部餐车 (All)**：翡翠绿三位一体（`border-emerald-600 text-emerald-700 ring-emerald-600/15` + 图标 `text-emerald-700`）
    - **卡券特惠 (Coupon)**：玫瑰红三位一体（`border-rose-500 text-rose-600 ring-rose-500/15` + 图标 `text-rose-600`）
    - **社群车友 (Community)**：琥珀橙三位一体（`border-amber-500 text-amber-600 ring-amber-500/15` + 图标 `text-amber-600`）
    - **专送履约 (Delivery)**：浅紫罗兰三位一体（`border-purple-500 text-purple-600 ring-purple-500/15` + 图标 `text-purple-600`）
- **配置语义化矢量图标**：分类与状态按钮统一配置 14px（`w-3.5 h-3.5 shrink-0`）的精细矢量图标（如 `Truck`, `Ticket`, `Users`, `ShieldCheck` 等），彻底废除简单粗暴的圆点占位。
- **微标与提示字段适读字号规范 (Legible Micro-Badge Font Scale)**：
  - 按钮内部或参数网格中的关键微标字段（如「老饕群」、「满50减10」、「极速专送」等福利提示）严禁使用过小字号（杜绝 `text-[9px]` 等肉眼辨识困难的微缩字）；
  - 统一约束为 `text-[11px] font-bold px-2 py-0.5 rounded-full leading-none shrink-0`，配合柔和半透主题色浅底与细边框（如 `bg-rose-50 text-rose-600 border-rose-200/80`），确保移动端触控屏上的高清晰适读性与精美呼吸感。
- **常规态与未选态规范**：
  - 采用轻质白底配合极细灰框与次级文字：
    ```tsx
    className="bg-white text-neutral-600 border-neutral-200/90 hover:bg-neutral-50 hover:text-neutral-900 hover:border-neutral-300 shadow-2xs"
    ```
  - 未选态图标采用柔和过渡色（`text-neutral-400` 或半透主题色），保持呼吸感与层次感。

### 4. 极简白底分段控制器与工控键值表单 (White Minimalist Segmented Controls & Key-Value Tables)
- **分段控制器与选项卡排布规范 (Segmented Control Layout)**：
  - **背景颜色灰改纯白**：底槽容器全面废除粗糙暗灰（如 `bg-neutral-200` 等脏灰底），统一采用极简纯白卡片（`p-1 bg-white rounded-xl border border-neutral-200/90 gap-1.5 shadow-2xs`）。
  - **取消水平均分撑满 (Zero flex-1 Stretch)**：绝对禁止对内部按钮使用 `flex-1` 强制撑满拉宽，杜绝按钮由于字符长短不一导致的机械割裂与字符被拉扯。
  - **自适应内容自动宽度 (Auto-Width & Content-Driven)**：按钮宽度一律根据内容（图标 + 文字 + 间隙）自动计算，统一配置 `w-auto shrink-0 h-8 px-3 rounded-lg`，紧凑自然。
  - **严格左对齐流式分布 (Left-Aligned justify-start)**：容器一律配置 `flex items-center justify-start overflow-x-auto scrollbar-none`，保持工业级统一视线起点。
  - **选定段与未选段微拟态**：
    - 选定段：`bg-white text-neutral-950 shadow-xs font-bold border border-neutral-900 ring-1.5 ring-neutral-900/10 rounded-lg`（或匹配业务主题色如玫瑰红、琥珀橙等）；
    - 未选段：`text-neutral-600 hover:text-neutral-950 hover:bg-neutral-50 border border-transparent rounded-lg font-medium`。
- **键值工况表单 (Key-Value Form Tables)**：
  - 抽屉内字段一律使用双列纯白工控卡片（`bg-white rounded-xl border border-neutral-200/90 divide-y divide-neutral-100/90 shadow-2xs`），内边距统一 `px-3.5 py-2.5`，核心状态（如恒温温控、履约时效）配以高透绿标与呼吸提示灯（`animate-pulse`）。

### 5. 防溢出与自适应防御 (Anti-Overflow & Viewport Resilience)
- **按钮内强制防折行规范 (Strict whitespace-nowrap & Proportional Font Defense)**：所有胶囊按钮、行动键及内部微标必须显式配置 `whitespace-nowrap`，绝对禁止任何按钮内文本发生多行转行折叠；字号与内边距需根据按钮尺寸黄金自适应（主文字 `text-[11px]~[11.5px]`，微标 `text-[10px]~[10.5px] px-1.5 py-0.5`），保证任何设备视口下均符合正常不溢出、不转行的美学显示逻辑。
- **防挤压机制**：每个横向容器中的文字节点必须设置 `min-w-0 truncate`，按键与徽记设置 `shrink-0`，确保在任何移动设备或窄视口下绝不发生水平溢出挤破。
- **横向隐形滚动**：多选项筛选条设置 `overflow-x-auto scrollbar-none py-0.5`，保障移动端滑动手感丝滑且视觉干净。

---

## 6. 全局输入框防视口放大与所见即所得硬性铁律 (Strict Zero-Zoom Input Policy)

后续任何新增界面、输入表单、所见即所得打样或参数弹窗，AI Agent 生成输入控件（`input` / `textarea` / `select`）必须严格遵循以下硬性要求，绝对杜绝点击后画面视口被强制放大：

### 1. 16px 视口防缩放基准字号底线 (Minimum 16px Font Baseline)
- **底层成因**：移动端 WebKit / Safari 与触控互动器/嵌入式预览视口在 `<input>`, `<textarea>`, `<select>` 的计算字号低于 16px 时（如常见的 12px `text-xs` 或 10px `text-[10px]`），点击聚焦会强制触发浏览器内置的自动缩放（Auto-Zoom），将整个页面/互动器比例拉伸放大，导致 UI 视口严重失真错位且普通用户无法手势缩回。
- **硬性执行**：
  - 移动端/触控视口下（`screen and (max-width: 1024px)` 或触控指针环境），输入控件基础字号**严禁低于 16px**；
  - 在组件中声明输入框样式时，必须采用 `text-[16px] md:text-xs`（或内联兜底 `style={{ fontSize: '16px' }}`）；
  - 全局已在 `src/index.css` 注入 `@media screen and (max-width: 1024px)` 强制 `font-size: 16px !important` 兜底保护网。

### 2. 代码聚焦防视口位移 (Mandatory preventScroll on Programmatic Focus)
- 所有行内编辑、所见即所得虚线框、模态弹窗或挂载时自动聚焦（如 `inputRef.current.focus()`），**必须显式传入 `{ preventScroll: true }`**：
  ```tsx
  inputRef.current.focus({ preventScroll: true });
  ```
- 绝对禁止使用裸 `focus()`，避免浏览器自动滚动页面导致互动器视口异常抖动或比例跳转。

### 3. 禁止双击误放大与滑动拉伸 (Strict touch-action: manipulation)
- 所有输入控件、容器及提交按钮必须显式添加 `touch-action: manipulation`（Tailwind: `touch-manipulation`），并保持 `-webkit-text-size-adjust: 100%`，根除横竖屏切换或连击时的文字与视口自动膨胀。

### 4. 视口元标签与双指缩放全局防护 (Strict Viewport & Gesture Defense)
- `index.html` 必须严格维护：
  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, shrink-to-fit=no, viewport-fit=cover" />
  ```
- 通过 `gesturestart` / `gesturechange` / `gestureend` 拦截手势误触，确保互动器（如 iPhone 15 Pro Max 手机壳、小票打样台、右侧独立预览列）无论在移动端真实设备还是桌面端 iframe 中均恒定保持 1:1 像素物理比例。

### 5. 所见即所得虚线交互体验规范 (Standardized WYSIWYG Dashed Box Interaction)
- **常规态**：所见即所得虚线框统一采用 `border border-dashed border-emerald-400/80 bg-emerald-50/25 rounded px-1.5 py-0.5`，配合可点击微标 `Edit3`，给予用户明确的「点击即可就地修改」视觉提示。
- **编辑态**：点击后就地展开悬浮输入框，具备绿色高亮微光晕（`ring-2 ring-emerald-500/20`），并提供「回车保存 · Esc取消」微标提示与 `onBlur` 自动提交闭环。

---

## 7. 工作台显示设置与表单内容最大宽度云端裁决铁律 (Cloud-Authoritative Workspace Width Policy)

工作台显示偏好（包括「表单内容区最大宽度屏幕占比 `contentWidthPercent`」）必须严格遵循**云端数据优先裁决**原则，严禁在本地硬编码固定默认值：

1. **废除硬编码 88 历史默认值**：
   - 历史版本曾将默认屏幕占比粗暴写死为 `88%`，导致初次进入或未配置时被锁死在 88%；现已彻底废除硬编码 `88`。
   - 默认基准策略为 `100%`（全宽流式标准），或由云端集合 `obsidian_workspace_preferences` / 用户文档中的 `workspacePreferences` 动态裁决。
2. **云端设置偏好权威下发与计算**：
   - 全站与商户工作台初始化时，必须优先调用 `fetchPrefsFromCloud()` 拉取云端偏好；
   - 一旦云端下发配置，系统必须以云端值直接确定本次工作台主表单内容区最大宽度（`maxWidth: ${cloud.contentWidthPercent}%` 或 `none`）；
   - 严禁因本地临时生成的默认时间戳阻断云端合法偏好的下发覆盖。
3. **用户主动调整的持久化闭环**：
   - 仅当用户在「⚙ 工作台显示设置」中主动拖拽滑块或点击磁吸卡片（`userModified: true`）时，才触发双轨本地即时落盘与云端异步保存，形成跨端、跨设备的闭环同步。

---

## 8. 全链路动态图标设计与废除机械滚动简化文本规范 (Dynamic Icon Design & Anti-Cramped Text Policy)

后续任何面板快捷操作、协同工具条或工作台微控单元，AI Agent 必须严格落实动态图标设计，杜绝简陋文本堆砌：

1. **废除机械横向滚动与截断简化文本**：
   - 严禁在有限视口或小尺寸按键容器中粗暴塞入截断文字或依靠 `overflow-x-auto scrollbar-none touch-pan-x` 让用户横向手势搓动找字；
   - 彻底废除机械死板的单行挤压静态文本，全面由具备专属业务意图与视觉隐喻的**高灵动动态图标 (Dynamic Icon)** 担纲第一视觉重心。
2. **业务专属动态图标微交互标准**：
   - **定位 / GPS / 泊位**：配置外扩型雷达扩散波纹 (`animate-ping`)、高透雷达光晕与实时锁位定位信标微绿灯；
   - **对讲 / 语音 / 广播**：集成动态跳动音频柱状波形 (`Audio Wave Equalizer`，交错脉冲动效) 与无线电波涟漪；
   - **拍照 / 出餐验真 / 存证**：配置光学镜头对焦框微动、光圈快门动态微旋与高辨识度闪光微标；
   - **催单 / 督办 / 紧急工单**：配置高危心跳频闪脉冲 (`Emergency Strobe Pulse`) 与电气闪电加急微标；
   - **换餐 / 报备 / 异常协作**：配置双向交互旋动流转徽记与实时状态响应；
   - **离线韧性 / 历史时间轴**：配置动态天线波纹与时间轴回卷刻度。
3. **高适读比例文字与防溢出兜底**：
   - 图标下方文本必须保证在 1:1 物理像素下清晰适读（统一 `text-[11px] font-semibold text-neutral-800 leading-tight block truncate`）；
   - 统一遵循 `rounded-xl border border-neutral-200/90 bg-white hover:bg-neutral-50 shadow-2xs` 工控纯净美学标准。

---

## 9. 全渠道供售打样主控双端解构与工业精密布局沉淀铁律 (Dual-End Precision Console & Industrial Matrix Layout Policy)

后续任何后台控制台、供售主控、多端调度面板或业务矩阵界面开发与微调，AI Agent 必须严格继承并执行本套端侧差异化布局沉淀逻辑：

### 1. 标志性主控胶囊标准形态 (Authoritative Header Capsule Standard)
- **形态与倒角**：恒定采用 `h-8 px-3.5 rounded-full` 极简全圆角流线胶囊形态，彻底杜绝方形直角或 `rounded-lg`；
- **材质与线框**：纯白卡片底色（`bg-white`）搭配纯黑精工细边框（`border border-neutral-900` 或 `border-[#1a1918]`），呈现高级机械工控与瑞士排版质感；
- **三元视觉重心**：
  1. 左侧业务矢量图标（如无线广播 `Radio`、打印机 `Printer`、调度 `Truck` 等，14px `w-3.5 h-3.5 text-neutral-950`）；
  2. 中间中文业务粗体字（如 `全渠道供售打样主控`，`text-xs font-bold tracking-tight text-neutral-950 whitespace-nowrap`）；
  3. 右侧高亮呼吸信号微标（翡翠绿实心圆点 `w-2 h-2 rounded-full bg-emerald-500 shrink-0`）。
- **移动端绝不隐藏**：在手机端与小屏视口下，该胶囊必须常驻作为第一视觉标识，绝对禁止使用 `hidden md:flex` 进行粗暴隐藏。

### 2. 移动端专属高密度工控卡片流 (Mobile-Dedicated High-Density Card Stream)
针对移动端窄视口（`< 768px`，如 375px~430px iPhone）：
- **杜绝桌面表格挤压**：严禁在手机端硬塞多列表格导致水平严重截断挤压；必须垂直重构为结构化白底卡片流（`rounded-[3px]` 或 `rounded-xl`）；
- **2×2 四宫格自适应遥测指标带**：
  - 核心指标（如餐车站网、堂食翻台、外卖履约、智能取餐柜）采用 `grid grid-cols-2 gap-2` 四宫格分布；
  - 每个指标卡支持单触控平滑折叠/展开深入遥测参数（如在网电压、信噪比、均时、温控状态），不占首屏过大空间。
- **单站点三层卡片解构**：
  1. **身份行 (Header)**：站号徽章（`01` 黑白反色）+ 站点名称 + 状态胶囊（`营业中` / `部分限流` / `休市打样`）+ 右侧工况状态码（`ONLINE` / `THROTTLED` / `HALTED`）；
  2. **总控行 (Sub-Master)**：总控电源按键（`KILLSWITCH`，支持激活微光与阻断灰调）+ 对应工况说明；
  3. **独立渠道行 (Channels)**：3列等高通道按键（堂食、外卖、自提），集成微型硬件弹簧滑块 Switch、开启状态字与席位/运力/柜体工况注脚。
- **单排一体化批处理控制条**：
  - 「全网开单」、「全线打样」、「气象熔断」在手机端必须采用等宽 3 键并列网格，白底配合主题色微标，杜绝全黑大厚底。

### 3. 桌面端 12 栅格对齐与低噪工控台 (Desktop 12-Column Precision Grid)
针对桌面端宽视口（`>= 768px` / `1280px`）：
- 自动舒展为 12 栅格对齐的工业精密监视表格；
- 表头清晰分段：站点信息（4 栅格）、总控 KILLSWITCH（3 栅格）、三通道微动效组（5 栅格）；
- 保持数据密度与极低视觉噪声。

### 4. 底部变形折叠抽屉容器规范 (Collapsible DRAWER Container)
- 底部常驻微调条：`底座遥测总线与通道负荷 [DRAWER]` + 实时滚动最新审计摘要；
- 向上轻点展开平滑抽屉：左侧 8 栅格为实时审计流水（带时间戳与状态码），右侧 4 栅格为三大通道峰值负载压力分布条。

### 5. 设计令牌延续与零等宽防缩放防护 (Tokens & Zero Monospace Unity)
- 画布与卡片严格采用 Industrial Precision Console 令牌：画布 `#F4F4F2`、卡片 `#FFFFFF`、边框 `#E2E2DF` 与 `#CCCCCC`、工控蓝 `#006494`、亮蓝 `#3BB4FE`、限流橙 `#C26D00`、报警红 `#D32F2F`；
- 全局排版彻底废除 `font-mono`，统一采用 `Space Grotesk` 与 `Hanken Grotesk` 比例无衬线工控标准字体；
- 所有输入控件在移动端严格保证 16px 防缩放基准字号底线。

---

## 10. 全局金额滚动动效与金额格式化铁律 (Global Money Counter & Money Format Policy)

全站金额展示已由**全局动效层**统一接管（`src/components/ui/GlobalMoneyCounter.tsx` + `src/utils/moneyCounterEngine.ts`），
在**首次加载界面 / 页面刷新 / 金额数值变化**时自动产生滚动动效，存量 1290 处金额**无需改动任何业务组件**。
后续任何新增金额展示必须遵守：

### 1. 金额字段条件（动效生效的前置条件）
一个字段被接管，必须**同时**满足三条（判定唯一真源：`src/utils/moneyFormat.ts`）：
- **结构**：命中 `.amount-text` / `.font-amount` / `.font-price` / `.price-text` / `.price-tag` / `.price-value` / `.currency-amount` / `.font-price-grotesk` / `[data-amount="true"]`，或 `id` 含 `Amount|Price|Subtotal|DeliveryFee|Discount|Balance|Revenue`（与 `src/index.css:426-456` 金额字体规则同源）；
- **内容**：该字段整段文本就是一个金额（`¥128.50`、`-¥120.00`、`88.5元`、裸 `128.50` 均可）——**散文中的金额不接管**（如「订单 ¥128.50 已支付」）；
- **未被排除**：不在 `[data-money-counter="off"]` / 输入框 / `code` / `pre` / `contenteditable` 子树内。

### 2. 金额格式化唯一入口
- 新增代码**禁止**再写 `` `¥${x.toFixed(2)}` `` 等内联拼装，一律使用 `formatMoney(value, opts)`（`src/utils/moneyFormat.ts`）；
- 千分位、两位小数、负数符号由该函数统一裁决；分位取整必须走 `roundToCents()`（已规避 `1.005 → 1.00` 浮点陷阱）；
- 数学运算与金额写回路径**不受本层影响**：动效只改写 DOM 文本，绝不触碰计算与存储。

### 3. 与治理层的边界（红线）
- 金额字段受 `governanceRuleEngine.ts:202` 的价格类字段规则监护（`/price|amount|fee|价/i`，10 分钟 3 次即 `sensitive` 价格篡改）；
- 因此**只允许改展示层**：任何调整金额计算、单位换算、写回逻辑的改动必须单独评估，不得借「接入动效」之名夹带。

### 4. 关闭与降级（三选一）
- 单字段/单容器：加 `data-money-counter="off"`（小票预览、对账截图、任何要求瞬时定值的区域**必须**加）；
- 全局临时：`window.__DISABLE_MONEY_COUNTER__ = true`（截图/导出前）；
- 无障碍：系统「减少动态效果」(`prefers-reduced-motion: reduce`) 自动静态化；
- 手动重扫：`window.refreshMoneyCounters?.()`（整批数据刷新后调用）。

### 5. 主角金额用显式组件
`<MoneyCounter value={n} />`（`src/components/ui/MoneyCounter.tsx`）为逐位滚轮里程表，
用于结算实付、钱包余额、KPI 大数字等**主角金额**；它已带 `data-money-counter="off"`，不会被全局层二次接管。
尺寸全部用 `em`，可直接嵌入任意字号容器；必须保留 `data-amount="true"` 以继承 Space Grotesk + `tabular-nums`。

---

## 11. 参考实现移植与全局令牌防污染铁律 (Port Fidelity & Token-Pollution Defense)

> 完整方法论见 **`FRONTEND-PORT-VERIFICATION-METHODOLOGY.md`**（编号 MTH-FE-2026-001）；
> 可执行防回归闸门见 **`.verify/guard-token-pollution.mjs`**。
> 本节只列**强制约束**，Agent 在移植外部工程 / 参考实现时必须遵守。

### 1. 上下文保真律（第一定律）
**任何验证结论的有效性，不超过其运行环境与生产环境的一致程度。**
搭临时验证入口时，必须逐项复刻生产上下文：**祖先容器类名链**（尤其 `.merchant-workspace-readable` 这类全局 CSS 钩子）、
`<head>` 全部字体/样式外链及顺序、视口尺寸与 DPR、CSS 注入顺序。
缺任一项，验证即从"该有的都有"退化为"我拆掉的东西都没问题"——**结构性假阴性**。

### 2. 声明的图标字体令牌不可被通配规则夺走（本次事故根因）
- **事故机理**：`src/index.css` 的 `.merchant-workspace-readable *` 给工作台内**每个元素**强设 `font-family`，
  与 Google Fonts 的 `.material-symbols-outlined` **特异性相同 (0,1,0)**，而应用 CSS 包在 `index.html` 字体 `<link>` **之后**注入 → 应用规则胜出
  → 连字 `liga` 失效 → 图标退化为 `grid_view`/`tune`/`radar` 纯文本（实测宽度 **20.0px → 93.9px**，+370%），
  并因文本超宽把单排工具条挤爆产生**压字重叠**。
- **强制约束**：任何新增的**后代通配 / 属性通配选择器**（`X *`、`X [class*=...]`）**禁止**设置 `font-family`。
  确需全站统一字体时，只作用于宿主自有的语义容器类。
- **保护网必须常驻**：`.material-symbols-outlined` / `[class*='material-symbols']` 的 `font-family: 'Material Symbols Outlined' !important`
  不得删除；`!important` 是必需的——**非 important 规则永远输给 important，提高特异性也无用**。

### 3. `!important` 反制规则
- 面对宿主 `!important` 污染，**必须自己也上 `!important`**，再靠**特异性**分高下（双方均 important 时高特异性胜）。
- 修复任何"旧规则放大了新界面"的问题，一律采用 **`.宿主容器 .新界面根 .受影响utility`** 三段式（特异性 (0,3,0)）**子树豁免**，
  **严禁**直接修改旧规则——那会破坏既有界面的可读性策略，属回归。
- 豁免范围由**源工程实际用量分布**界定（先 `Group-Object` 统计），不得凭"看起来该豁免什么"决定。
- `line-height: inherit !important` 是"还原为不存在该覆盖规则"的精确写法（Tailwind preflight 以无单位数 1.5 继承）。

### 4. 零遗漏的可证伪标准
「完全部署」只能由图论证明：从入口传递解析 import，**不可达文件 − 预期入口孤儿 == 0**。
- 审计的**资源类型集合必须显式穷尽**（曾因只收 `.tsx/.ts/.css` 而漏掉 `index.html`，真问题恰好藏在盲区）；
- 源工程独立入口（`main.tsx`、`index.css`）必须显式白名单，否则误判为遗漏。

### 5. 验收期望值禁止臆造
验收脚本的全部期望值**必须从源码正则提取**，不得凭记忆书写（本次因臆造文案产生 4 组假失败）。
条件分支文案（`isCollapsed ? A : B`）须确认其目标分支在**当前初始状态**下是否渲染。

### 6. 先怀疑检测器，再怀疑产品
任何"发现"在成为结论前，必须先回答"这会不会是我的测量方式造成的？"。已归档 7 类误报（臆造期望值、条件分支误判、
错误等价假设、审计盲区、检测器把合法结构当缺陷、工具默认行为、harness 缺件），详见方法论 §3。
典型：Chrome headless **最小窗口宽度 500px**（请求 390 宽时按 500 渲染、按 390 裁切，看起来像溢出）；
`document.getAnimations()` 才是动效运行的真源，静态 CSS 有 `@keyframes` 不等于浏览器在跑。

### 7. 验收：一条命令（每次修改后固定执行）
```powershell
npm run verify:all        # 全量 8 道闸门：tsc + build + 令牌闸门 + SSR 结构 + 保真探针 + 设备链接 + 真点击命中 + 出单去向路由（约 151s）
npm run verify:fast       # 跳过 build（约 100s）
npm run verify:click      # 只跑真点击命中闸门
node .verify/dispatch-routing-e2e.mjs --shot   # 出单去向路由 + 绑定/解绑（并出截图）
```
任何一项不达标即整体 FAIL。编排器会**自动比对 tsc 基线**（首跑落盘 `.verify/verify-baseline.json`，
本项目基线 166），错误数增量即判回归。

修复必须**同时**证明两件事：新界面达标（`degradedIcons=0`、`overflowingElements=0`、`textOverlaps=0`、
字号逐位对齐基线）**且**旧界面零回归（`.merchant-workspace-readable` 内旧组件仍保持 11/11.5/12.5px 放大）。

### 8. 闸门自身必须反向验证（否则是假保证）
"我已经反向验证过了"可能是**空转的**。本次实测：为验证探针而摘掉保护网的 `!important`，探针**仍 PASS** ——
因保护网位于 `index.css` 末尾，同特异性下源码顺序仍使其获胜，**注入根本没改变行为**。
**强制动作**：注入后**必须先看到指标发生位移**，再谈"闸门抓到了"。
有效注入示例：令图标 `font-family: inherit !important`（复现事故机理）→ `degradedIcons` 66、exit=1；
还原 → 全零、exit=0。详见方法论 §3 第 8 类误报与 §5 反向验证章节。

### 9. 3D 翻面 / 共面叠层必须做「命中互斥」（2026-09-27「点击不生效」事故）

- **事故机理**：3D 翻面卡的正/背两面都是 `absolute inset-0`（**同一矩形、共面**）。
  `backface-visibility: hidden` **只影响绘制，不影响命中测试**；浏览器在共面同级元素间按 **DOM 顺序**裁决
  → 命中永远落在**正面**，背面上的全部硬件按键（测试出单 / 切刀复位 / 进纸5mm）真人点不动：
  无动效、无日志、无 Toast、无网络请求。实测 `elementFromPoint` 采样 **0/5**。
- **强制约束**：任何共面/翻面叠层的**非当前可见面**必须**同时**关闭两层：
  1. `pointer-events: none`（样式层）；
  2. `inert`（属性层；React 19 支持 `inert={boolean}`）—— 它同时移出**命中测试、焦点顺序、无障碍树**。
  只写 `backface-visibility` 视为**未修复**。实测 `inert` 单独即可挡住共面正面，两层都保留以兼容旧内核。
- **反向测试必须逐层拆**：只反制 `pointer-events` 时闸门**仍会全绿**（`inert` 还在挡）。
  多层防御的修复，反向注入要拆到**指标真的位移**为止，否则又是一次"反向测试空转"。
- **禁止用 `el.click()` 证明"可点击"**：它绕过命中测试，只能证明**处理器存在**。
  判定可达性必须走 `document.elementFromPoint(点位)` + 在命中元素上派发事件（`npm run verify:click`）；
  3D 投影下元素是**梯形**而 `getBoundingClientRect()` 是**外接矩形**，故必须**多点采样**，
  且状态判定要读 **computed `transform`**（几何真源）而非 `pointer-events`。
- **两条断言分属两个工具，勿混用**：`action-audit.mjs`（`el.click()`）→ "处理器是否存在"；
  `click-probe.mjs`（命中测试路径）→ "用户是否点得到"。
- **保真度阶梯（L1 < L2 < L3）**：`el.click()` ＜ `elementFromPoint`+派发 ＜ **CDP `Input.dispatchMouseEvent`**。
  涉及「用户到底看到什么」的争议，**一律用 L3 仲裁**（`node .verify/real-input-probe.mjs`）。
  实测教训：L2 报「全部可达且有反应」而用户仍报障，最终查明是 L2 探针**自身的测量缺陷**
  （相对/绝对时间戳混用使「新增文本」恒为空；按标签+下标定位在状态变化后错位）。

### 10. 本机打印桥是「出纸」的唯一稳定通道（2026-09-27 补齐）

- **事实**：USB 打印机的端口一旦被 Windows 装成打印机，spooler 即持有它 → 浏览器 WebUSB
  `claimInterface` **必然失败**；蓝牙 BLE 每次刷新都要重新授权。**GDI 经本机打印桥（`127.0.0.1:17778`）
  走 Windows 打印队列，是唯一能稳定出纸的通道**，且不受页面安全上下文限制。
- **强制约束**：任何「让纸出来」的能力，落点必须是 `connectionType: 'bridge'` + `windowsPrinterName`（Windows 队列名）。
  `resolveChannel` 中 `bridge` 的判定**必须排在 `deviceIp` 兜底之前**，否则残留 IP 会把 GDI 打印机误判成网口
  （跑去连 9100，而 GDI 机根本不听那个端口）。`addressOf` 同理必须优先返回队列名。
- **诚实边界**：GDI 只能打「排版好的整张样张」，**无法注入切刀 / 走纸 / 蜂鸣等 ESC/POS 裸指令** ——
  这类按钮在 bridge 信道必须**明确拒绝**（`BRIDGE_UNSUPPORTED_MESSAGE`），不得假报成功。
- **绑定入口**：配对弹窗第 5 个页签「本机打印桥」（`PairModal` → `listBridgePrinters()` 真实枚举 → 登记为已链接设备
  → 自动建虚拟接口并写入 `windowsPrinterName`）。

### 11. 演示配置与真机必须一眼可辨

`INITIAL_PRINTER_STATIONS` 是**工程默认演示数据**（`192.168.1.101` / USB / BLE 这类不存在的设备）。
用户在这些卡片上点「测试出单」永远只会得到诚实的失败提示 —— 这**不是**"点击不生效"，
而是"没绑定真机"。凡涉及「点了没反应」的报障，先分清这三种截然不同的状态：

| 状态 | 现象 | 判定方式 |
| :--- | :--- | :--- |
| **点不到** | 无动效、无 Toast、无请求 | L3 命中测试；本次事故即此类 |
| **点了被拒** | 有熔断动效 + 琥珀/红色 Toast 说明原因 | 信道能力边界（USB/GDI 不支持该指令） |
| **点了失败** | 有动效 + 红色 Toast 含真实错误 | 目标不可达（IP 不存在 / 桥离线） |

### 11.12 出单去向必须由「统一解析器」裁决，不得各写一套（2026-09-27）

- **唯一真源**：`printClusterV2/bridge/dispatchTarget.ts` 的 `resolveDispatchTarget()`。
  判定顺序恒为 **接管优先 → 自身绑定 → 都没有则弹决策口**。
  **手动按钮与自动派单必须共用它** —— 此前两套逻辑已漂移出两个真实缺陷
  （手动完全无视接管；自动派单的接管分支不认识 `'bridge'`，总控绑本机桥后自动失败、手动反而能打）。
- **`needs-decision` 时零网络请求**：未指定去向**不试探、不乱打**，转而弹三选一决策口
  （交给单机总控 / 自主绑定真机 / 先不打印），选完①或②**自动重放**刚才那次动作。
- **绑定即同步信道**：`boundDeviceId` + `connectionType` + `windowsPrinterName` **必须同时写**；
  只写 `boundDeviceId`，`resolveChannel` 会用残留 `deviceIp` 兜底把本机桥误判成网口（已实测踩到）。
- **解绑只断"去向"**：`stationType` / `categoriesHandled` / `name` **原样保留**；解绑接管总控 ⇒ **接管自动解除**。
- **移除设备必过引用守卫**（`removeLinkedPrinterGuarded`），断言必须**双向**（被引用拒绝 **且** 无引用成功）。
- **接管总控自身是"承接方"**：其去向解析恒为 `via=self`，**不得出现自指**。
- **接管机不可用时绝不降级到其他档口**（既有决策）：宁可停发并红色告警，也不制造账实不符。

### 11.13 出单信道层已收敛为 `stationTicketDispatch.ts`（2026-09-28 二、三批收尾）

- **一张单子怎么送到某台档口只有一处实现**：`src/utils/stationTicketDispatch.ts` 的
  `dispatchOrderToStation()`。自动派单（`autoPrintDispatcherEngine`）与手动按钮共用；
  信道判定复用 `resolveChannel`，手动/自动在结构上不可能再漂移。
- **网口 / WiFi = 桥代连 TCP RAW 优先，失败降级老通道**：首选 `printTcpRawViaBridge()`
  （`/api/print type:'tcp-raw'`），桥不可用时降级 `sendBytesToNetworkOrWifi()`（HTTP RAW 直连），
  两次都失败如实报错——**不再出现"头注释说走桥、代码实际直连"的文档与实现脱节**。
- **引用计数可见**：总控卡选择器设备行显示「被 N 个接口引用」，与引用守卫共用
  `stationsReferencingDevice` 一处实现。
- **探针正则陷阱**：`.verify/*.mjs` 的页面脚本整体处于模板字面量内，正则里的反斜杠 d
  会被外层吞成 d——正则一律用 `[0-9]` 这类无反斜杠写法，且注释里**禁止出现反引号**。

---

## 14. 版本时间快照与副本退回兜底铁律 (Version Time-Snapshot & Rollback Fallback Policy)

本项目权威工作区为 `C:\Users\Public\WBShared\流动餐车-UrbanRadar-3210基准版`，目录结构恒定：

- `项目主线/` —— 当前唯一工作副本（dev / 构建 / 一切改动只发生在这里）
- `快照存档/` —— 版本时间快照（只读副本，退回兜底专用）
- `快照登记册.md` —— 命名规范与每次快照登记（位于工作区根，不随快照复制）

任何 AI 会话对 `项目主线/` 做出改动，必须遵守：

1. **改前必拍**：改动前先整目录复制到 `快照存档/`，命名 `v{YYYYMMDD-HHMMSS}_改前_{主题}`（时间戳取系统时钟，24 小时制精确到秒）。
2. **改后即拍**：一批改动完成并通过验证（至少 `npx vite build` 成功）后再拍 `v{YYYYMMDD-HHMMSS}_改后_{主题}`。
3. **标签语义**：`基线`（入库/里程碑级，永久保留）、`改前`/`改后`（常规变更括号）、`实验`（高风险试探；失败立即以改前快照覆盖回 `项目主线/`）。
4. **命名禁令**：时间戳段禁止 `:`（Windows 非法字符）；字段间用半角下划线 `_`；主题用短中文短语（≤12 字，不含空格）。
5. **登记**：每次快照在 `快照登记册.md` 追加一行：时间 / 快照名 / 触发原因 / 改动摘要 / 验证结论。
6. **退回兜底**：回退 = 用快照整目录覆盖 `项目主线/`（robocopy /MIR 或先清后拷），并在登记册记录「已回退至 vX」；快照目录**只读**，严禁直接改快照内代码。
7. **保留策略**：`改前/改后` 保留最近 10 个，`基线`/`里程碑` 永久保留；清理超龄快照前必须先经用户确认。
8. **回退必须可逆**：执行任何回退前，必须先给当前 `项目主线/` 拍 `v{ts}_改前_回退至vX` 快照——回退本身也是一次变更，永不允许不可逆覆盖。
9. **回退后重建运行态**：快照只含源码（不含 node_modules / 构建产物），回退后必须按 lockfile 重装依赖并跑 `npx vite build --base=/` 验证通过，回退才算完成。
10. **敏感文件永不入快照**：拍快照一律附加 robocopy `/XF .env *.pem *.key` 并排除密钥类文档；快照存档位于公共共享目录（`C:\Users\Public`），严禁任何真实凭证进入快照；引入新的敏感文件类型前，先在登记册更新豁免清单。
11. **拍快照前置条件与核对**：确保无进行中的 build/dev 写盘操作；拍完立即核对 robocopy 摘要（Copied 数 = 主线文件数、FAILED = 0）；同秒重名时快照名追加 `-2` 后缀。

---

## 15. 工作区沙箱与会话连续性铁律 (Workspace Sandbox & Session Continuity Policy)

> ⛔ **本节已废止（2026-11-25）**：其中的「拍整目录快照」「写 `会话记录/`」「更新 `快照登记册.md`」均在只读档案库内，且快照流程已于 2026-11-19 被 git + 增量发布取代。
> **一律以 §0（构建/部署/并发）与 §16（记忆单一真源）为准**；本节仅作历史沿革保留，不要照它执行。

### 1. 隔离沙箱（硬边界）
- 本项目一切文件操作（创建 / 修改 / 删除 / 移动）**仅限** `C:\Users\Public\WBShared\流动餐车-UrbanRadar-3210基准版\` 文件夹内部；
- **禁止跨文件夹**在边界外创建或修改任何文件；其他项目只可读取参考，需落盘的内容一律写回本项目；
- 临时文件 / 脚本放本项目 `.tmp/` 下，会话结束前清理；本节与第 14 节配合执行。

### 2. 会话连续性（每次会话必须执行的固定流程）
- **会话开始（Step 0，先于一切改动）**：
  1. 读取 `快照登记册.md` 最新条目 + `会话记录/` 最近 1–2 份 → 继承需求背景与文件状态；
  2. 拍会话快照：`v{YYYYMMDD-HHMMSS}_会话_{需求主题}`（主题 = 本次会话需求说明或新增功能内容，≤12 字；完整需求写进会话记录）；
  3. 会话快照兼作本次会话的改前兜底点（若主线与最新快照完全一致，登记「沿用 vX」可免拍）。
- **会话结束**：写 `会话记录/会话-{序号}_{主题}.md`（继承自 / 本次需求 / 拍得快照 / 改动清单 / 验证结论 / 结束状态与遗留），并更新 `快照登记册.md`。

### 3. 变更可追溯（快照信息标注要求）
- 每个快照必须能独立回答「为什么变、变了什么」：命名主题给结论，登记册与会话记录给完整需求说明与改动范围；
- 会话内每次代码改动仍按第 14 节 `改前/改后` 括号执行，验证至少 `npx vite build` 通过。

### 4. 沙箱内目录职责（恒定）
- `项目主线/` —— 唯一工作副本；`快照存档/` —— 只读快照；`会话记录/` —— 跨会话对话与状态记录；`快照登记册.md` —— 规范与登记（工作区根，不随快照复制）；`.tmp/` —— 临时文件与会话锁（工作区根，永不入快照，会话结束前清理）。

### 5. 评审补充兜底（2026-09-28 会话-01 评审新增）
- **并行会话锁**：会话动手前在工作区根 `.tmp/会话锁.json` 写入 `{会话号, 时间, 执行者}`；若发现未过期锁（<2 小时）→ 停止操作并请用户裁决；锁龄 >2 小时视为孤儿锁，可接管并登记。
- **孤儿快照**：会话开始若发现「有会话快照但无对应会话记录」→ 标记为孤儿快照，如实登记并请用户确认当时状态，禁止静默当作最新基线。
- **验证分级**：代码改动 = `npx vite build --base=/` 必跑 + `tsc --noEmit` 结果记录；纯文档/治理改动 = robocopy 核对 + 登记即可，不强制 build。
- **边界外唯一白名单**：WBShared 根 `README-目录说明.md`（全目录治理文件，由用户或经用户确认的会话维护）。除它以外的一切边界外写入均属违规。
- **执行者可追溯**：会话记录与登记册含「执行者」字段（账户名 / agent 标识），多账户（如 wb-second / wb-third）共用共享目录时可定位操作来源。
- **快照一致性顺手审计**：会话开始核对「快照存档文件夹数」与「登记册有效行数（含沿用备注）」是否一致，不一致先查明再动手。
- **磁盘水位**：快照存档所在盘剩余空间 <5GB 时暂停拍快照，请用户确认清理后再继续。
- **单点风险声明**：快照存档与主线同盘（C:），极端整盘故障无兜底；`基线`/`里程碑` 快照建议不定期镜像一份到其他物理盘（如 D 盘源副本区），执行前经用户确认。

---

## 16. 记忆单一真源（2026-11-25 用户定案，优先级同 §0）

**一句话：不管新建会话还是写项目记忆，一律只写本项目内这一份。**

| 事项 | 定案 |
| :--- | :--- |
| 唯一活记忆 | `C:\Users\Public\wb-p0-ws\.workbuddy\memory\`（`MEMORY.md` 长期结论 + `YYYY-MM-DD.md` 流水） |
| 只读档案 | `WBShared\流动餐车-UrbanRadar-3210基准版\`：查历史取证用，**不改不写** |
| 历史记忆（停更） | `C:\Users\sfuu0\WorkBuddy\2026-10-11-15-13-45\.workbuddy\memory\`：只读，结论已并入本项目 `MEMORY.md` 第五节 |
| 其他 WorkBuddy 工作区目录 | 只允许放**一行指针**（指向本项目记忆目录），不得复制内容 |

**执行规则**

1. 会话开工：先读本仓库 `.workbuddy/memory/MEMORY.md`；需要历史细节再去只读档案库。
2. 会话收尾：`git commit`（按文件挑）→ `bash scripts/deploy-prod.sh` → 追加 `.workbuddy/memory/YYYY-MM-DD.md`。
3. 长期有效结论才写 `MEMORY.md`；流水、过程、一次性数值写当天日志。
4. 状态类结论（生产指纹、模块数、性能数字）**必须带日期**；变化时在原处更新，不追加第二条互相矛盾的记录。
5. 发现别处存在第二份"记忆"→ 合并进本目录，原处改指针，**不要两边同时维护**。
6. 日志按真实日期建文件；历史遗留的 `2026-11-20.md` 允许继续追加到本轮工作结束，之后按日拆分。
7. **凭证只写位置，永不写值**：`wbpk_` / `LTAI` / `SecretId` / `SecretKey` / 密码 / token 一律只写「见服务器某文件」（如 `/opt/foodtruck/sms.env`、`Caddyfile`）。发现记忆或文档里有明文 → **先脱敏再合并**，并在当天日志记一笔。2026-11-25 已脱敏旧库 2 处、档案库 2 处。
8. **并发写纪律**：日志只追加（`>>` 或文末追加），禁止整文件重写；`MEMORY.md` 只在会话收尾由单一会话更新。两条改动冲突时用 `git diff` 人工合并——记忆已纳入版本控制，可回溯。
9. **过程文档归宿**：会话级过程记录写项目 `docs/sessions/`，不写档案库；档案库 `03-文档/会话记录/` 已冻结为历史。
10. **定期自检**：`node scripts/memory-audit.mjs`（唯一性 / 凭证 / 入版本库 / 脏树 / 日志日期），会话收尾或换工作区时跑一次。





