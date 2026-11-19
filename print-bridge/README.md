# Urban Radar 本地打印桥 (PrintBridge)

网页端「打印样式调校 / 测试出纸」唯一的物理出纸通道。零依赖 Node 服务，监听
`127.0.0.1:17778`，把网页下发的 JSON 排版作业经 **GDI PrintDocument** 送入 Windows
打印队列，直出 POS-80 热敏机。

```
浏览器 (网页收银台)
   │  fetch JSON (已处理 CORS + PNA 预检)
   ▼
打印桥  bridge.js          127.0.0.1:17778   ← 本目录
   │  spawn powershell -STA -File print_raw.ps1
   ▼
GDI 排版渲染  print_raw.ps1 (MeasureString 精确分栏 / 真粗体 / 窄纸自动换行)
   │  PrintDocument
   ▼
Windows 打印队列 → POS-80 热敏机出纸
```

## 启动

双击 **`start-bridge.cmd`**，或在收银机命令行执行：

```powershell
cd print-bridge
node bridge.js
```

启动后浏览器访问 <http://127.0.0.1:17778/> 可打开控制面板（桥状态 + 打印流水）。

## 接口契约

与 `src/utils/localPrintBridge.ts` 完全一致：

| 方法 | 路径 | 说明 |
| :--- | :--- | :--- |
| GET | `/api/status` | `{ online, printer, present, status, queue, version }` |
| GET | `/api/style?type=<票别>` | 读取该票别持久化排版样式 |
| POST | `/api/style` | `{ style, ticketType }` 保存样式（桥端 sanitize 后落盘） |
| POST | `/api/print` | `{ type:'layout'\|'preview'\|'text'\|'raw', ... }` |
| GET | `/api/jobs` | 最近 60 条打印流水 |

- `type:'layout'` → 真机出纸，返回 `{ ok, ms, printer, pages, lines }`
- `type:'preview'` → 203dpi 位图预览，**不消耗纸张**，返回 `{ ok, pngBase64, ms }`
- `type:'text'` → 纯文本小票（`title` 作为居中大号票头）
- `type:'raw'` → 本环境 winspool RAW 直通不可用，返回 `ok:false` 并提示改用 `layout`

## 关键实现约定

1. **预览 = 纸面**：`preview` 与 `print` 共用同一个 `Invoke-DrawLayout` 绘制函数，仅在画布上不同（203dpi Bitmap / PrintDocument）。
2. **不用空格补位对齐**：雅黑是比例字体，两栏行由 GDI `MeasureString` 精确计算右对齐坐标。
3. **真粗体原则**：`Microsoft YaHei Light` 无粗体字重，合成粗体在热敏纸上发虚 —— 加粗行一律切换到 `Microsoft YaHei` regular 字族取真粗体。
4. **窄纸自动换行**：两栏放不下时自动拆成「标签一行 + 数值右对齐下一行」，量高与绘制同步计 2 行。
5. **自定义纸高**：出纸前先量出内容高度，裁出「刚好一张」的纸张高度，避免整卷空走浪费纸。
6. **零管道**：PowerShell 子进程 `stdio` 全忽略，作业结果经 `tmp/<id>/result.json` 回传，规避 Windows 管道编码与受限 stdio 环境问题。
7. **串行队列**：多张票据排队出纸，避免交叉。

## 目录

```
print-bridge/
├── bridge.js            HTTP 服务 (零依赖)
├── print_raw.ps1        GDI 排版渲染器 (preview / print 共用)
├── start-bridge.cmd     双击启动
├── styles/              分票别持久化样式 style_<票别>.json (运行后生成)
└── tmp/                 作业临时目录 (运行后生成，自动清理)
```

支持票别：`dine_in` `pickup` `delivery` `kitchen_station` `pass_check` `shift_settle`
`selftest` `customer` `kitchen`。

## 环境变量

| 变量 | 默认 | 说明 |
| :--- | :--- | :--- |
| `BRIDGE_PORT` | `17778` | 监听端口 |
| `BRIDGE_HOST` | `127.0.0.1` | 监听地址 |
| `BRIDGE_PRINTER` | `POS-80` | 目标 Windows 打印机名 |
