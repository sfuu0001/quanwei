import { useEffect } from 'react';

export const sc = {
  color: {
    brandPrimary: '#006494',
    brandPrimarySoft: '#E8F3FA',
    brandAccent: '#3BB4FE',
    brandDeep: '#001020',
    inkStrong: '#111827',
    inkBody: '#71767B',
    inkMuted: '#8A9096',
    lineStrong: '#CCCCCC',
    lineSoft: '#E2E2DF',
    surfaceBase: '#FCFCFB',
    surfaceRaised: '#F8F8F6',
    surfaceSunken: '#F6F6F4',
    surfaceAlt: '#F4F4F2',
    surfaceDim: '#F0F0EE',
    surfaceHigh: '#F9F9F8',
    surfaceChip: '#EAEAE8',
    surfaceChipStrong: '#E4E4E0',
    stateDanger: '#D32F2F',
    stateWarn: '#C26D00',
  },
  effect: {
    brandGlow: 'rgba(0, 100, 148, 0.5)',
    brandAccentGlow: 'rgba(59, 180, 254, 0.6)',
  },
  text: {
    '2xs': '9.5px',
    xs: '10px',
    xs_plus: '10.5px',
    sm: '11px',
    sm_plus: '11.5px',
    base: '13px',
    md: '14px',
    lg: '15px',
    display: '32px',
  },
  radius: { xs: '2px', sm: '3px', md: '4px', full: '9999px' },
  shadow: { sm: 'shadow-sm', lg: 'shadow-lg', xl: 'shadow-xl' },
  space: { s4: '4px', s6: '6px', s8: '8px', s10: '10px', s12: '12px', s16: '16px', s24: '24px' },
} as const;

export type ScTokenGroup = keyof typeof sc;

/** 生成 CSS 变量引用：cssVar('line.soft') 或 cssVar('color.brand.primary') → 'var(--sc-...)' */
export const cssVar = (path: string): string =>
  `var(--sc-${path.replace(/^(color|effect)\./, '').replace(/\./g, '-')})`;

export const scText = {
  t2xs: '9.5px',
  txs: '10px',
  txsPlus: '10.5px',
  tsm: '11px',
  tsmPlus: '11.5px',
  tbase: '13px',
  tmd: '14px',
  tlg: '15px',
  display: '32px',
} as const;

export const scMotion = {
  easeOut: 'cubic-bezier(0.22, 1, 0.36, 1)',
  easeSpring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  durFast: 150,
  durNormal: 220,
  durSlow: 320,
  staggerStepMs: 45,
} as const;

export const scBreakpoints = {
  xs: 420,
  sm: 640,
  md: 768,
  lg: 1024,
  xl: 1280,
} as const;

export const WIDTH_SNAP_TARGETS = [60, 75, 90, 100] as const;
export const SAFE_MARGIN_SNAP_TARGETS = [0, 8, 16, 24] as const;

/** 磁吸滑块：宽度档位 60% / 75% / 90% / 100%（阈值 ±2%） */
export function snapWidthPercent(value: number, threshold = 2): number {
  const clamped = Math.min(100, Math.max(50, Math.round(value)));
  for (const target of WIDTH_SNAP_TARGETS) {
    if (Math.abs(clamped - target) <= threshold) return target;
  }
  return clamped;
}

/** 磁吸滑块：安全边距 0 / 8 / 16 / 24px（阈值 ±1px） */
export function snapSafeMarginPx(value: number, threshold = 1): number {
  const clamped = Math.min(32, Math.max(0, Math.round(value)));
  for (const target of SAFE_MARGIN_SNAP_TARGETS) {
    if (Math.abs(clamped - target) <= threshold) return target;
  }
  return clamped;
}

let activeScrollLockCount = 0;
let savedOverflow = '';

/** 弹窗打开时锁定背景滚动（引用计数，支持嵌套弹窗） */
export function useBodyScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    if (activeScrollLockCount === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    activeScrollLockCount += 1;
    return () => {
      activeScrollLockCount = Math.max(0, activeScrollLockCount - 1);
      if (activeScrollLockCount === 0) {
        document.body.style.overflow = savedOverflow;
      }
    };
  }, [locked]);
}
