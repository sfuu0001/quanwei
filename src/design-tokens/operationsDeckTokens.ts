/**
 * OPERATIONS_DECK V5.0 MESH DISPATCH — DECK v2 「工业副本」配色令牌 (TS 事实源)
 * ---------------------------------------------------------------------------
 * 取向：冷钢工业（Cold Steel Industrial）
 * 权威数据源与 Tailwind 工具类见 src/index.css 的 @theme 块；本文件供 JS 侧读取、
 * 导出（MerchantOperationsDeck 的令牌面板/下载）与文档化使用。
 * 规范：组件内禁止裸 hex —— 一律使用 bg-deck-* / text-deck-* / border-deck-* 工具类。
 * 兼容：V4.8 的 color.neutral / color.status 结构保留（值已迁移到 v2 取向）。
 */

export const operationsDeckTokens = {
  $name: 'DECK v2 Industrial Replica Design System',
  $version: '5.0.0',
  $description: '冷钢工业配色：冷灰中性系 + 延续品牌蓝识别度，仪表盘级扁平高对比；全渠道订单中心（工业副本）权威令牌',

  // 1. 语义角色层（组件消费入口 · 与 index.css @theme 一一对应）
  role: {
    surface: {
      0: '#ffffff',
      1: '#fafbfc',
      2: '#f2f5f7',
      3: '#e9eef2'
    },
    ink: {
      1: '#14181c',
      2: '#3d444c',
      3: '#6b7480',
      inv: '#ffffff'
    },
    line: {
      1: '#ccd2d8',
      2: '#e6eaed'
    },
    brand: {
      solid: '#0a5c86',
      strong: '#063f5c',
      bg: '#eef4f8'
    },
    status: {
      success: { solid: '#0d7a4f', strong: '#0b6a45', bg: '#eef7f2' },
      warn: {
        solid: '#c67c0a',
        strong: '#8a5307',
        accent: '#b0430a',
        deep: '#7a3a10',
        line: '#e6cda6',
        bg: '#fdf6ec',
        bgSoft: '#fffbf2'
      },
      danger: { solid: '#b3261e', bg: '#fdf1f1' },
      info: { solid: '#1f6fb2', bg: '#eef5fb' }
    }
  },

  // 2. 兼容层（V4.8 结构保真，取值已迁移 v2）
  color: {
    base: { white: '#ffffff', black: '#000000', transparent: 'transparent' },
    neutral: {
      50: '#fafbfc',
      100: '#f2f5f7',
      200: '#e9eef2',
      300: '#e6eaed',
      400: '#ccd2d8',
      500: '#a9b3bd',
      600: '#6b7480',
      700: '#4d555e',
      800: '#3d444c',
      900: '#1b2026',
      950: '#14181c'
    },
    status: {
      success: { bg: '#eef7f2', border: 'rgba(13, 122, 79, 0.3)', solid: '#0d7a4f', text: '#0b6a45', label: '营运在线 / 正常 / 恒温稳态' },
      info: { bg: '#eef5fb', border: 'rgba(31, 111, 178, 0.3)', solid: '#1f6fb2', text: '#1f6fb2', label: '外卖专送 / 堂食就席 / 调度流转' },
      warning: { bg: '#fdf6ec', border: 'rgba(198, 124, 10, 0.3)', solid: '#c67c0a', text: '#8a5307', label: '排队拥堵 / 即将到车 / 缓冲预警' },
      danger: { bg: '#fdf1f1', border: 'rgba(179, 38, 30, 0.4)', solid: '#b3261e', text: '#b3261e', label: '紧急熔断 / 缺料故障 / 超时' },
      idle: { bg: '#fafbfc', border: '#ccd2d8', solid: '#6b7480', text: '#6b7480', label: '空置待命 / 维保离线' }
    }
  },

  // 3. 排版（未变更）
  typography: {
    fontFamily: {
      heading: '"Space Grotesk", system-ui, -apple-system, sans-serif',
      body: '"Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif',
      mono: '"Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif'
    },
    fontSize: { micro: '10px', xs: '11px', sm: '12px', base: '14px', md: '15px', lg: '18px', xl: '20px', '2xl': '24px', '3xl': '30px' },
    lineHeight: { none: '1', tight: '1.2', snug: '1.35', normal: '1.5', relaxed: '1.65' },
    fontWeight: { normal: '400', medium: '500', semibold: '600', bold: '700' },
    letterSpacing: { tighter: '-0.03em', tight: '-0.015em', normal: '0', wide: '0.04em', wider: '0.08em', widest: '0.12em' }
  },

  // 4. 间距 / 圆角 / 阴影（未变更）
  spacing: { 0: '0px', 0.5: '2px', 1: '4px', 1.5: '6px', 2: '8px', 2.5: '10px', 3: '12px', 3.5: '14px', 4: '16px', 5: '20px', 6: '24px', 8: '32px', 10: '40px', 12: '48px' },
  radii: { none: '0px', sharp: '1px', badge: '2px', control: '3px', modal: '4px', full: '9999px' },
  elevation: {
    none: 'none',
    micro: '0 1px 1px rgba(0, 0, 0, 0.02)',
    card: '0 1px 2px rgba(0, 0, 0, 0.03)',
    dropdown: '0 4px 12px rgba(0, 0, 0, 0.08)',
    modal: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.05)'
  },

  // 5. 动效（未变更）
  motion: {
    duration: { fast: '150ms', normal: '200ms', slow: '300ms' },
    easing: {
      standard: 'cubic-bezier(0.2, 0.0, 0, 1.0)',
      decelerate: 'cubic-bezier(0.0, 0.0, 0.2, 1)',
      accelerate: 'cubic-bezier(0.3, 0.0, 1, 1)'
    }
  }
} as const;

export type OperationsDeckTokens = typeof operationsDeckTokens;
