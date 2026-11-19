# 打印样式调校弹窗 · 实时出纸仿真渲染回归验证

用于锁定并复现「打开弹窗先显示美化版小票 → 2~3 秒后被打印桥 GDI 位图替换成朴素渲染」这一回归。

## 被测行为

`src/components/merchant/printer/PrintStyleTunerModal.tsx`（打印样式调校 · 分票别管理）
的「实时出纸仿真」舞台在**桥在线**环境下的渲染通道选择。

## 断言基线

| 时刻 | 期望 |
| :--- | :--- |
| 打开瞬间 | 主舞台为美化版虚拟热敏纸（联别标识 / 车边 WiFi 卡 / 二维码核销卡齐备） |
| 打开 3.2s 后（越过 450ms 防抖 + 桥端 GDI 渲染窗口） | 仍是美化版虚拟热敏纸，**零** GDI 位图 |
| 打开全过程 | **零** 次 `POST /api/print {type:'preview'}` 自动请求 |
| 用户显式点击「GDI 样张」 | 才请求并呈现 1 张打印桥 GDI 位图；再次点击返回美化版仿真 |

## 运行

```powershell
# 1. 依赖（本目录自包含，只安装到 .verify/node_modules）
cd .verify
npm install --cache .npm-cache-skip --no-audit --no-fund

# 2. 打包两份场景（修复后 / 移植前）
cd ..
node node_modules/esbuild/bin/esbuild .verify/entry-fixed.tsx  --bundle --platform=node --format=esm --target=node20 `
  --external:react --external:react/* --external:react-test-renderer --external:lucide-react `
  --outfile=.verify/out-fixed.mjs --log-level=warning
node node_modules/esbuild/bin/esbuild .verify/entry-before.tsx --bundle --platform=node --format=esm --target=node20 `
  --external:react --external:react/* --external:react-test-renderer --external:lucide-react `
  --outfile=.verify/out-before.mjs --log-level=warning

# 3. 执行
node .verify/out-before.mjs   # 移植前：FAIL（3.2s 后样式退化）
node .verify/out-fixed.mjs    # 修复后：PASS
```

> `entry-before.tsx` 引用 `before/PrintStyleTunerModal.orig.tsx`（移植前的原版组件副本，仅重写了三处相对导入路径），
> 用于证明该回归可被本用例稳定捕获。

## 实测结果

```
BEFORE · 移植原始版本
  3.2s 后美化版命中     : 1/4          ← 退化为朴素 GDI 渲染
  3.2s 后 GDI 位图数    : 1
  自动 GDI 预览请求数   : 1
  结论                  : FAIL ❌

FIXED · 已修复
  3.2s 后美化版命中     : 4/4          ← 恒定美化版
  3.2s 后 GDI 位图数    : 0
  自动 GDI 预览请求数   : 0
  按需点击后 GDI 位图数 : 1            ← 按需通道仍可用
  结论                  : PASS ✅
```

## 附：其他辅助脚本

```powershell
# 扫描全量源码中的重复导入绑定（dev 模式下 @vitejs/plugin-react 会以 SyntaxError 拒绝整模块）
node .verify/scan-duplicate-imports.mjs

# 美化版出纸 · 7 票别 203dpi 无纸预览（产物在 .verify/beautified/）
node .verify/out-beautified.mjs

# 界面偏好持久化 + 「恢复默认」写穿打印桥 行为测试
node .verify/out-uip.mjs

# 网页端真实出纸端到端（print 会真机出纸，preview 不耗纸）
node .verify/out-e2e.mjs preview dine_in beautified
node .verify/out-e2e.mjs print   dine_in beautified
```

> 上述 `out-*.mjs` 由对应 `.ts/.tsx` 经 esbuild 打包生成：
> `node node_modules/esbuild/bin/esbuild .verify/<entry>.ts --bundle --platform=node --format=esm --target=node20 --external:qrcode --outfile=.verify/out-<name>.mjs`

