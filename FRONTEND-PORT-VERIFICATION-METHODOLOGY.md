# 前端移植与污染修复方法论 (Frontend Port & Pollution-Repair Methodology)

> **编号**: MTH-FE-2026-001
> **沉淀时间**: 2026-09-27
> **适用场景**: 把外部工程 / 参考实现（下称「源工程」）1:1 移植进本项目宿主壳，并对宿主既有的
> 全局 CSS、令牌体系、容器上下文做污染取证与修复。
> **实战来源**: `printClusterV2`（档口小票拆单打印新版）全量移植 + 图标字体乱码根治。
> **配套可执行闸门**: `.verify/guard-token-pollution.mjs`

---

## 0. 一句话结论

> **移植的验收难点不在「源工程写得对不对」，而在「我以为的运行上下文是不是真的运行上下文」。**
> 本次两轮误判（断言"图标正常"、断言"没有溢出"）**全部**源于验证环境与生产环境不一致，
> 而非源工程缺陷。故本方法论把「上下文保真」置于一切验证之上。

---

## 1. 第一定律：上下文保真律 (Context Fidelity Law)

**任何验证结论的有效性，不超过其运行环境与生产环境的一致程度。**

实战教训（两条，均为真实误判）：

| 我的验证环境 | 生产环境 | 导致的错误结论 |
| :--- | :--- | :--- |
| 临时入口直接挂 `PrintClusterV2` | 被 `MerchantSystemView.tsx:2274` 的 `.merchant-workspace-readable` 包裹 | 「真实应用里图标正常」❌ |
| 临时入口 `<head>` 无字体 `<link>` | 根 `index.html` 有 `Material Symbols` + `Space Grotesk` | 「越界是 harness 伪影，与产品无关」❌ |

**推论（强制动作）**：搭任何临时验证入口时，必须**逐项抄写**生产环境的：
1. **祖先容器类名链**（含全局 CSS 钩子类，如 `.merchant-workspace-readable`）；
2. **`<head>` 全部字体 / 样式外链**（顺序也要一致）；
3. **视口尺寸与 DPR**；
4. **全局样式包的注入顺序**（`index.html` 里的 `<link>` vs 打包后的 CSS chunk）。

> 缺任何一项，验证就从「该有的都有」退化为「我拆掉的东西都没问题」——这是**结构性假阴性**。

---

## 2. 六阶段方法论 (S0 → S5)

### S0 · 污染源普查 (Pre-Port Pollution Census) — **移植之前做**

源工程是"外来基因"，与宿主既有全局规则必然冲突。**在挂载之前**先扫，成本最低。

```powershell
# 1) 宿主全局规则普查：找出所有会无差别命中后代的通配/属性选择器
Select-String -Path "src\index.css" -Pattern "\*\s*\{|\[class\*=|\[id\*=" -Context 0,3

# 2) 宿主 !important 普查（这些是无法用特异性战胜的，只能用 !important 反制）
Select-String -Path "src\*.css","src\**\*.css" -Pattern "!important"

# 3) 源工程违规普查（项目铁律：零等宽 / 禁原生 select / 16px 输入底线）
Get-ChildItem $SRC -Recurse -File -Include *.tsx,*.ts,*.css |
  Select-String -Pattern "font-mono|JetBrains|Courier|Consolas|等线|monospace|<select"
```

**本次实战产出**：宿主存在 `.merchant-workspace-readable *`（后代通配 font-family）与
`!important` 字号放大四条；源工程存在 18 文件 60+ 处 `font-mono` 与 1 处原生 `<select>`。

**判定原则**：
- 宿主规则 **命中面 ⊇ 源工程根** → 必须预设豁免策略（S4）；
- 源工程违规 → 按项目铁律**删除**而非改名（改名会制造重复项，如字体档位出现两个 `Space Grotesk`）。

---

### S1 · 零遗漏可达性审计 (Reachability Audit) — 用图论代替感觉

「0 遗漏部署」不能靠眼看。做法：**从入口文件传递解析 import，证明每个文件都参与渲染**。

```ts
// .verify/visual-check.tsx 核心逻辑
const EXTS = ['.tsx', '.ts', '.css', '/index.tsx', '/index.ts'];
const visited = new Set<string>();
(function traverse(file) {
  if (visited.has(file)) return;
  visited.add(file);
  const re = /(?:from\s*|import\s*\(?\s*)['"]([^'"]+)['"]/g;
  let m; while ((m = re.exec(read(file)))) {
    const r = resolveImport(file, m[1]);   // 相对路径 + 补全扩展名
    if (r) traverse(r);
  }
})(path.join(SRC, 'App.tsx'));
```

**判定**：`不可达文件 − 预期入口孤儿 = 0`。
预期孤儿 = 源工程的独立入口（`main.tsx`、`index.css`）—— 它们被宿主挂载层取代，**必须显式白名单**，否则会被误判为遗漏。

> **⚠️ 审计盲区教训**：首次实现只收集 `.tsx/.ts/.css`，**漏掉了 `index.html`**，
> 而"字体外链缺失"这个真问题恰好藏在盲区里。
> **穷尽性要求**：扩展名集合必须显式枚举覆盖**全部**资源类型，或改为遍历全部文件后按需跳过。

---

### S2 · 真值驱动验收 (Truth-Driven Acceptance) — 禁止臆造标记

**本次最严重的自伤**：验收脚本的期望值是**我凭记忆写的文案**，与源码不符，导致 4 组假失败。

| 我臆造的标记 | 源码真值 | 后果 |
| :--- | :--- | :--- |
| `高密度` | `表单列表` | 假失败 |
| `走纸` | `测通全网` / `切纸巡检` | 假失败 |
| `四维遥测指标` | `集群核心运行指标 (4-NODE TELEMETRY)` | 假失败（该文案只存在于收纳态分支） |

**正确做法**：期望值一律**从源码正则提取**，再比对渲染产物。

```ts
// 例：视图名真值来自 Toolbar.tsx 的数组字面量
const viewLabels = [...toolbar.matchAll(/\{\s*id:\s*'[a-z0-9_]+',\s*label:\s*'([^']+)'/g)]
  .map((m) => m[1]);
check('三视图切换（真值）', viewLabels);
```

**并集原则**：条件分支（`isCollapsed ? A : B`）会使字面量只在某一态出现。
断言前必须确认该分支在**当前初始状态**下是否渲染；否则应选择**默认态**的文案。

---

### S3 · 上下文保真探针 (Context Fidelity Probe) — A/B 对照实验

**定位污染根因的决定性手段**：把**同一个探针元素**分别放进「疑似污染容器内」与「容器外」，
对比 computed style 与几何宽度。宽度是判别图标字体是否失效的**完美判据**（真字形宽度 ≈ 字号）。

```tsx
// 工作台外（基线）
<div id="baseline"><span className="material-symbols-outlined" style={{fontSize:20}}>grid_view</span></div>
// 工作台内（疑似污染）
<div className="merchant-workspace-readable" id="inside">
  <span className="material-symbols-outlined" style={{fontSize:20}}>grid_view</span>
</div>
```

```js
// 读数：font-family / font-size / line-height / 几何宽度
`${id}: font="${g(el).fontFamily.split(',')[0]}" size=${g(el).fontSize} lh=${g(el).lineHeight} w=${el.getBoundingClientRect().width}`
```

**本次实测（修复前）**：

| 位置 | computed font-family | 宽度 |
| :--- | :--- | :--- |
| 工作台外 | `Material Symbols Outlined` | **20.0px** ✅ |
| 工作台内 | `Space Grotesk` | **93.9px** ❌ (+370%) |
| `.pcv2-root` 内 | `Space Grotesk` | **93.9px** ❌ |

**关键副产品**：探针同时采集了 `text-[8px]~[11px]` 的**未污染基线**
（8px/12px、9px/13.5px、10px/15px、11px/16.5px），
使后续豁免可以写成**精确值**而不是猜测值 —— **先测基线再写修复**。

---

### S4 · 层叠取证与修复 (Cascade Forensics & Repair)

#### 4.1 特异性与 `!important` 判定表

| 场景 | 胜负规则 | 本次实例 |
| :--- | :--- | :--- |
| 同特异性，均非 important | **源码顺序后者胜** | 宿主 `.merchant-workspace-readable *` (0,1,0) vs CDN `.material-symbols-outlined` (0,1,0)；宿主 CSS 包后注入 → 宿主胜 |
| 一方 `!important`，另一方非 | **`!important` 恒胜**（与特异性无关） | 图标保护网用 `!important` 夺回字体 |
| 双方 `!important` | **特异性高者胜**，同则后者胜 | 豁免规则 (0,3,0) 压过旧规则 (0,2,0) |

> **推论**：面对宿主的 `!important` 污染，**不能靠提高特异性**（非 important 永远输给 important），
> **必须自己也上 `!important`**，再靠特异性分高下。

#### 4.2 修复三件套（本次落地）

```css
/* ① 全局保护网：以 !important 夺回被通配规则抢走的字体令牌，并自带连字开关，
      使项目不再依赖 CDN 样式表的层叠顺序。刻意不设 font-size/line-height，尺寸交还给源工程。 */
.material-symbols-outlined,
[class*='material-symbols'] {
  font-family: 'Material Symbols Outlined' !important;
  font-feature-settings: 'liga';
  -webkit-font-smoothing: antialiased;
}

/* ② 子树豁免：更高特异性 + !important，仅作用于新界面根，旧界面策略零回归 */
.merchant-workspace-readable .pcv2-root .text-\[9px\] { font-size: 9px !important; }
.merchant-workspace-readable .pcv2-root .text-\[9px\] { line-height: inherit !important; }

/* ③ 继承基准还原：无 !important，靠特异性取胜（旧规则本身无 !important） */
.merchant-workspace-readable .pcv2-root { font-size: 16px; }
```

> **`line-height: inherit` 的语义**：未污染基线中 line-height 恒为 1.5×字号
> （Tailwind preflight 的 `line-height: 1.5` 以**无单位数**继承 → 每个元素按自身字号重算）。
> `inherit` 精确复现"不存在该覆盖规则"时的行为，优于拍一个绝对值。

#### 4.3 污染面穷尽封闭 (Exhaustive Closure)

修复后必须**枚举所有命中该容器的规则**，确认没有漏掉的属性通道：

```powershell
# 抓取目标容器的全部规则体，检查除已知属性外是否还有 color/background/padding/margin 污染
Select-String -Path "src\index.css" -Pattern "merchant-workspace-readable" -Context 0,6
```

**本次结论**：该块只改 `font-family` / `font-size` / `line-height` 三个属性，无颜色/背景/内边距污染 → 污染面封闭。
该块还命中 `text-xs` / `font-label-*` / `text-label-*` / `font-body-sm` / `text-body-sm`，
但**源工程这些类的用量为 0** → 无需追加豁免。

> **原则**：豁免范围由**源工程实际用量分布**决定，不由"看起来该豁免什么"决定。
> 先统计：`Get-ChildItem $SRC -Include *.tsx | Select-String "text-\[(\d+)px\]" | Group-Object`。

---

### S5 · 回归与封堵验证 (Regression & Closure)

修复必须证明**两件事同时成立**：

1. **新界面达标**：`degradedIcons=0/70`、`overflowingElements=0`、`flowOverlaps=0`、字号逐位对齐基线；
2. **旧界面零回归**：`.merchant-workspace-readable` 内的旧组件**仍保持** 11/11.5/12.5px 放大。

**收尾三连**（每次修改后固定执行）：
```powershell
node node_modules/typescript/bin/tsc --noEmit          # 错误数必须 == 基线（本次 166）
node node_modules/vite/bin/vite.js build               # exit 0
Invoke-WebRequest "http://<LAN-IP>:<port>/"            # HTTP 200
```

> **基线纪律**：接手时先记录 `tsc` 错误总数。本次项目基线 **166**——
> 修复前后均须精确持平，任何增量都是本次引入的。

---

## 3. 误报分类学 (False-Positive Taxonomy)

本次共产生 **10 类误报**。全部记录在案，作为未来自查清单：

| # | 误报类型 | 本次实例 | 识别特征 / 纠正 |
| :-- | :--- | :--- | :--- |
| 1 | **臆造期望值** | `高密度`/`走纸` 并不存在于源码 | 期望值必须从源码提取（S2） |
| 2 | **条件分支误判** | `四维遥测指标` 只在收纳态分支 | 确认目标分支在当前状态是否渲染 |
| 3 | **错误的等价假设** | 假设 `anim-*` 类与 `@keyframes` 必须同名；实际 9 类共用 8 帧（设计如此） | 断言"引用的目标存在"，而非"命名一一对应" |
| 4 | **审计盲区** | 可达性审计只收 `.tsx/.ts/.css`，漏掉 `index.html` | 资源类型集合必须显式穷尽（S1） |
| 5 | **检测器把合法结构当缺陷** | `flowOverlaps=5` 全是 lucide 图标内部 `<path>` 重叠 | 检测器需排除命名空间（`instanceof SVGElement`） |
| 6 | **工具默认行为当成产品缺陷** | Chrome headless **最小窗口宽度 500px**：请求 390 宽时按 500 渲染、按 390 裁切 → 看起来"溢出" | 先核对 `innerWidth` 与请求宽度是否一致 |
| 7 | **harness 缺件当成产品缺陷** | 临时入口没带字体 `<link>` → 图标退化为文本、span 撑到 230px 越界 | 补齐外链后复测（S3） |
| 8 | **反向测试空转**（最隐蔽） | 为验证探针而摘掉保护网的 `!important`，探针**仍 PASS** —— 因保护网位于文件末尾，同特异性下源码顺序仍使其获胜，注入**根本没改变行为** | 注入必须**复现原始失效机理**，且先确认注入真的改变了行为。本次改注入 `font-family: inherit !important` 后 `degradedIcons` 66 → 正确 FAIL |
| 9 | **程序化点击绕过命中测试**（最危险） | `action-audit.mjs` 用 `el.click()` 逐个点击全部按钮并报告"已点击 N 个"，**却完全绕过浏览器的命中测试**：3D 翻面卡片的硬件按键其实一个都点不动（真点击被同矩形共面的正面吞掉），审计照样全绿 | 涉及"能不能点"的断言**必须**用 `document.elementFromPoint` + 在命中元素上派发事件（本仓 `.verify/click-probe.mjs`）。`el.click()` 只能证明"处理器存在"，**永远不能证明"用户点得到"** |
| 10 | **探针时钟当成产品缺陷** | Headless `--virtual-time-budget` 下 CSS 过渡推进极慢：`pointer-events` 已翻、翻转容器 `transform` 仍停在 `matrix(1,0,0,1,0,0)` → 采样点必然落空，看起来"按键依旧点不动" | 判定状态必须读**几何真源**（computed `transform`），不能只读样式属性；探针内可 `transition:none` 消除时钟依赖 |

> **第 8 类的危险性**：它让"我已经反向验证过了"变成一句**假保证**。
> 反向测试的价值 = 注入能否真实改变行为 × 断言能否捕获该改变。**两个因子任一为 0，测试即空转。**
> 强制动作：注入后**必须先看到指标发生位移**，再谈"闸门抓到了"。

> **第 9 类的危险性**：它让"我逐个点过所有按钮、全都点了"变成**假证据**。
> 与第 6、7 类同源——**检测器与被检对象不在同一物理路径上**。
> 判定"可达性"的检测器，其自身必须走**用户的那条路径**（命中测试 → 事件派发 → 处理器）。

> **第 10 类的危险性**：它会把一个**已经修好的缺陷**再次报成缺陷，诱导你去改正确的代码。
> 修任何"动效/过渡相关"的判定前，先问："我看到的是产品没动，还是探针的时钟没动？"

> **共同教训**：**先怀疑检测器，再怀疑产品**。任何"发现"在成为结论前，
> 必须先回答"这会不会是我的测量方式造成的？"

---

## 4. 工具链陷阱 (Toolchain Gotchas)

| 陷阱 | 现象 | 解法 |
| :--- | :--- | :--- |
| **ESM + CJS 动态 require** | `react-dom/server` 打进 ESM 后报 `Dynamic require of "util" is not supported` | 改用 `--format=cjs --outfile=x.cjs` |
| **重复 React** | 产物落在 `.verify/` 内时解析到 `.verify/node_modules/react` → `Invalid hook call` | 产物输出到**工作区根**，或全量内联使 React 单副本 |
| **Chrome headless 最小宽度** | 请求 `--window-size=390,844` 实际 `innerWidth=500` | 截图宽度需 ≥500，或改用设备模拟 |
| **PowerShell 别名冲突** | 自定义函数名 `Measure` 与内置别名 `measure` 撞车 → `A positional parameter cannot be found` | 函数统一用 `Verb-Noun`（如 `Get-VcMetrics`） |
| **写入工具拒绝重建已删文件** | `cannot write ... file no longer exists — re-read the file, then retry` | 换新文件名（`_vc2.tsx`），或先 `read` 一次 |
| **误扫大文件冲掉输出** | `Select-String -Include *.html` 递归扫到 800KB DOM 转储，淹没关键结论 | 排除 `.verify/`、`dist/` 等产物目录 |
| **dev server 必须重启才生效** | `vite.config.ts` 的 `server.watch.ignored` 改动不会热加载 | 改配置后重启 |

### 4.1 两条代价高昂的实战新增（2026-09-27）

| 陷阱 | 现象 | 解法 |
| :--- | :--- | :--- |
| **Vite 按 mtime 缓存转换结果** | 同一秒内的多次编辑 → mtime 未变 → 开发服务器**继续吐旧模块**。表现为「我明明改了，页面却没变」，极易误判为代码写错而去改正确代码 | 改动后 `(Get-Item $f).LastWriteTime = Get-Date` 刷新 mtime；或分批编辑（间隔 >1s）；或重启 dev server。**验证前先 `curl` 开发服务器实际吐出的模块，grep 你的新标识符** |
| **脚本做结构化块编辑极易越界** | 用 PowerShell 往 TS 对象里插入新条目时，「条目结束行」的启发式匹配（`^\s*\},\s*$`）匹配到了几百行之后，把 **315 行无关代码**吞进了新条目并重复一遍，3 个文件同时损坏 | **① 动手前先 `Copy-Item` 备份**；② 优先用 `edit` 工具做**精确字面量**替换，不用正则启发式；③ 若必须脚本化，**先 dry-run 打印定位到的边界行内容**再写入；④ 写完全局 `tsc` 复核错误数

> **第 2 条的复盘价值**：损坏是「重复插入」而非删除，原文完整保留在文件前段，因此可以靠结构定位精确重建
> （切除 UNBOUND 与 IDLE_SLOT 之间的重复段 / 用尾部完整的 IDLE_SLOT 条目为模板派生 UNBOUND）。
> 若当初是删除式损坏且无备份、无 git，损失不可逆 —— 本项目**没有 git**，这一点必须记住。

---

## 5. 可执行配方 (Executable Recipes)

> 本方法论的验收环节已全部脚本化，**不再依赖手工步骤**（手工抄写生产上下文正是本次两轮误判的根因）。

```powershell
# ── 一键全量验收（推荐；等价于下方 R1~R6 全跑）──────────────────
npm run verify:all          # 完整模式，含 build，约 147s（7 道闸门）
npm run verify:fast         # 跳过 build，约 60s

# ── 单项 ────────────────────────────────────────────────────
npm run verify:guard        # 令牌污染静态闸门（无需浏览器）
npm run verify:probe        # 上下文保真探针（需 dev server）
npm run verify:click        # 真点击命中闸门（命中测试路径，需 dev server）
npm run verify:click:break  # 上一项的反向验证：注入缺陷 → 必须 FAIL
```

| 编号 | 脚本 | 职责 | 关键设计 |
| :--- | :--- | :--- | :--- |
| R0 | `.verify/verify-all.mjs` | 编排 R1~R6，汇总 PASS/FAIL | tsc 基线自动落盘 `.verify/verify-baseline.json`，错误数增量即 FAIL |
| R1 | `.verify/guard-token-pollution.mjs` | 令牌污染静态闸门（G1~G6） | 无需浏览器；已通过**反向注入**验证能真报错 |
| R2 | `.verify/visual-check.tsx` | SSR 结构验证 = 真值驱动 + 可达性审计 | 期望值全部从源码正则提取，零臆造 |
| R3 | `.verify/context-probe.mjs` | **上下文保真探针**（本方法论的核心工具） | 生产上下文**自动派生**，见下 |
| R4 | `.verify/linked-devices-e2e.mjs` | 多协议设备链接 + 本机桥绑定端到端（**65 项断言**，含反向验证） | 幽灵 IP 必须握手失败、外网 IP 必须被白名单拒、残留 `deviceIp` 不得把 `bridge` 误判成网口 |
| R5 | `.verify/click-probe.mjs` | **真点击命中闸门**（补 `el.click()` 的盲区） | 走 `elementFromPoint` + 命中元素派发，见下 |
| R5.5 | `.verify/real-input-probe.mjs` | **L3 真实输入探针**（CDP `Input.dispatchMouseEvent`） | 内核级鼠标：真实 hover → 真实翻面 → 真实点击；用于仲裁 L1/L2 的分歧 |
| R6 | Chrome headless | 真实浏览器度量 + 截图 | `--dump-dom` 取页面内探针写入的 `<pre id="ctxmetrics">` |

#### 保真度阶梯（选择检测器时的第一问）

同一个「点击」有三种做法，保真度完全不同；**用错层级会得出相反结论**：

| 层级 | 做法 | 能证明 | 不能证明 |
| :--- | :--- | :--- | :--- |
| **L1** | `el.click()` | 处理器存在 | 用户点得到吗、真实输入状态 |
| **L2** | `elementFromPoint` + 在命中元素上派发 | 命中测试是否可达 | 真实 hover/指针状态、按下与抬起是否为同一元素 |
| **L3** | **CDP `Input.dispatchMouseEvent`** | 与真人鼠标**完全同路径** | ——（这是仲裁标准） |

**实战教训（2026-09-27）**：L2 报「7/7 可达且有反应」，而用户仍报「点击不生效」。
上 L3 复测才发现**L2 探针自身有两处测量缺陷**（相对/绝对时间戳混用导致「新增文本」恒为空；
按标签+下标定位在状态变化后错位，把「按钮已进入熔断态」误读为「文案未变」）——
修正后 L3 判定 **4/4 有反应**，与用户实际可观察到的动效/Toast 一致。
**结论：涉及「用户到底看到什么」的争议，一律用 L3 仲裁。**

### R5 的关键设计：真点击 ≠ 程序化点击

**这是第 9 类误报的工程化封堵。** `el.click()` 只在**元素自己身上**派发事件，
浏览器在真人点击时先做的**命中测试（hit testing）它一概不做**，因此它无法回答"用户点得到吗"。

```js
// ❌ 只能证明「处理器存在」，不能证明「点得到」
btn.click();

// ✅ 走用户的那条路径：先问浏览器"这一点命中谁"，再把事件打给它
const hit = document.elementFromPoint(cx, cy);
hit.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: cx, clientY: cy }));
```

**两个必须遵守的取证纪律**（否则探针自己会制造第 6、10 类误报）：

1. **多点采样**：3D 倾斜/透视下元素投影是**梯形**，而 `getBoundingClientRect()` 返回的是**外接矩形**，
   其中心可能落在梯形之外 → 单点采样会把**可达**的按钮误判为被遮挡。故取 5 个内部采样点，任一命中即判定可达。
2. **读几何真源判状态**：判断"卡片是否已翻面"必须读翻转容器的 `computed transform`（`matrix3d(-1,...)`），
   **不能**只读 `pointer-events` —— React 样式立即生效而 `transform` 由 0.55s 过渡驱动，
   headless 虚拟时间下会出现"样式已翻、几何未翻"的中间态。

### R5 对应的事故（2026-09-27 · 「点击不生效」）

| 项 | 内容 |
| :--- | :--- |
| **现象** | 档口卡片上的「测试出单 / 切刀复位 / 进纸5mm」全部点了没反应：无动效、无日志、无 Toast、无请求 |
| **根因** | 卡片是 3D 翻面卡（正/背两面均 `absolute inset-0`，**同一个矩形、共面**）。`backface-visibility: hidden` **只影响绘制、不影响命中测试**；浏览器在共面同级元素间按 DOM 顺序裁决 → 命中永远落在**正面**，真人点击被正面图形吞掉 |
| **实测取证** | 修复前：7 个硬件按钮 `elementFromPoint` 采样 **0/5**，`HITGATE intercepted=7 silent=7`；修复后：**5/5**，`intercepted=0 silent=0`，且真实发出 `127.0.0.1:17778/api/print` |
| **修复** | 仅为「当前背对观众的那一面」关闭命中测试与可聚焦性：`pointer-events: none` + `inert`（**两层**，见下） |
| **反向验证** | `npm run verify:click:break` → `intercepted=7 silent=7`，exit=1 ✅ |
| **意外收获** | 只反制 `pointer-events` 时闸门**仍全绿** —— `inert` 单独就挡住了共面正面。**只拆一层 = 又一次第 8 类空转**；反向测试必须**逐层拆**，拆到指标真的位移为止 |

### R3 的关键设计：生产上下文一律派生，禁止手工抄写

这是「第一定律」的工程化落地 —— 探针自动从生产源码提取上下文：

```js
// ① 字体/样式外链 ← 提取自 index.html 的 <link> 与 viewport meta
const links = [...fs.readFileSync('index.html','utf8').matchAll(/<link\b[^>]*>/gi)]
  .map(m => m[0]).filter(l => /fonts\.(googleapis|gstatic)\.com|rel=["']stylesheet["']/i.test(l));

// ② 祖先容器类名链 ← 提取自 MerchantSystemView.tsx 的 wrapper className
//    注意：className 模板字符串**跨行**，必须全文件跨行匹配（首版逐行找反引号闭合导致派生失败）
const tpl = src.match(/className=\{`([^`]*merchant-workspace-readable[^`]*)`\}/s);
const wrapperClass = tpl[1].replace(/\$\{[^}]*\}/g, '').replace(/\s+/g, ' ').trim();
```

> **实战收益**：自动派生出的类名链比人工抄写**更完整** —— 多出了 `pb-3 md:pb-8 custom-scrollbar`，
> 正是手工版遗漏的部分。**生产一旦改动，探针自动跟随。**

### R3 的闸门指标与阈值

| 指标 | 阈值 | 含义 |
| :--- | :--- | :--- |
| `degradedIcons` | **= 0** | 图标全部为真字形。判据：真字形宽度 ≈ 字号，退化文本会 > 1.8× 字号（本次事故 20px → 93.9px） |
| `overflowingElements` | **= 0** | 无元素越出视口右缘 |
| `textOverlaps` | **= 0** | 同父级「文本 × 文本」重叠（真压字）。**仅**双方均含文本才计入 —— 负边距/徽标叠层属设计语言，登记为 `decorOverlaps` 不判失败 |
| `hOverflow` | **= NO** | 文档无水平溢出 |
| `runningAnimations` | > 0 | `document.getAnimations()` 是动效运行真源；静态 CSS 有 `@keyframes` 不等于浏览器在跑 |

### 反向验证（强制）

闸门与探针本身**必须**通过反向注入验证，否则无法区分"通过"与"没在跑"：

```powershell
# 注入本次事故机理：令图标 font-family: inherit（继承 Space Grotesk）
# 注意：摘掉 !important 是**无效注入**——保护网在文件末尾，源码顺序仍获胜（第 8 类误报）
(Get-Content src\index.css -Raw) -replace `
  "font-family: 'Material Symbols Outlined' !important;", `
  "font-family: inherit !important;" | Set-Content src\index.css -NoNewline
node .verify/context-probe.mjs --label revtest   # 期望 degradedIcons≈66、exit=1
# 还原后必须复测：degradedIcons=0、exit=0
```

**实测记录**：注入 → `degradedIcons=66` / `iconWidths=72,102px` / `overflowingElements=1` / **exit=1**；
还原 → 全零 / **exit=0**。

```powershell
# ── 真点击命中闸门的反向验证（第 9 类盲区的封堵自证）──────────────
npm run verify:click:break
# 注入内容（.verify/click-probe.mjs --break-hit）：
#   ① !important 反制 pointer-events 防线
#   ② 脚本摘除 inert 属性（inert 无法被 CSS 覆盖）
# 期望：intercepted=7 / silent=7 / exit=1；还原后 intercepted=0 / silent=0 / exit=0
```

> **教训（必须内化）**：第一版注入**只反制了 `pointer-events` 一层**，闸门**照样全绿** ——
> 因为 `inert` 单独就足以挡住共面正面的命中。这与第 8 类同源：**注入必须复现完整失效机理，而不是其中一层。**
> 遇到"多层防御"的修复，反向测试要**逐层拆、拆到指标真的位移为止**。

---

## 6. 铁律清单 (Gate Checklist)

移植 / 修复任何参考实现前，逐项确认：

- [ ] **S0** 宿主通配选择器与 `!important` 已普查，豁免策略已设计
- [ ] **S0** 源工程违规（等宽字体 / 原生 select / <16px 输入）已清除，且是**删除**而非改名
- [ ] **S1** 可达性审计通过，审计的**资源类型集合已显式穷尽**（含 `.html`）
- [ ] **S2** 全部期望值**来自源码提取**，无一处臆造
- [ ] **S3** 临时验证入口已**逐项**复刻生产上下文（祖先类名链 / `<head>` 外链 / 视口 / CSS 注入顺序）
- [ ] **S3** 未污染基线已实测采集，修复值来自基线而非估计
- [ ] **S4** 修复同时覆盖 `!important` 与非 `!important` 两种污染通道
- [ ] **S4** 污染面已穷尽封闭（枚举容器全部规则，无遗漏属性）
- [ ] **S4** 豁免范围由源工程**实际用量分布**界定
- [ ] **S5** 新界面达标 **且** 旧界面零回归（两者都要有数字）
- [ ] **S5** `tsc` 错误数 == 基线（由 `verify-baseline.json` 自动比对）；`build` exit 0
- [ ] **S5** 所有"发现"已过一遍《误报分类学》**10 问**，确认不是检测器自身的毛病
- [ ] **S5** 闸门与探针已做反向注入验证，且**注入确实使指标位移**（第 8 类误报）
- [ ] **S5** 声称"按钮可点/交互可用"时，证据来自**命中测试路径**而非 `el.click()`（第 9 类误报）
- [ ] **S5** 涉及 3D 变换的几何采样用**多点**、状态判定读 **computed transform**（第 6、10 类误报）
- [ ] **S5** 多层防御的修复，反向测试**逐层拆**到指标位移（第 8 类的加强版）

---

## 7. 本次实战成果索引

| 产物 | 路径 | 作用 |
| :--- | :--- | :--- |
| **一键全量验收** | `npm run verify:all` → `.verify/verify-all.mjs` | 编排 7 项闸门，任一项不达标即整体 FAIL（~147s） |
| **上下文保真探针** | `.verify/context-probe.mjs` | 生产上下文**自动派生** + 真实浏览器度量 + 截图 |
| **真点击命中探针** | `.verify/click-probe.mjs` | 走 `elementFromPoint` + 命中元素派发；判定"用户点得到吗"；已通过逐层反向验证 |
| 令牌污染静态闸门 | `.verify/guard-token-pollution.mjs` | 无需浏览器，防回归；已通过反向注入验证 |
| 多协议设备链接端到端 | `.verify/linked-devices-e2e.mjs` | 幽灵 IP 必失败 / 外网 IP 必被拒 / 蓝牙路由不被本机桥劫持 |
| 真值驱动 + 可达性审计 | `.verify/visual-check.tsx` | 零遗漏 / 零等宽 / 动效关键帧无悬空的图论证明 |
| tsc 基线 | `.verify/verify-baseline.json` | 自动落盘，错误数增量即 FAIL |
| 探针截图 | `.verify/ctxprobe-*.png` | 每次运行的像素证据 |
| 修复后真实上下文截图 | `.verify/shot-wrapped.png` | 工作台容器内的最终渲染证据 |
| 设计令牌治理记录 | `src/components/merchant/printClusterV2/DESIGN_MEMORY.md` `DM-UR-2026-013` | 图标字体保护网与豁免条款 |
| 3D 翻面卡命中互斥记录 | 同上 `DM-UR-2026-017` | `inert` + `pointer-events` 双层防线 |
| 项目铁律索引 | `AGENTS.md` §11 | Agent 自动读取的强制约束 |

### 已知边界与待办

- **祖先类名链派生硬编码指向** `MerchantSystemView.tsx`。移植到其它宿主壳时需调整派生源，
  或改为扫描全仓自动定位包裹目标组件的容器类。
- `textOverlaps` 闸门在本次事故中**未**触发（图标已退化却仍为 0）；
  真正抓到事故的是 `degradedIcons` 与 `overflowingElements`。三者必须**同时**保留，不可相互替代。
- 探针依赖 dev server 与 Google Fonts 网络；离线环境下字体相关断言不具参考性。
- `decorOverlaps` 不作闸门（负边距/徽标叠层属设计语言），仅登记供人工判断。
- `click-probe` 的翻面状态靠**点击卡片自带图钉**取得（悬停态在 headless 下不可复现）；
  若将来图钉被移除，探针需改为直接驱动 `matchMedia` 无关的显式状态注入。
- **`action-audit.mjs` 的 `el.click()` 结论仍可用于"处理器是否存在"，但不得用于"用户是否点得到"**
  —— 两条断言已分派给两个工具，勿再混用。
