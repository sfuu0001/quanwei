<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, shrink-to-fit=no, viewport-fit=cover" />
    <script>
      // 防输入框聚焦与手势缩放导致互动器视口比例被拉伸放大的硬性守卫
      if (typeof document !== 'undefined') {
        document.addEventListener('gesturestart', function(e) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
        }, { passive: false });
        document.addEventListener('gesturechange', function(e) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
        }, { passive: false });
        document.addEventListener('gestureend', function(e) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
        }, { passive: false });
      }
    </script>
    <!-- FIX(控制台 404): 内联 SVG favicon，消除 /favicon.ico 404，无需新增二进制资源 -->
    <link
      rel="icon"
      href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23151a20'/%3E%3Ccircle cx='16' cy='16' r='9' fill='none' stroke='%23ff7a1a' stroke-width='2.5'/%3E%3Ccircle cx='16' cy='16' r='2.5' fill='%23ff7a1a'/%3E%3C/svg%3E"
    />
    <title>Urban Radar 流动餐车</title>
    <meta name="description" content="流动餐车 GPS 极速专送平台与黑曜石协同中枢，配备版本自愈清理与腾讯云端实时拉取数据引擎" />
    <meta property="og:title" content="Urban Radar 流动餐车" />
    <meta property="og:description" content="流动餐车 GPS 极速专送平台与黑曜石协同中枢，配备版本自愈清理与腾讯云端实时拉取数据引擎" />
    <script>
      // Global uncaught error guard for iframe preview stability & SDK key checks
      window.addEventListener('error', function(event) {
        var msg = event && event.message ? String(event.message) : '';
        if (
          !msg ||
          msg === 'Script error.' ||
          msg.indexOf('Script error') !== -1 ||
          msg.indexOf('INVALID_USER_KEY') !== -1 ||
          msg.indexOf('FlyDataAuthTask') !== -1 ||
          msg.indexOf('AMap') !== -1 ||
          msg.indexOf('_leaflet_pos') !== -1 ||
          msg.indexOf('initWebSocketConnection') !== -1 ||
          msg.indexOf('credentials not found') !== -1 ||
          msg.indexOf('wsclient.send timedout') !== -1
        ) {
          if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
          if (typeof event.preventDefault === 'function') event.preventDefault();
          return true;
        }
      }, true);
      window.addEventListener('unhandledrejection', function(event) {
        var reason = event && event.reason ? String(event.reason.message || event.reason) : '';
        if (
          !reason ||
          reason === 'Script error.' ||
          reason.indexOf('Script error') !== -1 ||
          reason.indexOf('INVALID_USER_KEY') !== -1 ||
          reason.indexOf('FlyDataAuthTask') !== -1 ||
          reason.indexOf('AMap') !== -1 ||
          reason.indexOf('_leaflet_pos') !== -1 ||
          reason.indexOf('initWebSocketConnection') !== -1 ||
          reason.indexOf('credentials not found') !== -1 ||
          reason.indexOf('wsclient.send timedout') !== -1
        ) {
          if (typeof event.stopImmediatePropagation === 'function') event.stopImmediatePropagation();
          if (typeof event.preventDefault === 'function') event.preventDefault();
          return true;
        }
      }, true);
    </script>

    <!-- 字体自托管（2026-10-11 首次迁移；2026-11-08 二次收口）
         · 2026-10-11：原 Google Fonts 外链（fonts.googleapis.com / fonts.gstatic.com）在内地不可达，
           且是渲染阻塞的 <link rel=stylesheet>，浏览器会卡到 TCP 超时才继续渲染 → 改为同源 /fonts/。
         · 2026-11-08：原先拆成 3 个独立 <link>（symbols / main / hanken），在丢包链路上每多一个
           阻塞请求就多一次往返。已合并为单个 /fonts/fonts.css，并：
             - 剔除 Inter 的 8 条 @font-face（产物 CSS 中 'Inter' 使用次数为 0）
             - 给 Material Symbols 补上缺失的 font-display: block
           合并表由 scripts/gen-fonts-css.mjs 生成，勿手改。 -->
    <link
      rel="preload"
      as="font"
      type="font/woff2"
      href="/fonts/V8mDoQDjQSkFtoMM3T6r8E7mPbF4Cw.woff2"
      crossorigin
    />
    <link href="/fonts/fonts.css" rel="stylesheet">

    <!-- Leaflet 真实地图 (2026-10-10 自托管：bootcdn 免费 CDN 间歇挂起曾阻塞全站启动，
         改为同源 /leaflet/ 静态文件，随站点一同部署，零第三方阻塞依赖)
         2026-11-08：JS 加 defer —— 原先 44KB 同步脚本位于头部结束标签之前，必须下载并执行完
         浏览器才继续解析 HTML，直接推迟首屏。defer 后不再阻塞解析。
         注意：本注释内严禁出现 head/body 闭合标签的字面量——Vite 会把它当作资源注入锚点，
         导致入口脚本被插进注释里（本行是踩坑记录）。 -->
    <link
      rel="stylesheet"
      href="/leaflet/leaflet.min.css"
    />
    <script
      defer
      src="/leaflet/leaflet.min.js"
    ></script>
    <script>
      // Defensive protection against Leaflet unmounted marker / animation _leaflet_pos access
      // 2026-11-08：leaflet.min.js 已改 defer，本补丁随之改为 DOMContentLoaded 时挂载
      // （defer 脚本按文档顺序在 DOMContentLoaded 之前执行完毕，此时 window.L 必然就绪）。
      document.addEventListener('DOMContentLoaded', function () {
        if (typeof window === 'undefined' || !window.L || !window.L.DomUtil) return;

        var _origGetPos = window.L.DomUtil.getPosition;
        window.L.DomUtil.getPosition = function(el) {
          if (!el) return new window.L.Point(0, 0);
          try {
            return _origGetPos.call(window.L.DomUtil, el);
          } catch (e) {
            return (el && el._leaflet_pos) || new window.L.Point(0, 0);
          }
        };

        var _origSetPos = window.L.DomUtil.setPosition;
        window.L.DomUtil.setPosition = function(el, point) {
          if (!el) return;
          try {
            el._leaflet_pos = point;
            if (_origSetPos) _origSetPos.call(window.L.DomUtil, el, point);
          } catch (e) {}
        };
      });
    </script>
    <style>
      /* 避免 Leaflet 图片被 Tailwind 的 img{max-width:100%} 压缩变形 */
      .leaflet-container img { max-width: none !important; }
      .leaflet-container { background: #f9f9f7 !important; font-family: inherit; }
      .truck-pin { filter: drop-shadow(0 2px 3px rgba(0,0,0,0.35)); }
      /* 极简黑白平铺渲染滤镜：去除杂乱色与2D/3D立体建筑模型 */
      .minimal-flat-map-tile,
      .amap-clean-white-tile {
        filter: grayscale(100%) contrast(0.92) brightness(1.03) !important;
        opacity: 0.92 !important;
      }
    </style>
    <script type="module" crossorigin src="/assets/index-5uQLx6Ss.js"></script>
    <link rel="modulepreload" crossorigin href="/assets/vendor-react-Dlo2amMx.js">
    <link rel="modulepreload" crossorigin href="/assets/vendor-other-D6L38NEy.js">
    <link rel="modulepreload" crossorigin href="/assets/shared-types-AubQFoZS.js">
    <link rel="modulepreload" crossorigin href="/assets/shared-utils-DGd9xWbF.js">
    <link rel="modulepreload" crossorigin href="/assets/shared-ui-EpN3MaA1.js">
    <link rel="modulepreload" crossorigin href="/assets/shared-table-DTsj56PB.js">
    <link rel="modulepreload" crossorigin href="/assets/shared-widgets-Cx4SW8hM.js">
    <link rel="modulepreload" crossorigin href="/assets/merchant-PrintChainControlFab-DXkRJXa8.js">
    <link rel="preload" as="style" href="/assets/index-mf33zFc5.css" crossorigin onload="this.onload=null;this.rel='stylesheet'"><noscript><link rel="stylesheet" href="/assets/index-mf33zFc5.css" crossorigin></noscript>
  </head>
  <body class="bg-white text-[#1a1c1b] antialiased selection:bg-neutral-900 selection:text-white">
    <!-- ============================================================================
         首屏静态骨架（2026-11-08 新增 · 阶段1「FCP 与 JS 解耦」）
         ----------------------------------------------------------------------------
         为什么要有它：
           本应用是纯 CSR，`#root` 原本是空的。浏览器必须下完并执行完 ~886KB JS
           才能画出第一个像素 —— 在慢链路（实测 47KB/s）上 FCP 因此高达 16~21 秒。
         它怎么工作：
           骨架是纯 HTML + 内联 <style>（同一个文档内，零额外请求），并直接写在
           #root 里面。React 用 createRoot().render() 挂载时会清空容器内容，
           骨架随之自动消失，不需要任何 JS 参与清理。
         视觉对齐（均来自线上实测，避免切换时跳动）：
           手机壳 430×844、边框 1px #e2e3e1；顶栏 74px；左侧分类栏 64px；
           吸顶分类条 33px；列表行 124px（首屏默认是列表视图，不是网格）；
           底部导航 60px。宽屏 ≥1024px 才套手机壳，窄屏铺满。
         无障碍：aria-hidden + pointer-events:none，读屏与点击均穿透。
         ============================================================================ -->
    <div id="root"
      ><div id="ur-boot-skeleton" aria-hidden="true">
        <div class="ur-sk-phone">
          <div class="ur-sk-card">
            <!-- 顶栏 74px：上排=服务方式胶囊 + 地址 + 右侧功能方块；下排=视图切换 + 搜索 -->
            <div class="ur-sk-hdr">
              <div class="ur-sk-hdr1">
                <span class="ur-sk-pill ur-sk-txt">外卖</span>
                <span class="ur-sk-pill ur-sk-txt">堂食</span>
                <span class="ur-sk-pill ur-sk-txt">自提</span>
                <span class="ur-sk-pill ur-sk-txt" style="width:92px;height:24px">静安大悦城北座…</span>
                <span style="flex:1 1 auto"></span>
                <span class="ur-sk-b ur-sk-sq"></span>
                <span class="ur-sk-b ur-sk-sq"></span>
                <span class="ur-sk-b ur-sk-sq"></span>
              </div>
              <div class="ur-sk-hdr2">
                <span class="ur-sk-b ur-sk-sq" style="width:26px;height:26px"></span>
                <span class="ur-sk-b ur-sk-search"></span>
              </div>
            </div>

            <!-- 主体：左侧分类竖栏 64px + 右侧分类吸顶条 + 菜品列表 -->
            <div class="ur-sk-main">
              <div class="ur-sk-side">
                <span class="ur-sk-b ur-sk-cat" style="background:#1a1c1b;background-image:none;animation:none"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
                <span class="ur-sk-b ur-sk-cat"></span>
              </div>
              <div class="ur-sk-right">
                <div class="ur-sk-catbar">
                  <span class="ur-sk-b" style="width:14px;height:14px;border-radius:3px"></span>
                  <span class="ur-sk-txt ur-sk-txt-strong">热搜爆款</span>
                  <span class="ur-sk-txt" style="font-size:9px;letter-spacing:0.04em">POPULAR HITS</span>
                  <span style="flex:1 1 auto"></span>
                  <span class="ur-sk-txt" style="font-size:9px">11 ITEMS</span>
                </div>
                <!-- 6 条菜品行，超出部分被卡片裁掉 -->
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:64%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:46%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:82%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:58%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:42%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:76%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:70%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:50%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:80%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:62%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:44%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:74%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:56%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:46%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:78%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
                <div class="ur-sk-row">
                  <span class="ur-sk-b ur-sk-thumb"></span>
                  <div class="ur-sk-rowbody">
                    <span class="ur-sk-b" style="width:66%;height:13px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:40%;height:9px;margin-bottom:7px"></span>
                    <span class="ur-sk-b" style="width:72%;height:9px"></span>
                    <div class="ur-sk-rowfoot">
                      <span class="ur-sk-b" style="width:40px;height:13px"></span>
                      <span class="ur-sk-b" style="width:66px;height:20px;border-radius:4px"></span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 底部导航 60px，6 个 tab，首个为选中态 -->
            <div class="ur-sk-nav">
              <div class="ur-sk-tab ur-sk-tab-on">
                <span class="ur-sk-b ur-sk-tabicon"></span>
                <span class="ur-sk-b" style="width:24px;height:7px"></span>
              </div>
              <div class="ur-sk-tab"><span class="ur-sk-b ur-sk-tabicon"></span><span class="ur-sk-b" style="width:24px;height:7px"></span></div>
              <div class="ur-sk-tab"><span class="ur-sk-b ur-sk-tabicon"></span><span class="ur-sk-b" style="width:24px;height:7px"></span></div>
              <div class="ur-sk-tab"><span class="ur-sk-b ur-sk-tabicon"></span><span class="ur-sk-b" style="width:24px;height:7px"></span></div>
              <div class="ur-sk-tab"><span class="ur-sk-b ur-sk-tabicon"></span><span class="ur-sk-b" style="width:24px;height:7px"></span></div>
              <div class="ur-sk-tab"><span class="ur-sk-b ur-sk-tabicon"></span><span class="ur-sk-b" style="width:24px;height:7px"></span></div>
            </div>
          </div>
          <div class="ur-sk-caption">iPhone 15 Pro Max · 430×932 · 食客端全链路桥口</div>
        </div>
      </div>
      <style>
        #ur-boot-skeleton {
          position: fixed;
          inset: 0;
          z-index: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #f5f5f3;
          pointer-events: none;
          font-family: "Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
            "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", sans-serif;
        }
        .ur-sk-phone { display: flex; flex-direction: column; align-items: center; gap: 8px; }
        .ur-sk-card {
          width: 430px;
          height: 844px;
          max-height: calc(100dvh - 56px);
          background: #fff;
          border: 1px solid #e2e3e1;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }
        .ur-sk-caption { font-size: 11px; letter-spacing: 0.02em; color: #9a9a96; }

        /* 顶栏 74px */
        .ur-sk-hdr { flex: 0 0 auto; height: 74px; border-bottom: 1px solid #ececec; display: flex; flex-direction: column; }
        .ur-sk-hdr1 { height: 38px; display: flex; align-items: center; gap: 6px; padding: 0 10px; }
        .ur-sk-hdr2 { height: 35px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border-top: 1px solid #f2f2f2; }

        /* 主体 */
        .ur-sk-main { flex: 1 1 auto; display: flex; min-height: 0; }
        .ur-sk-side {
          flex: 0 0 64px; width: 64px; border-right: 1px solid #f0f0f0;
          display: flex; flex-direction: column; align-items: center; gap: 13px; padding-top: 10px;
        }
        .ur-sk-cat { width: 36px; height: 36px; border-radius: 8px; flex: 0 0 auto; }
        .ur-sk-right { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
        .ur-sk-catbar {
          flex: 0 0 auto; height: 33px; display: flex; align-items: center; gap: 8px;
          padding: 0 10px; border-bottom: 1px solid #f0f0f0;
        }
        .ur-sk-row {
          flex: 0 0 auto; height: 124px; display: flex; gap: 10px;
          padding: 9px 10px; border-bottom: 1px solid #f4f4f4; box-sizing: border-box;
        }
        .ur-sk-thumb { flex: 0 0 auto; width: 72px; height: 72px; border-radius: 5px; }
        .ur-sk-rowbody { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; }
        .ur-sk-rowfoot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; }

        /* 底部导航 60px */
        .ur-sk-nav { flex: 0 0 auto; height: 60px; border-top: 1px solid #ececec; display: flex; align-items: center; }
        .ur-sk-tab {
          flex: 1 1 0; display: flex; flex-direction: column; align-items: center; gap: 5px;
          padding: 6px 0; margin: 0 2px; border-radius: 8px;
        }
        .ur-sk-tab-on { background: #eef3fe; border: 1px solid #cfdcf7; }
        .ur-sk-tabicon { width: 22px; height: 22px; border-radius: 6px; }

        /* 通用占位块 + 微光扫动 */
        .ur-sk-pill {
          height: 26px; border-radius: 999px;
          background: #f3f3f1; border: 1px solid #ececea;
          overflow: hidden;
        }
        .ur-sk-txt {
          display: inline-flex; align-items: center; justify-content: center;
          font-size: 12px; line-height: 1; color: #8f8f8b; white-space: nowrap;
          padding: 0 10px; box-sizing: border-box;
        }
        .ur-sk-txt-strong { color: #1a1c1b; font-weight: 700; font-size: 12px; padding: 0; }
        .ur-sk-sq { width: 26px; height: 26px; border-radius: 7px; flex: 0 0 auto; }
        .ur-sk-search { flex: 1 1 auto; height: 26px; border-radius: 8px; }
        .ur-sk-b {
          display: block;
          background-color: #ededed;
          background-image: linear-gradient(90deg, #ededed 0%, #f7f7f7 40%, #ededed 80%);
          background-size: 320px 100%;
          background-repeat: no-repeat;
          border-radius: 4px;
          animation: ur-sk-shimmer 1.3s linear infinite;
        }
        @keyframes ur-sk-shimmer {
          0% { background-position: -220px 0; }
          100% { background-position: 330px 0; }
        }
        @media (prefers-reduced-motion: reduce) { .ur-sk-b { animation: none; } }

        /* 窄屏（真实 App 不套手机壳）：骨架同样铺满 */
        @media (max-width: 1023px) {
          #ur-boot-skeleton { background: #fff; align-items: stretch; }
          .ur-sk-phone { gap: 0; width: 100%; }
          .ur-sk-card { width: 100%; height: 100%; max-height: none; border: 0; }
          .ur-sk-caption { display: none; }
        }
      </style>
    </div>
  </body>
</html>

