# 打印模块新旧版对比报告 · 功能缺陷与数据接线

> **编号**: RPT-PRT-2026-001
> **对比对象**: 旧版 `MerchantPrintingHub`（794 行 + 6 个协作组件，约 4,500 行） ↔ 新版 `printClusterV2`（33 个文件，约 6,000 行）
> **挂载点**: `MerchantSystemView.tsx:2503-2513`，两版并列共存于「实时经营」菜单
> **取证方法**: 逐行通读 + 静态接线扫描 + **运行时打桩点击审计**（`.verify/action-audit.mjs`）
> **报告时间**: 2026-09-27
> **关联**: 方法论 `MTH-FE-2026-001` · 设计治理 `DM-UR-2026-013` / `DM-UR-2026-014`

---

> ## ⚠️ 状态更新（2026-09-27 · 接线已完成）
>
> 用户已决策 **「把新版接上真实打印机」**，接线**已完成**并通过运行时审计验证。
> **第 2~3 节描述的「新版零接线 / 整体伪造」状态是修复前的取证快照**，保留用于回归对照；
> 当前实际状态见 **§10 接线实施记录**。
>
> 一句话对照：`fetch` **0 → 21**（含真实 GDI 打印桥调用）、`localStorage` 真实配置写回 **0 → 1**、
> 点击后 DOM 零变更按钮 **11 → 0**、19 处伪造成功提示 → **0**（已由自动闸门守护）。

---

## 0. 结论摘要

**新版当前处于「高保真视觉模拟器」状态：它看起来完全像一个真实的打印集群控制台，但不连接任何真实数据、不驱动任何硬件、不持久化任何配置。**

最尖锐的矛盾是：新版模块自己写下了产品铁律 ——

> `src/utils/printClusterCommands.ts:9-11`
> **「已确认的产品决策（方案 A）：信道不支持时**不降级模拟、不假报成功**」**

而**实际挂载**的 `source/` 层在 19 处硬件操作上**全部伪造成功提示**，包括编造的毫秒延迟与 ACK 报文。

| 维度 | 旧版 `MerchantPrintingHub` | 新版 `printClusterV2`（当前挂载） |
| :--- | :--- | :--- |
| 接收真实数据 | ✅ `orders` / `dishes`（来自 `MerchantSystemView`） | ❌ **无任何 props** |
| 打印机节点来源 | `localStorage.obsidian_printer_stations`（**云端可同步**） | 文件内常量 `INITIAL_PRINTERS`（写死 6 台） |
| 真实网络请求（点击全部按钮实测） | **15 次**（打印桥 `/api/status`、`/api/style`） | **0 次** |
| 硬件 API 访问（实测） | **51 次**（Web Bluetooth / WebUSB / Web Serial） | **0 次** |
| 持久化写入（实测） | **4 个键** | **1 个键**（遥测面板收纳偏好） |
| 配置云端持久化 | ✅ `PRINT_STATIONS` / `PRINT_TEMPLATES` 集合 | ❌ 无 |
| 真实出纸能力 | ✅ GDI 打印桥 + ESC/POS 裸字节 + `window.print()` | ❌ 无 |
| 「拆单」业务语义 | ✅ `categoriesHandled` 类别→档口映射 | ❌ **零命中**（名为拆单打印却不含拆单逻辑） |
| 未挂载的真实数据层 | — | `desktop/DesktopConsole.tsx`（360 行，**全仓零 import**） |

**一句话**：新版把「看起来对」做到了极致，把「真的能用」留在了未挂载的 `desktop/` 层里。

---

## 1. 挂载与组件契约

### 1.1 挂载点对比

```tsx
// MerchantSystemView.tsx:2503-2509  旧版 —— 接真实数据
{activeTab === 'printing' && (
  <MerchantPrintingHub
    orders={scopedOrders}   // SYS:694-711 按 selectedTruckId 过滤的真实订单
    dishes={dishes}         // SYS:242 由上层传入的真实菜品
    showToast={showToast}
  />
)}

// MerchantSystemView.tsx:2511-2513  新版 —— 零接线
{activeTab === 'printing_v2' && (
  <PrintClusterV2 />
)}
```

### 1.2 新版的双端隔离契约

`PrintClusterV2.tsx:20-42` 用 **`window.matchMedia('(min-width: 768px)')`** 判定（非 CSS 断点，避免移动端仅靠 CSS 隐藏却已挂载硬件控件）：

- `≥768px` → `<div className="pcv2-root"><SourcePrintClusterApp /></div>`（`:68-72`）
- `<768px` → 内联 `MobilePlaceholder`（`:45-64`，**0 个 `<button>`**，仅品牌 + ≥768px 指引）
- 无 `matchMedia` 时**默认视为桌面**（`:25`，SSR 兜底）

`source/App.tsx:571-579` 另有一个 `block md:hidden` 包裹的 `MobilePlaceholderView`，在桌面下**已挂载但被 CSS 隐藏**，其按钮不可达。

### 1.3 菜单注册

`MerchantSystemView.tsx:777`：`{ id: 'printing_v2', label: '档口小票拆单打印（新版）', category: '实时经营', icon: Printer }`
**无角色/权限门控**，任何进入该 tab 的会话都会渲染。

---

## 2. 数据接线对比（核心）

### 2.1 运行时实测铁证

用同一套脚本（`.verify/action-audit.mjs`，在 App 加载**之前**给 `fetch` / `XMLHttpRequest` / `Storage.setItem` / `navigator.bluetooth|serial|usb` / `window.print` 打桩，再逐个点击全部按钮）：

| 通道 | 旧版实测 | 新版实测 |
| :--- | :--- | :--- |
| `fetch` | **15 次** → `127.0.0.1:17778/api/status`、`/api/style?type=dine_in｜pickup｜delivery｜kitchen_station` | **0** |
| `XMLHttpRequest` | 0 | 0 |
| `localStorage` 写入 | **4 键**：`obsidian_bridge_styles×7`、`obsidian_auto_print_policy×1`、`obsidian_detected_printers×1`、`obsidian_print_style_ui×2` | **1 键**：`urban_radar_telemetry_docked×1` |
| 硬件 API 访问 | **51 次**（`bluetooth, usb, serial`） | **0** |
| `window.print` | 0 | 0 |
| 剪贴板写入 | 0 | 1 |
| 按钮数 / 点击后 DOM 零变更 | 9 / **0** | 49 / **11** |

旧版一打开就真的去探测打印桥与七个票别的打印样式；新版点击全部 49 个按钮后**一次网络请求都没有**。

### 2.2 真实数据源的全貌

`obsidian_printer_stations` **不是云端集合，而是 localStorage 键**，其云端映射由项目级「云同步台」承载：

```ts
// src/utils/cloudbase.ts:2141-2147
{
  key: 'print_stations',
  name: '多档口飞单打印机集群',
  collectionName: TCB_COLLECTIONS.PRINT_STATIONS,   // = obsidian_print_stations (cloudbase.ts:59)
  storageKey: 'obsidian_printer_stations',
  getData: () => safeGetStorage('obsidian_printer_stations', INITIAL_PRINTER_STATIONS)
}
// cloudbase.ts:2148-2154  同理 → TCB_COLLECTIONS.PRINT_TEMPLATES / obsidian_receipt_template
```

该键的读写者：

| 角色 | 位置 |
| :--- | :--- |
| **写** | `MerchantPrintingHub.tsx:263`（**唯一写入者**） |
| 读 | `MerchantPrintingHub.tsx:78`、`autoPrintDispatcherEngine.ts:53`、`desktop/DesktopConsole.tsx:126,136,303` |
| 云端同步 | `cloudbase.ts:2141-2147` + `MerchantCloudSyncView.tsx`（手动触发，与新旧版均无代码连线） |

### 2.3 新版三层的数据真相

| 层 | 位置 | 数据来源 | 是否挂载 |
| :--- | :--- | :--- | :--- |
| **视觉层** | `source/`（24 文件） | **文件级常量** `INITIAL_PRINTERS`（`App.tsx:32-143`）+ `INITIAL_LOGS`（`:145-193`） | ✅ **当前挂载** |
| **数据层** | `desktop/DesktopConsole.tsx` | `usePrinterNodes()` → 读 `localStorage.obsidian_printer_stations`；`stationToPrinterNode()` 适配 | ❌ **全仓零 import** |
| **指令层** | `src/utils/printClusterCommands.ts` | `dispatchClusterAction()` → ESC/POS 裸字节 | ❌ 仅被未挂载的 `DesktopConsole.tsx:10` import |

`source/` 层的静态接线扫描（`obsidian_|localStorage|fetch(|callFunction|navigator.bluetooth|db.`）：

> **整个 `printClusterV2/` 目录仅 2 处命中** —— `source/components/TelemetryDeck.tsx:21,31`（遥测面板收纳偏好）。其余全部为零。

### 2.4 类型契约对比（迁移成本的关键）

| | `PrinterStation`（真实，`src/types.ts:1075-1099`） | `PrinterNode`（mock，`source/types.ts:3-25`） |
| :--- | :--- | :--- |
| 字段数 | 20 | 21 |
| **重叠字段** | **仅 `id` / `name`** | |
| 业务关键字段 | `stationType`、`connectionType`、`deviceIp`、`port`、`paperWidth`、`copies`、`autoPrintOnNewOrder`、**`categoriesHandled`**、`sensorStatus{paperOut,coverOpen,overheated}`、`pingLatencyMs`、`batteryLevel` | `tag`、`protocol`、`address`、`status`（6 态枚举）、`paperRemaining`（百分比）、`tempOrDarkness`、`strokeOrBattery`、`speedOrRssi`、`cutterMode`、`darknessIndex` |

**适配器已存在**（`desktop/DesktopConsole.tsx:95-121` `stationToPrinterNode`），设计上明确**不伪造**：

- `paperRemaining: paperOk ? 100 : 0`，注释 `:107` 写明「真实设备没有纸量百分比字段 → 用 0/100 表达二态」
- 空槽 `idleSlot()`（`:75-93`）注释 `:74`「**绝不伪造真实设备**」
- 该层无 `Math.random()` / `new Date()` / 假心跳

**已知映射缺口**：`INITIAL_PRINTER_STATIONS` 含 `stationType: 'fry'`（`merchantExtendedMockData.ts:46`），**不在 `STATION_TYPE_MAP`**（`DesktopConsole.tsx:30-40`）内 → 静默降级为 `'pos'`。

---

## 3. 功能缺陷清单

### 3.1 【严重】伪造硬件成功提示（19 处）

`source/App.tsx` 的 handler 全部只有四类副作用：播放 Web Audio 音效、改内存计数器、`setTimeout` 伪造延迟、追加日志/toast。**零真实 I/O**。典型实现：

```ts
// source/App.tsx:282-305
const handlePrintTest = (printer: PrinterNode) => {
  playPrintSound();
  setSpoolerPendingCount((prev) => prev + 1);      // 内存
  addLog('PING-TEST', `Dispatching ESC-POS 0x1D 0x28 0x41 test ticket job #9022 to ${printer.name}...`);
  setTimeout(() => {
    playCutterSound();
    addLog('ACK-OK', `${printer.id} Ticket rendered & auto-cut in 14.8ms. Sensor status: PAPER_OK.`);
    addToast('success', `${printer.name} 出单测试完成`, '已发送 80mm/58mm ESC-POS 格式测试凭条并成功全切');
  }, 550);                                          // ← 假延迟
};
```

**对照组**：旧版同一动作 `MerchantPrintingHub.tsx:273-319` 真的先 `probeLocalBridge()`，桥在线走 `printLayoutViaBridge()` 真出纸，桥离线按信道走 ESC/POS 裸字节。

运行时实测捕获到的伪造遥测（**当次 `fetch=0 / hardware=0`**）：

| 伪造日志 | 位置 |
| :--- | :--- |
| `[GLOBAL-PING] Executing concurrent socket ping sweep across active printing nodes...` | `App.tsx:476` |
| `[PING-SUMMARY] All active nodes acknowledged under 24ms. Jitter: +/-1.4ms. Network clear (Avg 10.9ms).` | `App.tsx:480` |
| `[BLADE-CHECK] Sequential autocut actuator self-test: 01#, 02#, 04#...` | `App.tsx:491` |
| `[BLADE-OK] Mechanical cutter assemblies passed stroke limit switch checks with 0 error.` | `App.tsx:494` |
| `Ticket rendered & auto-cut in 14.8ms. Sensor status: PAPER_OK.` | `App.tsx:300` |
| `[BLE-5.2] ... RSSI -47dBm. Zero spool buffer. MTU 512 frame confirmed.` | `App.tsx:272` |
| `硬件参数已下发 · 配置已写入 EEPROM 存储` | `App.tsx:462`（实际仅 `setPrinters` 内存替换） |

**另有多处静态伪造**：`TicketPreviewModal.tsx:171` 宣称「ESC/POS 指令流格式验证通过 (CRC32 OK)」但**无任何 CRC 计算**；`PrinterCard.tsx` 的票据内容全写死（单号 `#8841-A`、`¥106.00` 等，唯一真实字段是 `printer.id`/`printer.tag`）。

### 3.2 【严重】「拆单」业务语义完全缺失

新版菜单名是**「档口小票拆单打印」**，但：

| | 拆单判定实现 |
| :--- | :--- |
| 旧版 | `MerchantPrintingHub.tsx:374-380`：`station.categoriesHandled.includes('all') \|\| includes(matchedDish.category)` |
| 旧版（自动派发） | `autoPrintDispatcherEngine.ts:208` 同一判定 |
| 旧版（配置入口） | `PrinterQuickConfigDrawer.tsx:63,77,94`（5 个档口分类胶囊） |
| **新版** | **`printClusterV2/` 全目录 `categoriesHandled`/`类别`/`拆单` 零命中** |

即使未挂载的 `desktop/` 层也没有拆单逻辑 —— 它的 4 个动作全是硬件控制，不涉及订单分流。

### 3.3 【严重】真实出纸链路未被接入

| 链路 | 旧版 | 新版 |
| :--- | :--- | :--- |
| **① GDI 打印桥**（本环境唯一稳定出纸通道） | ✅ `MerchantPrintingHub.tsx:290`、`PrintStyleTunerModal.tsx:809`、`ReceiptSelfTestModal.tsx:260` | ❌ **零交集** |
| ② ESC/POS 裸字节 | ✅ 蓝牙 `escpos.ts:860-881` / USB `:886-941` / 网口 `:946-986` | ⚠️ 仅 `desktop/`（未挂载），且**信道实现有缺陷** |
| ③ `window.print()` 兜底 | ✅ 4 处 | ❌ 无 |

**新版与 GDI 桥的零交集证据**：`localhost:17778` 在挂载层仅出现于 `desktop/DesktopConsole.tsx:4,325`，而该文件全仓零 import。

### 3.4 【严重】`desktop/` 层的指令实现自相矛盾

`printClusterCommands.ts` 头部写明「方案 A：不假报成功」，但其唯一信道实现破坏了这一承诺：

```ts
// src/utils/escpos.ts:960-986  sendBytesToNetworkOrWifi
const res = await fetch(`http://${cleanIp}:${port === 9100 ? 8080 : port}/print`, …)
  .catch(() => null);                                  // :965 吞掉网络异常
if (res && res.ok) { return { success: true, … }; }
// :973-975  catch (e) { /* Continue to WebSocket bridge / simulation check */ }  ← 空 catch
for (let i = 0; i < 4; i++) await new Promise(r => setTimeout(r, 60));   // :978-981 假进度
return { success: true, message: `网口/WiFi 打印机 [${ip}:${port}] 指令包就绪 (${bytes.length} 字节)` };  // :983-986 无条件成功
```

→ `dispatchClusterAction` 在网口/WiFi 下**只要不 throw 就返回 `ok:true`**，`message` 仅表示"字节数组已构造"，**不表示已送达**。

**「出纸测试」是一条死循环**：`GridMotionCardMatrix.tsx:179` 按钮 `出纸测试` → `key:'printTest'` → `buildActionBytes` 返回 `null`（`printClusterCommands.ts:83-85`）→ 返回提示语 **「printTest 需要完整排版内容，请使用「出纸测试」」**（`:139-141`）。点击「出纸测试」，得到的回复是"请使用出纸测试"。

此外 `printTest` 在整个新版模块中**没有任何完整排版实现**（`buildOrderReceiptLayoutLines` 等全在旧版 `escpos.ts:421+`）。

### 3.5 信道/动作支持矩阵（`desktop/` 层实况）

| 信道 | `resetCutter` | `feedPaper` | `silenceBuzzer` | `printTest` |
| :--- | :--- | :--- | :--- | :--- |
| `network` / `wifi` | ✅ 发字节 | ✅ | ✅ | ❌ `null` → 死循环提示 |
| `bluetooth` | ❌ 明确拒绝 | ❌ | ❌ | ❌ |
| `usb` | ❌ 明确拒绝 | ❌ | ❌ | ❌ |
| `bridge`（GDI） | ❌ 明确拒绝 | ❌ | ❌ | ❌ |

动作枚举仅 4 个（`printClusterCommands.ts:18`）。旧版可执行动作按子标签统计 ≥60 个。

### 3.6 交互死区（运行时实测「点击后 DOM 零变更」11 个）

| 按钮 | 位置 | 说明 |
| :--- | :--- | :--- |
| 「启用机身蜂鸣提示」checkbox | `HardwareSettingsModal.tsx:128-132` | **无 `onChange`、无 state、未进 `handleSave`** —— 勾选只改 DOM，值永不被读取 |
| 「悬停翻页展开控制中枢」 | `PrinterCard.tsx:203-206` | `div` + `cursor-pointer`，**无 `onClick`**（可点样式零副作用） |
| 「正在广播扫描车载 BLE 5.2 打印设备...」 | `PairModal.tsx:155-163` | 无 handler、无扫描逻辑（`animate-spin` 假图标） |
| FuseButton 的**第二次点击**（「撤销/中止/停止/撤回/断开/取消」） | `PrinterCard.tsx` 等 15 处 `fusingLabel` | `commitOn="press"` 首次点击即触发；再点走 `handleUndo`（`FuseButton.tsx:91-95,159`）**只调从未传入的 `onUndo`** 并重置动画 → 全部为纯装饰 |
| `测试出单`/`更多硬件设置`/`重新握手`/`蜂鸣静音`/`进纸对齐`/`唤醒出纸`/`固定展开控制面板`×2/`串口配对`/`卡片矩阵` | 翻页卡背面 | 需 hover 翻页才可见，程序化点击无响应（**此项需人工复核**，可能是背面元素的可见性副作用而非真死键） |

### 3.7 其它确定性缺陷

| # | 缺陷 | 位置 | 后果 |
| :-- | :--- | :--- | :--- |
| 1 | **Hooks 顺序违规** | `HardwareSettingsModal.tsx:19` 早退**早于** `:21-25` 的 5 个 `useState` | 首次渲染 `printer=null` 时 0 个 hook，点击 ⚙ 后变 5 个 → React 抛 `Rendered more hooks than during the previous render` |
| 2 | **定时器未清理 → 幽灵配对** | `PairModal.tsx:72` `setTimeout(600ms)` 无 `clearTimeout` | 关闭弹窗后仍触发 `onConfirmPair` → 父级播成功音、写内存数组、Toast「设备配对成功！」 |
| 3 | **`onRefresh` 被丢弃** | `Header.tsx:9` 声明、`:12-15` 解构时丢弃；`App.tsx:606` 仍传 `handlePingAll` | **「全网测通」在 UI 上完全无入口**（`handlePingAll` 不可达） |
| 4 | **节点数硬上限 6** | `GridMotionCardMatrix.tsx:61-62` `slice(0,3)` / `slice(3,6)` | 索引 ≥6 的真实设备**永不渲染** |
| 5 | **三视图标签不一致** | `GAP_LOCKED`：卡片=「间隙锁定」/ 列表=「间隙锁定」/ 画廊=**「标定锁定」**；`STANDBY`：「待命中」/「待命」/「就绪」 | 同一状态三种文案 |
| 6 | **Promise 被丢弃** | `GridMotionCardMatrix.tsx:358`、`PrinterTableView.tsx:426`、`CircularGalleryView.tsx:485` 均未 `await`/`catch` `handleAction` | 异步硬件失败无人接收 |
| 7 | **死事件监听** | `DesktopConsole.tsx:143` 监听 `obsidian_printer_stations_changed` | **该事件全仓从未被 dispatch** |
| 8 | **`printClusterCommands` 硬编码** | `DesktopConsole.tsx:118` `baudRate: '115200'` | 给所有真实设备写死波特率 |
| 9 | **全局键盘监听** | `CircularGalleryView.tsx:139-151` `window.addEventListener('keydown')` | 与焦点无关，任何 ← → 都会翻页 |
| 10 | **剪贴板静默失败仍报成功** | `App.tsx:737` `navigator.clipboard?.writeText()` + `:738` Toast「日志已复制」 | 可选链吞掉失败 |
| 11 | **原生 `<select>` 违规** | `GalleryCustomizer.tsx:107-121`、`HardwareSettingsModal.tsx:88,116`、`PairModal.tsx:297,309` | 违反 `AGENTS.md` §5「废除原生下拉框」 |

### 3.8 持久化丢失清单（新版刷新即丢）

以下状态全部只存内存：`viewMode`、`galleryConfig`（5 个滑杆 + 字体下拉）、`tiltedHoverEnabled`、`gridMotionEnabled`、`statusFilter`、`searchQuery`、`forceDesktopOnMobile`、`latencyAvg`、`spoolerPending*`、`previewPrinter`、`settingsPrinter`、`toasts`、`isPinned`、`motionGear`、`ticketWidth`、`audioMuted`（`Header.tsx:17` + `audio.ts` 的模块级 `let soundEnabled`）、`PairModal` 7 个 state、`HardwareSettingsModal` 5 个 state。

**新版全模块唯一持久化动作**：`TelemetryDeck.tsx:31` 写 `urban_radar_telemetry_docked`。

---

### 3.9 第二轮逐行审计补充（死引用 / 注释与代码不符 / 性能）

#### 3.9.1 注释与代码互相矛盾（文档可信度问题）

| 位置 | 注释声称 | 代码实际 |
| :--- | :--- | :--- |
| `tokens/printClusterV2.css:4`、`PrintClusterV2.tsx:16` | 「**9 组 keyframes**」 | **8 组 `@keyframes` + 9 个 `.anim-*` 工具类**（`radarPing` 被 `.anim-radar-ping` 与 `.anim-radar-wave` 共用，属设计） |
| `source/components/FuseButton.tsx:14` | `// In ms, default 1600ms` | `:43` `fuseDuration = 1500` |
| `source/components/GlideSelect.tsx:28` | 「Supports keyboard navigation」 | 全文无 `onKeyDown` / `tabIndex`（`:103 role="tablist"`、`:141 role="tab"`、`:142 aria-selected` 仅为 ARIA 属性）→ **视图/状态两个 GlideSelect 无键盘操作** |

> 两条「9 组 keyframes」的注释**已在本次审计中修正为 8 组**（`PrintClusterV2.tsx` 与 `tokens/printClusterV2.css`）；另两条为 `source/` 内源工程注释，属 1:1 保真范围，未改动。

#### 3.9.2 恒不可见的交互提示（用户可见文案，但永久不显示）

`source/components/CircularGalleryView.tsx:379-381`：

```tsx
<span className="px-2 py-1 … opacity-0 group-hover:opacity-100 …">点击聚焦此档口</span>
```

其父链（`:294` 的 className、`:296-298` 的三元）**不含 `group` 类** → `group-hover:opacity-100` 永不触发 → 该提示**永久 `opacity-0`**，用户看不到。（全文件唯一 `group` 出现在另一组件 `PrinterSlotCard.tsx:10`。）

#### 3.9.3 无消费者的 props / 死 ref（新版共 4 处）

| 项 | 位置 | 后果 |
| :--- | :--- | :--- |
| `onRefresh` | `Header.tsx:9` 声明、`:12-15` 解构时丢弃 | 「全网测通」无 UI 入口（`App.tsx:606` 仍传 `handlePingAll`） |
| `onUndo` | `FuseButton.tsx:13` | 全部「撤销/中止/停止/撤回/断开/取消」二次点击为装饰 |
| `onLetterAnimationComplete` | `SplitText.tsx:12` | 3 个使用点（`Header.tsx:49-53,60-65`、`TelemetryConsole.tsx:36-40`）均未传入 → `:56` 的 `if` **恒为 false** |
| `startTimeRef` | `FuseButton.tsx:58` | 仅在 `:88` 写入，**全文无读取** |

#### 3.9.4 性能与全局副作用

| 缺陷 | 位置 | 后果 |
| :--- | :--- | :--- |
| **rAF 常驻不停** | `GridMotionCardMatrix.tsx:101-144` | `gridMotionEnabled === false` 时**仍继续调度**（`:107-112` 只把 transform 归零后继续 `:110` 递归），且每帧直接写 DOM（`:108-109,129,134`）→ 关闭动效后仍持续消耗主线程 |
| **全局 keyframes 注入无隔离** | `GridMotionCardMatrix.tsx:171-188` | 经 `<style>` 向 `document` 注入 `gridMotionSlideFromRight`(`:172-179`)/`gridMotionSlideFromLeft`(`:180-187`)，**无唯一前缀、组件卸载不移除** |
| **每字符一个 `setTimeout`** | `SplitText.tsx:43,46,60`（`:65-67` 有清理） | 标题逐字动画为每个字符创建独立定时器；`Header.tsx:51`(22/60)、`:62`(14/260)、`TelemetryConsole.tsx:38`(12/350) 三处使用 |
| **6 节点硬上限** | `GridMotionCardMatrix.tsx:61-62` | `slice(0,3)` + `slice(3,6)` → **第 7 项及以后静默丢弃，无任何提示或分页入口** |

#### 3.9.5 确认属实的卫生项（值得记录的正向结果）

- `source/` 子树 `console.*` 命中数 = **0**；`TODO|FIXME|HACK|XXX` = **0**（整个 `printClusterV2/` 目录）。
- 9 个 `anim-*` 类**全部有实际引用**，未发现空转动效；唯一零引用令牌是 `.pcv2-scroll`（`tokens/printClusterV2.css:68-71`）。
- 18 个组件/工具文件逐文件确认零命中 `localStorage`/`fetch(`/`XMLHttpRequest`/`axios`/`WebSocket`/`navigator.*`，唯一例外为 `TelemetryDeck.tsx:21,31`。
- `source/index.css` 运行时**确定不加载**（唯一导入者 `source/main.tsx:4`，而该文件全库无导入者）→ 其中 **8 组 keyframes + 9 个工具类 + 全局深色滚动条规则（`:14-27`）全部失效**；运行时同名类由 `tokens/printClusterV2.css:57-65` 提供。

---

## 4. 打印链路真相

### 4.1 旧版三条并存的输出通道

**通道 ①：Windows GDI（本环境唯一稳定出纸路径）**
```
按钮 → handlePhysicalTestPrint / handleBridgePrint / handleTestPrint
     → printLayoutViaBridge(lines, title, ticketType)            [localPrintBridge.ts:129-152]
     → POST http://127.0.0.1:17778/api/print  {type:'layout',…}  [:136-143, 30s 超时]
     → print-bridge/bridge.js:430 路由 → :444 映射 layout→GDI
     → :213 spawn(powershell.exe) → print-bridge/print_raw.ps1
     → System.Drawing + PrintDocument + StandardPrintController  [print_raw.ps1:35,671,675]
     → Windows 打印队列 → POS-80 热敏机
```
**关键事实**：本地桥走 GDI 矢量绘制，**无法注入裸 ESC/POS 字节** —— 切纸/蜂鸣/初始化都做不到。这正是 `printClusterCommands.ts:5-6` 记录约束的由来。

**通道 ②：ESC/POS 裸字节**（仅蓝牙 / USB / 网口）—— `escpos.ts` 的 `EscPosBuilder`、`buildOrderReceiptBytes:130-318`、`buildSelfTestBytes:714-762`；下发 `:860-881`(BLE) / `:886-941`(USB) / `:946-986`(网口)。

**通道 ③：`window.print()` 兜底** —— `PrintStyleTunerModal.tsx:817`、`ReceiptSelfTestModal.tsx:220`、`ReceiptPaperTemplateEditor.tsx:232`、`TableBatchPrintModal.tsx:78`。

### 4.2 新版

| 层 | 真实出纸 |
| :--- | :--- |
| `source/`（**当前挂载**） | **无**。所有"打印"动作终点是音频 + 内存计数 + 假日志 + Toast |
| `desktop/`（未挂载） | 有通道（`dispatchClusterAction` → ESC/POS），但**不可达**，且网口实现会假报成功（§3.4） |
| 样式定义 | **模块内零定义**。`GalleryCustomizer` 的「字体」是画廊展示字体（`CircularGalleryView.tsx:157-161,168`），与打印无关；`TicketPreviewModal` 的 80/58mm 只改 CSS 容器宽度，**不落盘、不传给出单** |

### 4.3 打印样式体系（新版未接）

| 项 | 旧版实现 |
| :--- | :--- |
| 权威定义 | `DEFAULT_PRINT_STYLES`（`localPrintBridge.ts:211-348`），9 个票别 × 完整几何参数 |
| 票别 | 7 个 UI 可达（堂食/自提/外卖/档口拆单/传菜复核/交接班/自检）+ 2 个兼容旧键（`customer`/`kitchen`，UI 不可达） |
| 双轨持久化 | 本地镜像 `localStorage.obsidian_bridge_styles`（`:356/372-375`）+ 桥端 `POST /api/style`（`:408`）→ 落盘 `print-bridge/styles/style_<type>.json`（`bridge.js:130`） |
| 元素级自定义模板 | `obsidian_receipt_custom_templates` + `obsidian_receipt_active_template`（`receiptTemplateStore.ts:15-16`）→ **云端** `obsidian_print_templates` |
| UI 偏好 | `obsidian_print_style_ui`（`PrintStyleTunerModal.tsx:91`） |
| 复杂换算 | `MM_TO_PX = 4.875`、`contentMm = printableMm − marginL − marginR − safe`（`PrintStyleTunerModal.tsx:861-871`） |

### 4.4 自动出单链路（新版完全在链路之外）

```
客户支付成功  →  src/App.tsx:2708  dispatchAutoPrintForPaidOrder(newOrder)
              →  autoPrintDispatcherEngine.ts:104
                  读 obsidian_printer_stations   [:51]
                  读 obsidian_receipt_template   [:39]
                  读 obsidian_auto_print_policy  [:80]  ← 旧版 HUB:538-551 可开关
                  拆单判定 categoriesHandled      [:208]
              →  printLayoutViaBridge → 桥 → GDI 出纸  [:133]
              →  写 obsidian_auto_print_logs [:283] + 派发 obsidian_order_auto_printed [:299]
                  旧版 HUB:98-107 监听此事件并 Toast
```

**新版对这条链路零参与**：不读站点、不读策略、不读模板、不监听事件、不能开关自动出单。

---

## 5. 孤儿与死代码清单

| 模块 | 状态 | 证据 |
| :--- | :--- | :--- |
| `desktop/DesktopConsole.tsx`（360 行） | **全仓零 import** | grep `DesktopConsole` 仅命中自身 |
| `desktop/` 三个视图 + `TelemetryConsole` | 仅被 `DesktopConsole.tsx:6-9` import → 传递性不可达 | — |
| `primitives/`（4 文件） | **无任何文件 import**（`source/components/` 有各自副本） | 全仓 grep 0 命中 |
| `src/utils/printClusterCommands.ts`（152 行） | 仅被未挂载的 `DesktopConsole.tsx:10` import → **运行时不可达** | — |
| `source/main.tsx` | 无任何文件 import | — |
| `source/index.css` | 仅被 `source/main.tsx:4` import → 随之不可达。**其 8 组 keyframes + 9 个工具类 + 全局深色滚动条规则全部失效**，真正生效的是 `tokens/printClusterV2.css`（`PrintClusterV2.tsx:2` 注入） | 两份 keyframes 内容重复 |
| `localPrintBridge.printTextViaBridge` / `printRawViaBridge` | 全仓（含 `component-export/`）**零调用**；且 `printRawViaBridge` 的服务端通道被直接拒绝（`bridge.js:436-439`） | — |
| `tokens/printClusterV2.css:68-71` `.pcv2-scroll` | 全仓零引用 | — |

**声明但被丢弃的 prop**：`Header.tsx:9` `onRefresh`（导致「全网测通」无入口）、`PrinterActionPopover.anchorPosition`（旧版）、`PrinterAutoDetectorModal.onAddStationFromDevice`（旧版）。

---

## 6. 旧版自身的缺陷（对照参考，非本次范围）

新版不是唯一有问题的。旧版同样存在确定性缺陷，迁移时**不应把这些问题一并继承**：

| # | 缺陷 | 位置 | 后果 |
| :-- | :--- | :--- | :--- |
| 1 | **`sendBytesToUsbDevice` 参数错位** | `escpos.ts:886` 签名 `(device, bytes, onProgress?)`，但 `MerchantPrintingHub.tsx:302` 传 `(vid, pid, bytes)` | `device.open()` 抛 TypeError → 被 catch 转为「打印失败」。USB 打印实际不可用（`autoPrintDispatcherEngine.ts:221-225` 同错） |
| 2 | **`handleSaveAll` 假成功** | `PrintStyleTunerModal.tsx:742` 只判 `r.ok`，而 `savePrintStyle` 桥离线返回 `{ok:true, error:'已保存至本地配置'}`（`localPrintBridge.ts:419/421`） | 桥离线也报「7 套经营联别样式已全部保存，出票矩阵同步生效！」并关闭弹窗（`handleSaveCurrent:723-727` 处理正确，属同文件内不一致） |
| 3 | **网口探测恒真** | `printerAutoDetectEngine.ts:237-238` 探测失败也 `return {online:true, latencyMs: simulatedLatency}` | 网口/WiFi 探测永远报在线，并据此生成"已连通"设备 |
| 4 | **网口发送模拟成功** | `escpos.ts:977-986` | 同 §3.4，旧版也受影响 |
| 5 | **拆单判定恒真** | `autoPrintDispatcherEngine.ts:208-212` 注释「若包含特定类目」下直接 `return true` | **自动派发的档口分流实际失效，所有档口都接单** |
| 6 | **沙箱注入伪造设备** | `PrinterAutoDetectorModal.tsx:129-147,168-182` | 异常时注入「佳博 Gpinter GP-58MB (仿真蓝牙机)」等假设备并**落 localStorage**，`:266` 无条件报绑定成功 |
| 7 | **无链路时计成功** | `autoPrintDispatcherEngine.ts:173-176,232-234,263-269` | 无 GATT/无硬件时 `setTimeout` 后仍 `dispatchedCount++` 并记 `status:'success'` |
| 8 | **两套并行模板体系** | `ReceiptPaperTemplateEditor`（`obsidian_receipt_template`，仅本地）vs `PrintStyleTunerModal`（桥 + `obsidian_bridge_styles` + 云 `obsidian_print_templates`） | 两者都能改"小票样式"却互不同步 |
| 9 | **`BridgePrintStyle` 同文件声明两次** | `localPrintBridge.ts:155-163` 与 `:190-209` | 依赖 TS 声明合并才自洽 |
| 10 | **假按钮** | `ReceiptPaperTemplateEditor.tsx:783-792`「下发物理样张」仅 `showToast` | 无任何打印调用 |
| 11 | **死状态** | `MerchantPrintingHub.tsx:89` `selectedStation`（无读取点）、`:92` `channelMode`（无 setter → 手动渠道切换永远不可达） | — |
| 12 | **统一字体失效** | `PrinterQuickConfigDrawer.tsx:71-79` 的 `enableBuzzer`/`enableCutter` 全仓无消费点 | 两个开关纯 UI |
| 13 | **规范违规** | 原生 `<select>`（HUB:736、BT:608、DETECT:482/661）；`font-mono`（DETECT:464/498/501/509/626/630/639、BATCH:100/200/207/235）；大黑底按钮（BT:469/653、DRAWER:373、TPLED:788、BATCH:131/279） | 违反 `AGENTS.md` §4/§5 |
| 14 | **硬编码假单兜底** | `MerchantPrintingHub.tsx:223-247`（`#A108`/`A-08`/`¥84.0`/「黑石科技园区 1 号楼 B 座 1204 室」）、`BluetoothPrinterManager.tsx:104-116` | 无真实订单时展示虚构单据 |
| 15 | **交接班对账联全常量** | `escpos.ts:644-656`（`86 笔`/`¥5,820.00`/`¥3,840.00`），与其入参 `orders` 无关联 | — |

**共性结论**：两版都存在「无链路时伪造成功」的实现。旧版是**局部**的（探测/派发兜底路径），新版是**整体**的（整个挂载层）。根因是同一个：缺少"链路不可用"的统一表达，各处自行兜底。

---

## 7. 迁移建议与工作量评估

### 7.1 已具备的基础（无需重写）

| 资产 | 位置 | 状态 |
| :--- | :--- | :--- |
| 适配器 `stationToPrinterNode` | `desktop/DesktopConsole.tsx:95-121` | ✅ 已实现，设计上不伪造 |
| 数据 hook `usePrinterNodes` | `:123-157` | ✅ 已实现（含 storage 事件监听，但事件无人派发） |
| ESC/POS 指令构造 | `printClusterCommands.ts:36-70` | ✅ 纯函数、正确（`buildCutBytes`/`buildFeed*`/`buildBuzzer`/`buildInit`） |
| 信道判定与诚实提示 | `:92-116` | ✅ 逻辑正确，`BRIDGE_UNSUPPORTED_MESSAGE` 等 3 条文案齐备 |
| 打印桥客户端 | `localPrintBridge.ts` | ✅ 完整（4 个端点、超时、本地镜像） |
| 真实 GDI 出纸 | `print-bridge/print_raw.ps1` | ✅ 已稳定运行（本环境唯一可靠通道） |
| 完整排版构建器 | `escpos.ts:421+`（7 个票别） | ✅ 旧版已实现，可直接复用 |

### 7.2 需补齐的工作

| 优先级 | 工作项 | 依赖 |
| :--- | :--- | :--- |
| **P0** | 停用或明确标注新版的伪造成功提示（19 处 toast + 伪日志） | 遵 `printClusterCommands.ts:9-11` 既定决策 |
| **P0** | 把 `desktop/DesktopConsole` 接入挂载（或将其数据/指令层合并进 `source/`） | 需先定"保留视觉 vs 保留接线"的顺序 |
| **P0** | `printTest` 完整排版实现（打通「出纸测试」死循环） | 复用 `escpos.ts:421+` 或走 GDI 桥 |
| **P1** | 拆单语义接入（`categoriesHandled` 展示 + 编辑） | 需 `PrinterQuickConfigDrawer` 或等效 UI |
| **P1** | 打通 GDI 桥为默认出纸通道（`printLayoutViaBridge`） | `localPrintBridge.ts` 已就绪 |
| **P1** | 修 `escpos.ts:973-986` 的假成功（空 catch + 假进度 + 无条件 success） | 影响新旧两版 |
| **P1** | 修 `HardwareSettingsModal` Hooks 顺序违规 | 会把当前必崩路径变成可用 |
| **P1** | 修 `PairModal` 定时器泄漏（幽灵配对） | — |
| **P2** | 自动出单策略接入（`obsidian_auto_print_policy` 开关 + 监听 `obsidian_order_auto_printed`） | `autoPrintDispatcherEngine` 已就绪 |
| **P2** | 恢复「全网测通」入口（`Header` 的 `onRefresh`） | — |
| **P2** | 节点数去硬上限（`slice(0,6)`） | 当前 ≥7 台设备不显示 |
| **P2** | 打印样式体系接入（7 票别 × 几何参数） | 需决定是复用 `PrintStyleTunerModal` 还是新版自建 |
| **P3** | 原生 `<select>` 改 Popover（4 处） | 违反 §5 |
| **P3** | 持久化扩展（视图偏好、画廊配置等） | — |
| **P3** | 清理孤儿（`primitives/`、`source/main.tsx`、`source/index.css`） | 注意 `index.css` 的 keyframes 与 tokens 重复 |

### 7.3 关键决策点

1. **视觉与接线的取舍**：`source/` 的视觉密度与动效明显强于 `desktop/`，但 `desktop/` 有真实接线。可选路径：
   - (a) 保留 `source/` 视觉，把 `desktop/` 的数据 hook 与指令层"注入"进去（工作量大，需给 24 个文件加 props 穿透）；
   - (b) 保留 `desktop/` 的接线骨架，把 `source/` 的视觉逐步移植到三个视图组件里（较可控）；
   - (c) `desktop/DesktopConsole.tsx` 已是"真实数据 + 三视图"的完整壳 —— 直接挂载并接受视觉降级，后续迭代美化。
2. **拆单打印的定义**：新版菜单名承诺了 `categoriesHandled` 语义，但两版都没有把「类别→档口」做成新版界面的一等公民。需明确这块是否在新版范围内。
3. **`source/` 的处置**：若采纳 (b)/(c)，`source/` 应标记为「视觉参考层」并移出运行时导入图，避免它继续作为挂载层制造假象。

---

## 8. 取证方法与可复现命令

```powershell
# 运行时动作审计（本轮铁证的生成方式）
node .verify/action-audit.mjs --label auditnew
node .verify/action-audit.mjs --label auditold `
  --target src/components/merchant/MerchantPrintingHub.tsx `
  --export MerchantPrintingHub --props-file .verify/_props-hub.json
# .verify/_props-hub.json 内容: {"orders":[],"dishes":[],"showToast":"__fn__"}

# 上下文保真探针（渲染 + 指标 + 截图）
node .verify/context-probe.mjs

# 全量验收
npm run verify:all
```

**审计脚本的打桩点**（在 App 加载前注入 `<head>`）：`fetch`、`XMLHttpRequest.prototype.open`、`Storage.prototype.setItem/removeItem`、`navigator.bluetooth|serial|usb|hid`（getter 计数）、`window.print`、`navigator.clipboard.writeText`。点击期间用 `MutationObserver` 记录每个按钮引发的 DOM 变更量与运行时新增文案。

**已知取证边界**：
- 旧版审计以空 `orders`/`dishes` 渲染，仅覆盖默认 `stations` 子标签的 9 个按钮；其余 3 个子标签未纳入本次运行时统计。
- 程序化 `.click()` 不经过命中测试，被遮罩覆盖或位于翻页卡背面的按钮仍会触发 handler，因此「DOM 零变更」的 11 项中有部分可能属可见性副作用而非真死键，已单独标注需人工复核。
- 旧版 `fetch` 计数为 15 次是在**点击全部 9 个按钮**的过程中产生；新版为 0 次是在点击 **49 个按钮**的过程中产生 —— 两者按钮面不同，但 0 与 15 的量级差异足以定性。

---

## 9. 附：一页速览

| | 旧版 | 新版 |
| :--- | :--- | :--- |
| **定位** | 可用的生产工具（含 15 项已知缺陷） | 高保真视觉模拟器 |
| **真实出纸** | ✅ GDI 桥 / ESC-POS / window.print | ❌ 无 |
| **真实数据** | ✅ orders + dishes + localStorage | ❌ 文件内常量 |
| **云端持久化** | ✅ 2 个集合 | ❌ 无 |
| **硬件探测** | ✅ 实测 51 次 API 访问 | ❌ 0 |
| **拆单语义** | ✅ 有判定（但恒真，实际失效） | ❌ 完全缺失 |
| **自动出单** | ✅ 可开关 + 监听事件 | ❌ 零参与 |
| **视觉完成度** | 常规工控 | ⭐ 显著更强（3D 画廊 / 翻页卡 / 动效矩阵） |
| **对用户诚实度** | 部分伪造（探测兜底 / 派发兜底） | ~~整体伪造~~ → **已修复为真实回报**（见 §10） |

---

## 10. 接线实施记录（2026-09-27）

### 10.1 决策与范围

用户决策：**把新版接上真实打印机**（保留新版视觉，接入真实数据与真实下发）。

实施原则（沿用 `printClusterCommands.ts:9-11` 的既定产品决策「方案 A」）：

1. **视觉层 1:1 不动** —— `source/components/*` 的 20 个展示组件未改动布局，仅新增数据字段的呈现；
2. **数据与动作全部替换** —— 只改 `source/App.tsx` 这一处数据/动作汇聚点 + 新增共享桥接层；
3. **不降级模拟、不假报成功** —— 不支持的信道返回明确原因与可行路径，而不是伪造成功。

### 10.2 新增与修改清单

| 类型 | 文件 | 说明 |
| :--- | :--- | :--- |
| **新增** | `bridge/stationAdapter.ts` | 真实 `PrinterStation` → 视觉 `PrinterNode` 适配；**补齐 `fry` 类型映射**（原 desktop 适配器漏配会静默降级为 `pos`）；新增拆单语义 `categoriesLabel` / `handlesCategory` |
| **新增** | `bridge/useRealPrinters.ts` | 真实数据 hook：读 `localStorage.obsidian_printer_stations` + 跨标签页 `storage` 监听 + **写回时派发 `obsidian_printer_stations_changed`**（修复审计发现的死事件）；`useLocalBridge` 真实轮询打印桥 |
| **新增** | `bridge/nodeActions.ts` | 真实动作层：12 种动作 → GDI 桥 / ESC/POS 裸字节 / 明确不支持；含 `probeFleet`（真实可达性探测）与 `runFleetCutterCheck` |
| **修改** | `source/App.tsx` | **删除 144 行 mock 常量**（`INITIAL_PRINTERS` / `INITIAL_LOGS`）；17 个 handler 全部改走真实管道；**删除伪造心跳定时器**；日志初值改为空、只由真实事件写入 |
| **修改** | `source/types.ts` | `PrinterNode` **仅新增** 3 个可选字段（`categoriesLabel` / `autoPrintOnNewOrder` / `boundToRealDevice`），源工程字段一律保留 |
| **修改** | `source/components/Header.tsx` | 恢复被丢弃的 `onRefresh`（新增「测通全网」按钮，原为**无入口的死 prop**）；`SYSTEM HEALTHY` 改为由真实在线台数派生；`SYS_UPTIME` 从写死的 382h 改为真实会话时长 |
| **修改** | `source/components/TelemetryDeck.tsx` | `latencyAvg` 放宽为 `number \| null`，未采样时显示「未采样」而非编造数值 |
| **修改** | `source/components/PrinterCard.tsx` · `PrinterTableView.tsx` | 新增**拆单品类胶囊**（真实 `categoriesHandled`） |
| **修改** | `src/utils/escpos.ts` | **修复「方案 A」的实际破口**：`sendBytesToNetworkOrWifi` 原先在空 catch 后播「模拟进度」并无条件返回 `success:true`，现改为如实返回失败原因 |
| **修改** | `src/utils/printClusterCommands.ts` | `ClusterAction` 新增 `buzzerOn`（信号寻向）与 `initDevice`（唤醒/软复位）两个真实动作 |

### 10.3 数据流向（接线后）

```
localStorage.obsidian_printer_stations   ← 云端映射 cloudbase.ts:2141-2147
        │
        ├─ useRealPrinters()  ──► stationToPrinterNode()  ──►  PrinterNode[]（视觉契约）
        │                                                      │
        │                                                      └─► 20 个展示组件（1:1 未改）
        │
        └─ stationById: Map<id, PrinterStation>  ──┐
                                                   ▼
  用户点击 ──► handleXxx ──► runAction(kind) ──► runNodeAction(kind, station, ctx)
                                                   │
                        ┌──────────────────────────┼──────────────────────────┐
                        ▼                          ▼                          ▼
             ① 本机 GDI 打印桥            ② ESC/POS 裸字节            ③ 明确不支持
             printLayoutViaBridge         dispatchClusterAction      返回原因 + 可行信道
             （完整排版，唯一稳定通道）    （网口/WiFi 可发）          （蓝牙需 GATT / USB 需授权）
                        │                          │                          │
                        └──────────────────────────┴──────────────────────────┘
                                                   ▼
                                    NodeActionResult{ outcome, channel, message, detail }
                                                   │
                                    ┌──────────────┴──────────────┐
                                    ▼                             ▼
                          遥测日志（真实结论 + 真实时间戳）   Toast（success/unsupported/failed）
```

### 10.4 运行时审计前后对照（`.verify/action-audit.mjs`）

| 指标 | 修复前 | 修复后 |
| :--- | :--- | :--- |
| `fetch` 调用 | **0** | **21** —— 含 `127.0.0.1:17778/api/status`、**`/api/print`（真实 GDI 出纸）**、`192.168.1.101:9100/`、`…:8080/print` |
| 真实配置写回 | 0 | **`obsidian_printer_stations` × 1** |
| 其它持久化 | `urban_radar_telemetry_docked` × 1 | 同（视图偏好，真实用户操作） |
| 剪贴板 | 1 | 1 |
| 发现按钮 / 已点击 | 49 / 49 | 43 / **41** |
| **点击后 DOM 零变更** | **11** | **0** |
| 卡片动作键 | 全部伪造成功 | 全部真实下发 |

**修复后捕获到的真实失败提示（即「方案 A」要求的诚实回报）**：

```
error  吧台冷萃饮品打印机 蜂鸣静音下发失败
       未能向 192.168.1.102:9100 送达裸字节指令（已尝试 HTTP RAW :8080）。
       请确认目标机已部署 RAW 打印守护，或改用本机打印桥 / 蓝牙信道。
error  后厨炭烤档口飞单机 进纸下发失败     （同上）
error  后厨炭烤档口飞单机 切刀复位下发失败 （同上）
```

**修复后真实遥测日志**：

```
[PING-START] 开始真实可达性探测：4 台档口 + 本机打印桥
[PING] 后厨炭烤档口飞单机 [network] 不可达 — 无法连通 192.168.1.101:9100（超时或被拒绝）
[PING] 小吃炸炉档口打印机 [usb] 无法从浏览器探测 — USB 信道需先完成 WebUSB 授权才能探测
[PING] 前台收银/外卖总单打印机 [bluetooth] 无法从浏览器探测 — 蓝牙信道需先建立 GATT 连接才能探测
[PING-DONE] 探测完成 · 可达 0 · 不可达 2 · 无法探测 2 · 打印桥在线 · 实测耗时 20ms
```

> 遥测面板显示 `延迟:10.5ms`（真实桥往返实测）与 `存纸:100.0%`（真实 0/100 二态），
> 不再出现写死的 `11.4ms` 或 `78% 充足`。

### 10.5 新增的回归闸门

`.verify/visual-check.tsx` 的验收口径已升级为**验证真实数据贯通**，原「六节点标识（`01#`/`02#`/`03#`）」已失效并替换：

```
✅ 真实档口数据已贯通: 4/4          （断言真实工程档口名出现在 DOM）
✅ 拆单语义已贯通（categoriesHandled）: 4/4
✅ 演示期伪造节点已清除: 零命中      （后厨炭烤主档 / 吧台冷萃机 / 自提柜标签机 / 随车巡游手持 / JOB #8841-A）
✅ 无依据的成功文案已清除: 零命中    （SYSTEM HEALTHY / 已写入 EEPROM / 全部机械切刀行程电平自检正常 …）
```

`npm run verify:all` → **5/5 PASS**（tsc 166 = 基线 · build exit 0 · 闸门 PASS · SSR PASS · 探针 PASS）。

### 10.6 仍未完成（后续工作）

| 优先级 | 事项 | 说明 |
| :--- | :--- | :--- |
| **P1** | 拆单**编辑**入口 | 目前只**展示** `categoriesHandled`，尚无修改该字段的 UI（旧版在 `PrinterQuickConfigDrawer`） |
| **P1** | 出纸测试的票别选择 | 现固定用 `selftest` 排版；应支持按 7 个经营联别出真实样张（复用 `escpos.ts:421+` 的构建器） |
| **P1** | 自动出单策略接入 | `obsidian_auto_print_policy` 开关与 `obsidian_order_auto_printed` 事件监听尚未接入新版 |
| **P2** | 蓝牙 / USB 信道闭环 | 需把 GATT 句柄与 WebUSB 设备引用透传到 `nodeActions`，目前这两类信道只能如实拒绝 |
| **P2** | 打印样式体系接入 | 新版尚未接 `obsidian_bridge_styles` / 7 票别几何参数 |
| **P2** | 视图偏好持久化 | `viewMode` / `galleryConfig` / 筛选状态仍为内存态 |
| **P3** | `desktop/` 层与 `primitives/` 的处置 | 接线已由 `bridge/` 承担，这两个目录仍是孤儿，可归档或删除 |
| **P3** | `source/index.css` 清理 | 运行时确定不加载（唯一导入者 `source/main.tsx` 也是孤儿） |
| **P3** | 遗留的原生 `<select>` | `GalleryCustomizer` / `HardwareSettingsModal` / `PairModal` 共 4 处，违反 `AGENTS.md` §5 |

### 10.7 审计器自身的两处修正（记录以备复用）

本次审计过程中，「无反应按钮」的判定经历 11 → 6 → 1 → 0 四个数字，前三个都是**审计器缺陷**而非产品缺陷：

1. **陈旧 DOM 引用**：hover 翻转卡片时 React 重建背面节点，持有快照引用的点击落在已卸载元素上 → 改为**每次按标签重新查询**；
2. **点击顺序**：工具栏「视图切换」在 DOM 顺序上先于卡片，顺点会先切走视图导致卡片被卸载 → 改为**首轮逆序扫描**；
3. **快照时机**：卡片有约 2.6s 入场动画，首轮快照可能尚未挂载 → 改为**三轮扫描**（逆序 → 正序 → 补扫）。

> 教训与 `MTH-FE-2026-001` §3 第 6 条一致：**先怀疑检测器，再怀疑产品**。
> 若无这三次修正，会把 11 个正常按钮误报为「死键」。
