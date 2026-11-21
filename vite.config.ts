import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execSync, type ExecSyncOptionsWithStringEncoding } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import {defineConfig} from 'vite';

/**
 * 解析构建指纹：默认绑定 git（同一 commit → 同一版本串 → 产物可复现）
 * 失败（无 git / 非仓库）时退化为 `v2.9.local` 并**大声告警**，不阻断构建。
 *
 * 2026-11-20 加固：
 *   ① 脏树判定用 --untracked-files=no —— 只看已跟踪文件的改动。
 *      实测：仓库根丢一个临时截图/日志（未跟踪）就会被 `git status --porcelain`
 *      算成脏，版本串平白变成 `-dirty`，导致同一份源码的版本号抖动。
 *   ② 无 git 环境必须告警 —— 静默退化成 v2.9.local 会让「版本对比」
 *      和增量发布同时失去判断依据（所有人版本串一样）。
 */
function resolveBuildStamp(): { version: string; timestamp: string; source: 'env' | 'git' | 'fallback' } {
  const envVersion = process.env.APP_BUILD_VERSION;
  if (envVersion) {
    return { version: envVersion, timestamp: process.env.APP_BUILD_TIMESTAMP || '', source: 'env' };
  }
  try {
    const opt: ExecSyncOptionsWithStringEncoding = {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore']
    };
    // 参与构建的路径：只对这些做内容哈希。
    // 好处：改 AGENTS.md / docs / 截图不会改版本号、不会让 100+ 分片重新换名；
    // 代价：新增会影响产物的根级配置时，必须把路径补进这张表（否则版本号不跟着变）。
    const BUILD_INPUTS = [
      'src',
      'public',
      'index.html',
      'vite.config.ts',
      'package.json',
      'package-lock.json',
      'tsconfig.json'
    ];
    const paths = BUILD_INPUTS.join(' ');
    // 版本串 = 构建输入内容的哈希（git blob 列表），不是 commit 号：
    //   ① rebase / amend / 空提交只改 commit，不改内容 → 版本号不会无故变；
    //   ② 同一份内容在任何分支/任何机器上都是同一个版本号，真正内容寻址。
    const listing = execSync(`git ls-tree -r HEAD -- ${paths}`, {
      ...opt,
      maxBuffer: 64 * 1024 * 1024
    });
    const tree = createHash('sha1').update(listing).digest('hex').slice(0, 8);
    // 脏树：只统计构建输入范围内的改动，并用 diff 内容哈希区分「改了什么」
    const dirtyDiff = execSync(`git diff HEAD -- ${paths}`, {
      ...opt,
      maxBuffer: 64 * 1024 * 1024
    });
    let dirtySuffix = '';
    if (dirtyDiff.trim().length > 0) {
      const h = createHash('sha1').update(dirtyDiff).digest('hex').slice(0, 6);
      dirtySuffix = `-dirty.${h}`;
    }
    return { version: `v2.9.${tree}${dirtySuffix}`, timestamp: '', source: 'git' };
  } catch {
    console.warn(
      '[build] ⚠ 未检测到可用的 git 仓库：构建版本退化为 v2.9.local；' +
        '该产物无法用于版本对比与增量发布判定，请在仓库内构建或注入 APP_BUILD_VERSION。'
    );
    return { version: 'v2.9.local', timestamp: '', source: 'fallback' };
  }
}

// ============================================================================
// 共享层白名单（性能手术·2026-10-11 第二轮）
// ----------------------------------------------------------------------------
// 背景：上一轮 manualChunks 把 /src/utils/、/src/data/、/src/components/** 无条件
//       归入 shared-*，导致只被商户端 lazy 组件使用的重型模块（mockEnhancedData 86K、
//       materialTemplates 37K、businessTransactionEngine 31K、escpos 打印链等）被整块
//       卷进首屏闭包。
// 做法：仅把「entry 源码静态闭包内」的共享模块归入 shared-*；白名单外 return undefined，
//       由 rollup 跟随真实使用者进对应 lazy chunk，首屏不再加载。
// 生成日期：2026-10-11；生成方式：node wb-slim-whitelist.mjs . --dry-run
//   （复用 wb-static-edges.mjs 的 src/main.tsx BFS 静态闭包逻辑，跳过 import( 动态边）。
//   再生成命令同上。App.tsx 的 dev 组件与 autoPrintDispatcherEngine 已改为按需加载，
//   故本白名单不再含 DevFloatingDock/DevAuthModal/DevSimulationControlCenter（生产构建
//   IS_DEV_BUILD=false 直接摇掉）；fallback 数据 mockData/posMockData/mockCoupons 已强制保留。
// 注意：手动改这些数组请同时重跑脚本核对，否则可能把首屏必需模块误移出 shared-*。
// ============================================================================
const SHARED_UTILS_WHITELIST = [
  'src/data/categoryTaxonomy.ts',
  'src/data/merchantExtendedMockData.ts',
  'src/data/mockCoupons.ts',
  'src/data/mockData.ts',
  'src/data/mockUser.ts',
  'src/data/posMockData.ts',
  'src/data/skewerSkuList.ts',
  'src/data/yakitoriAndBakedSkus.ts',
  'src/utils/FlyingCartContext.tsx',
  'src/utils/antiCacheStorage.ts',
  'src/utils/assistAck.ts',
  // 【2026-11-08 移除】autoBlueprintEngine.ts (66KB) —— 只被 merchant/DishParameterRulesModal
  //   与 merchant/DynamicDishPreviewEngine 引用，两者均为 lazy。经 static-closure-audit.mjs
  //   验证其不在「main.tsx 静态闭包」内，留在白名单会被强行塞进首屏 shared-utils。
  'src/utils/autoAuthEngine.ts',
  'src/utils/autoPrintDispatcherEngine.ts',
  'src/utils/automatedSentinelEngine.ts',
  'src/utils/barcodeScannerEngine.ts',
  'src/utils/bluetoothAudioEngine.ts',
  'src/utils/businessStatusEngine.ts',
  'src/utils/cascadeMeshEngine.ts',
  'src/utils/categoryBrandSettings.ts',
  'src/utils/chatHub.ts',
  'src/utils/clientSecurityBoundary.ts',
  'src/utils/clipboard.ts',
  'src/utils/cloudAuth.ts',
  'src/utils/cloudFileStorage.ts',
  'src/utils/cloudUserSync.ts',
  'src/utils/cloudbase.ts',
  'src/utils/couponEngine.ts',
  'src/utils/deliverySettings.ts',
  'src/utils/deviceFingerprint.ts',
  'src/utils/deviceIdentity.ts',
  'src/utils/dishAvailability.ts',
  'src/utils/dishFieldOverrides.ts',
  'src/utils/dishImageMatcher.ts',
  'src/utils/dishTree.ts',
  'src/utils/embedMode.ts',
  'src/utils/escpos.ts',
  'src/utils/franchiseSplitPayEngine.ts',
  'src/utils/franchiseTenantEngine.ts',
  'src/utils/governanceRuleEngine.ts',
  'src/utils/governedStorage.ts',
  'src/utils/hapticAudio.ts',
  'src/utils/haptics.ts',
  'src/utils/identityBinding.ts',
  'src/utils/integrityChain.ts',
  'src/utils/localPrintBridge.ts',
  'src/utils/merchantAutoPrintWatcher.ts',
  'src/utils/merchantBackupEngine.ts',
  'src/utils/merchantEventBus.ts',
  'src/utils/mirrorBridge.ts',
  'src/utils/moneyCounterEngine.ts',
  'src/utils/moneyFormat.ts',
  'src/utils/opsLogger.ts',
  'src/utils/orderFlowEngine.ts',
  'src/utils/orderNormalizer.ts',
  'src/utils/patchEngine.ts',
  'src/utils/paymentSecurityEngine.ts',
  'src/utils/perfTier.ts',
  'src/utils/persistentStore.ts',
  'src/utils/pickupCodeEngine.ts',
  'src/utils/platformAuthEngine.ts',
  'src/utils/printChannelPreference.ts',
  'src/utils/printClusterCommands.ts',
  'src/utils/printScheme.ts',
  'src/utils/printSchemeTypes.ts',
  'src/utils/probeHooks.ts',
  'src/utils/qrCodeEngine.ts',
  'src/utils/rbacEngine.ts',
  'src/utils/reactiveSyncBus.ts',
  'src/utils/realPaymentCloudEngine.ts',
  'src/utils/realtimeBootstrap.ts',
  // 【2026-11-10 体积修复】实时同步层：App.tsx 静态引用它们，
  // 若不在白名单会被 rollup 按「商家端使用者也引用」归进 merchant-* chunk，
  // 反过来把整条商家依赖链（14 个 chunk / ~150KB）拖进首屏。
  'src/utils/realtimeSync.ts',
  'src/utils/realtimeMerge.ts',
  'src/utils/remoteAssistEngine.ts',
  'src/utils/rollbackGuard.ts',
  'src/utils/routerPatch.ts',
  'src/utils/safeStorage.ts',
  'src/utils/sandbox/SandboxManager.ts',
  'src/utils/simulationRegistry.ts',
  'src/utils/staffAndRiderAuthEngine.ts',
  'src/utils/stationTicketDispatch.ts',
  'src/utils/syncEngine.ts',
  'src/utils/tableAvatarHelper.ts',
  'src/utils/tableCartSync.ts',
  'src/utils/tableOccupancy.ts',
  'src/utils/tablePushCloud.ts',
  'src/utils/tableQrEngine.ts',
  'src/utils/tableRealtime.ts',
  'src/utils/tableSessionCloud.ts',
  'src/utils/tableSessionEngine.ts',
  'src/utils/tableSettle.ts',
  'src/utils/tableStatusCloud.ts',
  'src/utils/tableStorage.ts',
  'src/utils/tcbExportHelper.ts',
  'src/utils/ticketPrintDispatcher.ts',
  'src/utils/transport/adapters.ts',
  'src/utils/transport/transportManager.ts',
  'src/utils/transport/types.ts',
  'src/utils/truckExpandSettings.ts',
  'src/utils/truckGroupChatEngine.ts',
  'src/utils/truckInfo.ts',
  'src/utils/truckLocationEngine.ts',
  'src/utils/uiZoom.ts',
  'src/utils/useCardScrollReveal.tsx',
  'src/utils/userJourneyTracker.ts',
  'src/utils/versionPointerEngine.ts',
  'src/utils/versionPurgeGateway.ts',
  'src/utils/voiceAlertEngine.ts',
  'src/utils/wbCloud.ts',
  'src/utils/workspacePreferences.ts',
];
const SHARED_UI_WHITELIST = [
  'src/components/common/CascadeAuthFullMatrixView.tsx',
  'src/components/common/DishQrCodeModal.tsx',
  'src/components/ui/DishSkeletonGrid.tsx',
  'src/components/ui/ErrorBoundary.tsx',
  'src/components/ui/GlobalMoneyCounter.tsx',
  'src/components/ui/ToastContext.tsx',
  'src/context/CascadeAuthContext.tsx',
  'src/context/DevSimulationContext.tsx',
];
const SHARED_TABLE_WHITELIST = [
  'src/components/table/CompanionDishBadge.tsx',
  'src/components/table/DynamicTableMorphWidget.tsx',
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/table/TableBindModal.tsx'
  'src/components/table/TableFirstBindForm.tsx',
  'src/components/table/TableLinkAlertDialog.tsx',
  'src/components/table/TableLinkWaiting.tsx',
  'src/components/table/TableMembersPanel.tsx',
  'src/components/table/TableQuickSwitchWidget.tsx',
  'src/components/table/TableScanLanding.tsx',
  'src/components/table/useTableSessionUi.ts',
];
const SHARED_WIDGETS_WHITELIST = [
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/AddressSelectorModal.tsx'
  'src/components/BackButton.tsx',
  'src/components/BatchActionBar.tsx',
  'src/components/BottomCartBar.tsx',
  'src/components/BottomNavBar.tsx',
  'src/components/CartDrawer.tsx',
  'src/components/CartPageView.tsx',
  'src/components/CategoryBrandModal.tsx',
  'src/components/CategoryStickyHeaderBar.tsx',
  'src/components/CenterAnchorMap.tsx',
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/CheckoutPageView.tsx'
  'src/components/CloudAuthCard.tsx',
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/CloudbaseStatusModal.tsx'
  'src/components/DeliveryCategorySidebar.tsx',
  'src/components/DeliveryRangeModal.tsx',
  'src/components/DeviceIdentityCard.tsx',
  'src/components/DiningModeSelector.tsx',
  'src/components/DishArtisanCapsuleCard.tsx',
  'src/components/DishCard.tsx',
  'src/components/DishDetailModal.tsx',
  'src/components/DishDiscountBanner.tsx',
  'src/components/DishListRow.tsx',
  'src/components/FilterModal.tsx',
  'src/components/GlobalErrorBoundary.tsx',
  'src/components/Header.tsx',
  'src/components/HorizontalStepsScroller.tsx',
  'src/components/LinkedCategoryFloatingBar.tsx',
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/OrderTrackingView.tsx'
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/OrdersPageView.tsx'
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/ProfilePageView.tsx'
  'src/components/RealTimeOrderCard.tsx',
  'src/components/RoleSwitcherDropdown.tsx',
  'src/components/SearchDropdown.tsx',
  'src/components/SwipeGestureIndicator.tsx',
  'src/components/TruckBanner.tsx',
  'src/components/TruckPullUpMenu.tsx',
  'src/components/UnifiedNavDrawer.tsx',
  'src/components/UserCouponsModal.tsx',
  // 2026-11-10 已 lazy 化，移出白名单：'src/components/UserCouponsPageView.tsx'
  'src/components/VIPPerkModal.tsx',
  'src/components/customer/CustomerPhoneFrame.tsx',
  'src/components/customer/CustomerRemoteAssistWrapper.tsx',
  'src/components/dev/SimulationProbe.tsx',
  'src/components/payment/ElectronicPaymentVoucherModal.tsx',
  'src/components/payment/PaymentConfirmCashierModal.tsx',
];
// 白名单 → 绝对路径 Set（manualChunks 内只做集合查询，不跑文件 IO）
const toAbsSet = (arr: string[]) => new Set(arr.map((p) => path.resolve(__dirname, p).split(path.sep).join('/')));
const W_UTILS = toAbsSet(SHARED_UTILS_WHITELIST);
const W_UI = toAbsSet(SHARED_UI_WHITELIST);
const W_TABLE = toAbsSet(SHARED_TABLE_WHITELIST);
const W_WIDGETS = toAbsSet(SHARED_WIDGETS_WHITELIST);

// ============================================================================
// 非阻塞主样式表插件（2026-11-08 新增 · 阶段1「FCP 与 JS/CSS 解耦」的最后一环）
// ----------------------------------------------------------------------------
// 问题：index.html 里的 #root 已内置首屏静态骨架（纯 HTML + 内联 <style>），
//       但 Vite 注入的 /assets/index-*.css 是**渲染阻塞**的（约 690KB / 92KB gzip）。
//       浏览器在阻塞样式表就绪前不会绘制任何像素 —— 骨架被一起挡住，
//       实测限速 100KB/s 下 FCP 仍高达 31.6 秒。
// 做法：构建时把该 <link rel=stylesheet> 改写成「preload as=style + onload 切回 stylesheet」：
//       · preload 保证高优先级、尽早开始下载
//       · 不参与渲染阻塞，骨架可以立刻绘制
//       · 加载完成后 rel 切回 stylesheet，样式正常生效
//       · <noscript> 里保留阻塞式写法，禁用 JS 时样式依然可用
// 安全性：样式表 690KB < JS 886KB，且 JS 还要解析执行 2.9MB，正常情况下 CSS 必然先就绪，
//         不会出现「React 已渲染但样式未到」的闪烁。
// ============================================================================
function nonBlockingAppCss() {
  return {
    name: 'non-blocking-app-css',
    apply: 'build' as const,
    transformIndexHtml(html: string) {
      return html.replace(
        /<link([^>]*?)\brel="stylesheet"([^>]*?)\bhref="(\/assets\/index-[^"]+\.css)"([^>]*?)>/g,
        (_m, pre: string, mid: string, href: string, post: string) => {
          const extra = (pre + mid + post).replace(/\s+/g, ' ').trim();
          const keep = extra ? ' ' + extra : '';
          return (
            `<link rel="preload" as="style" href="${href}"${keep} onload="this.onload=null;this.rel='stylesheet'">` +
            `<noscript><link rel="stylesheet" href="${href}"${keep}></noscript>`
          );
        },
      );
    },
  };
}

export default defineConfig(({ command }) => {
  /**
   * 构建版本指纹（2026-11-20 改造：与源码 bind，而非与「构建时刻」bind）
   * --------------------------------------------------------------------------
   * 旧实现：`v2.9.${Date.now()}` + `new Date().toISOString()` —— 每次构建都变，后果：
   *   ① 同一份源码重复构建，产物哈希全变，无法判断内容是否真的改了；
   *   ② 增量发布的「同名=同内容」判定失效，每次都要上传 ~7MB「新」分片；
   *   ③ 线上与本地对比只能靠 commit/特征串，不能靠产物指纹。
   * 新实现：默认从 git 派生（commit 短号 + 提交时间），同一 commit 恒定 → 构建可复现。
   *   工作树有未提交改动时追加 `-dirty`，避免脏树产物伪装成干净 commit。
   * 仍可用环境变量显式覆盖（CI 或指定发布号）：
   *   APP_BUILD_VERSION=v1.2.3 APP_BUILD_TIMESTAMP=2026-11-20T00:00:00Z npm run build
   */
  const stamp = resolveBuildStamp();
  const buildVersion = stamp.version;
  const buildTimestamp = stamp.timestamp;
  // 让每次构建都能在日志里看到「这次用的是哪个版本串、从哪来」
  const lockHash = (() => {
    try {
      return createHash('sha1').update(readFileSync(path.join(__dirname, 'package-lock.json'))).digest('hex').slice(0, 8);
    } catch {
      return 'none';
    }
  })();
  const commitSha = (() => {
    try {
      return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch {
      return '-';
    }
  })();
  console.log(
    `[build] 构建版本 ${buildVersion}（来源：${stamp.source}）· commit ${commitSha} · node ${process.version} · lock ${lockHash}`
  );
  // 产物与部署记录必须用同一个版本串：写一个 sidecar 给 deploy-prod.sh 读，
  // 避免「产物里是 build 哈希、meta 里是整树哈希」两套指纹互相打架。
  if (command === 'build') {
    try {
      writeFileSync(path.join(__dirname, '.build-version'), buildVersion, 'utf8');
    } catch {
      console.warn('[build] ⚠ 写入 .build-version 失败，部署 meta 会缺少构建版本');
    }
  }

  return {
    // 【2026-10-10 探针专用】主号沙箱跑 vite dev 时跨账号 node_modules/.vite 写入
    // 会静默卡死 → VITE_PROBE_CACHE 指向主号可写目录；不设置时走默认路径，构建无影响。
    cacheDir: process.env.VITE_PROBE_CACHE || undefined,
    define: {
      __APP_BUILD_VERSION__: JSON.stringify(buildVersion),
      __APP_BUILD_TIMESTAMP__: JSON.stringify(buildTimestamp),
    },
    plugins: [react(), tailwindcss(), nonBlockingAppCss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      // FIX(审计P2): 细化分包，将各子视图拆分为轻量 chunk，避免单个文件超出网络阈值
      chunkSizeWarningLimit: 1500,
      /**
       * 【2026-11-21 性能审计】客食端首屏曾注入 211 条 <link rel=modulepreload>，
       * 其中 199 条是 merchant-*（205 个 chunk / 原始 4MB）。这些是商户操作台的
       * 依赖图，被 Vite 当作入口依赖一并预载，客食端根本用不到。
       * 结果：冷启动 239 个请求（叠加设备身份认领触发的二次加载后达 476 个），
       * 4G 节流下 LCP 从 0.6s 恶化到 16.8s。
       * 处理：入口 chunk 的依赖里剔除 merchant-* 预载提示；商户端懒加载时
       * 仍会正常 fetch（只是少了 hint），不影响功能。
       */
      modulePreload: {
        resolveDependencies(filename, deps, ctx) {
          const host = (ctx && ctx.hostId) || filename || '';
          if (/[\/]merchant-/.test(host)) return deps;
          return deps.filter((d) => !/[\/]merchant-/.test(d));
        }
      },
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (id.includes('node_modules')) {
              if (id.includes('react') || id.includes('scheduler') || id.includes('motion') || id.includes('framer')) {
                return 'vendor-react';
              }
              if (id.includes('lucide-react')) return 'vendor-icons';
              if (id.includes('cloudbase') || id.includes('@cloudbase')) return 'vendor-cloudbase';
              if (id.includes('leaflet')) return 'vendor-leaflet';
              if (id.includes('@google') || id.includes('genai')) return 'vendor-ai';
              // 【2026-10-12 A2 扫码】jsqr 必须独立懒 chunk：它只被扫码选座页签动态
              // import('jsqr') 使用（BarcodeDetector 缺失时的兜底解码器）。若落入下方
              // vendor-other 兜底，会随首屏 modulepreload 被预载（实测 +330KB），
              // 违背「按需下载不占首屏」。匹配串不含路径分隔符，兼容 Windows 反斜杠 id。
              if (id.includes('jsqr')) return 'vendor-jsqr';
              return 'vendor-other';
            }
            if (id.includes('/components/merchant/')) {
              /**
               * 【2026-11-21 性能审计】原先这里按文件名把 merchant 目录拆成 205 个 chunk。
               * 副作用：任何被客食端静态图偶然引到的 merchant 模块，会把「它所在 chunk」
               * 变成入口的静态依赖，于是入口一解析就并发拉 199 个 merchant chunk
               * （实测 319ms 起全部发出，冷启动共 239 个请求，4G 下 LCP 16.8s）。
               * 细粒度拆分对商家端首开收益很小，对客食端却是灾难，故交还 Rollup
               * 按真实引用关系决定：只被 MerchantSystemView 用到的模块自然留在懒 chunk 内。
               */
              return undefined;
            }
            if (id.includes('/components/chat/')) {
              const filename = path.basename(id, path.extname(id));
              return `chat-${filename}`;
            }
            if (id.includes('/components/platform/')) {
              return 'view-platform';
            }
            if (id.includes('/components/rider/')) {
              return 'view-rider';
            }

            // —— 共享层白名单化（性能手术·2026-10-11 第二轮）：见文件顶部 SHARED_*_WHITELIST
            //    注释。仅「entry 静态闭包内」的共享模块归 shared-*；白名单外 return undefined，
            //    由 rollup 跟随真实使用者进 lazy chunk，移出首屏。本段仍须排在
            //    merchant/chat/platform/rider 之后，保证这些目录优先命中自身规则。
            const nid = id.split(path.sep).join('/');

            // utils / data：白名单内 → shared-utils；白名单外 → undefined（随 lazy 使用者）
            if ((nid.includes('/src/utils/') || nid.includes('/src/data/')) && W_UTILS.has(nid)) {
              return 'shared-utils';
            }
            if (nid.includes('/src/types')) return 'shared-types';
            if (nid.includes('/src/constants/')) return 'shared-types';
            // ui / common / context：白名单内 → shared-ui
            if ((nid.includes('/src/components/ui/') || nid.includes('/src/components/common/') || nid.includes('/src/context/')) && W_UI.has(nid)) {
              return 'shared-ui';
            }
            if (nid.includes('/src/components/table/') && W_TABLE.has(nid)) {
              return 'shared-table';
            }
            if (nid.includes('/src/components/radar-console/')) return 'view-radar';
            // customer / dev / payment / 根散件：白名单内 → shared-widgets；白名单外 → undefined
            if ((nid.includes('/src/components/customer/') || nid.includes('/src/components/dev/') || nid.includes('/src/components/payment/') || /\/src\/components\/[A-Z][^/]*\.tsx?$/.test(nid)) && W_WIDGETS.has(nid)) {
              return 'shared-widgets';
            }

            return undefined;
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is controlled via DISABLE_HMR env var, but watch must remain enabled for module invalidation
      hmr: process.env.DISABLE_HMR !== 'true',
      // 构建产物与打印桥运行目录不参与热更新监听：
      //   · 避免 npm run build / 打印桥写 styles、tmp 触发无意义整页重载
      //   · 避免打印桥目录内的瞬时临时文件把文件监听器打崩 (EBUSY)
      watch: {
        ignored: [
          '**/dist/**',
          '**/dist-local/**',
          '**/deploy-cloud/**',
          '**/.verify/**',
          '**/print-bridge/**',
          '**/component-export/**',
          // 编辑器瞬时临时目录 (形如 .NAME.<pid>.<guid>.tmpdir)：被 watch 到会 EBUSY 崩溃
          '**/.*.tmpdir/**',
          '**/*.tmpdir/**',
          '**/*.tmp',
          // 探针/临时工作目录 (2026-10-08 事故)：浏览器档案若落在 .tmp/ 内，
          // Chromium 会锁死 Sessions/Tabs_* 文件 → FSWatcher EBUSY →
          // vite dev server **整个进程退出** → 探针 dynamic import /src/* 失败
          // → 身份解析恒 null。注意 '**/*.tmp' 只匹配 *.tmp 结尾的文件，
          // 并不覆盖 .tmp/ 目录本身，故必须单独列一条。
          '**/.tmp/**',
        ],
      },
    },
  };
});
