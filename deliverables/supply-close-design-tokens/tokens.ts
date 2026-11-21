/** 供售打样 / 打烊盘点 设计令牌（由 design-tokens.json 生成，勿手改）
 *  来源：MerchantPrecisionConsoleV2.tsx + InventoryView.tsx · 2026-11-21
 *  用法：import { sc, cssVar } from './tokens';
 *        <button style={{ background: sc.color.brandPrimary }} />
 *        <div style={{ borderColor: cssVar('line.soft') }} />
 */

export const sc = {
  color: {
    brandPrimary: '#006494', // 41 处 · text 21 · bg 12 · border 8
    brandPrimarySoft: '#E8F3FA', // 4 处 · bg 4（选中态浅底）
    brandAccent: '#3BB4FE', // 5 处 · bg 3 · text 2
    brandDeep: '#001020', // 3 处 · bg 3（深色条）
    inkStrong: '#111827', // 25 处 · text 24（标题 / 数值）
    inkBody: '#71767B', // 39 处 · text 39（正文 / 标签）
    inkMuted: '#8A9096', // 5 处 · bg 5（次级分隔 / 占位）
    lineStrong: '#CCCCCC', // 13 处 · border 13
    lineSoft: '#E2E2DF', // 16 处 · border 16
    surfaceBase: '#FCFCFB', // 2 处 · bg 2（面板底）
    surfaceRaised: '#F8F8F6', // 3 处 · bg 3（卡片）
    surfaceSunken: '#F6F6F4', // 2 处 · bg 2（凹陷区）
    surfaceAlt: '#F4F4F2', // 2 处 · bg 2（交替行）
    surfaceDim: '#F0F0EE', // 1 处 · bg 1
    surfaceHigh: '#F9F9F8', // 1 处 · bg 1
    surfaceChip: '#EAEAE8', // 6 处 · bg 6（标签 / 胶囊）
    surfaceChipStrong: '#E4E4E0', // 3 处 · bg 3（胶囊按下）
    stateDanger: '#D32F2F', // 6 处 · text 5 · bg 1
    stateWarn: '#C26D00', // 7 处 · text 4 · bg 2
  },
  effect: {
    brandGlow: 'rgba(0, 100, 148, 0.5)', // 3 处
    brandAccentGlow: 'rgba(59, 180, 254, 0.6)', // 1 处
  },
  text: {
    2xs: '9.5px', // 5 处
    xs: '10px', // 17 处
    xs_plus: '10.5px', // 8 处
    sm: '11px', // 13 处
    sm_plus: '11.5px', // 1 处
    base: '13px', // 5 处
    md: '14px', // 1 处
    lg: '15px', // 1 处
    display: '32px', // 1 处
  },
  radius: { xs: '2px', sm: '3px', md: '4px', full: '9999px' },
  shadow: { sm: 'shadow-sm', lg: 'shadow-lg', xl: 'shadow-xl' },
  space: { s4: '4px', s6: '6px', s8: '8px', s10: '10px', s12: '12px', s16: '16px', s24: '24px' },
} as const;

export type ScTokenGroup = keyof typeof sc;

/** 生成 CSS 变量引用：cssVar('color.brand.primary') → 'var(--sc-color-brand-primary)' */
export const cssVar = (path: string): string => `var(--sc-${path.replace(/\./g, '-')})`;
