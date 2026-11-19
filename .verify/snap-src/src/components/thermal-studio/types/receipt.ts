export type RollWidth = '58' | '80';
export type FontType = 'hei' | 'mono' | 'serif';
export type RenderMode = 'fancy' | 'standard_text';

export type NodeWrapStyle = 'standard_border' | 'stamp_voucher' | 'vip_black_gold' | 'black_invert_banner' | 'dashed_divider' | 'none';
export type NodeAlign = 'left' | 'center' | 'right';
export type NodeScale = '1x' | '2x' | '3x' | '4x' | '6x' | '8x';
export type UnderlineStyle = 'none' | 'single' | 'double';
export type HardwareFont = 'fontA' | 'fontB';
export type FontWeight = 'normal' | 'medium' | 'semibold' | 'bold' | 'black';

export type ContainerLayoutDirection = 'column' | 'row';
export type ContainerJustify = 'between' | 'around' | 'start' | 'center' | 'end';
export type ContainerColumnLayout = '1-col' | '2-col-kv' | '3-col-table' | '4-col-dense';
export type ContainerDivider = 'none' | 'solid_1px' | 'dashed_2x' | 'dotted' | 'sawtooth';

export type ContainerType =
  | 'CONT-HEAD'
  | 'CONT-META'
  | 'CONT-BODY'
  | 'CONT-CALC'
  | 'CONT-PERK'
  | 'CONT-FOOT';

export interface ReceiptContainer {
  id: string;
  type: ContainerType;
  name: string;
  title: string;
  tag: string;
  icon: string;
  desc: string;
  hardwareOpcodes: string[];
  startDotRow: number;
  heightDots: number;
  nodeIds: string[];
  // Extended layout properties
  layoutDirection?: ContainerLayoutDirection;
  layoutJustify?: ContainerJustify;
  columnLayout?: ContainerColumnLayout;
  paddingYDots?: number;
  gapDots?: number;
  dividerStyle?: ContainerDivider;
}

export interface ReceiptNode {
  id: string;
  containerId?: string;
  name: string;
  type: 'BMP' | 'TXT' | 'QR2D' | 'BARCODE' | 'GRID' | 'STAMP';
  path: string;
  text: string;
  wrapStyle: NodeWrapStyle;
  align: NodeAlign;
  scale: NodeScale;
  doubleStrike: boolean;
  invertPrint: boolean;
  underline?: UnderlineStyle;
  rotate90?: boolean;
  upsideDown?: boolean;
  hardwareFont?: HardwareFont;
  scaleWidth?: NodeScale;
  scaleHeight?: NodeScale;
  charSpacingDots?: number;
  paddingStyle?: 'compact' | 'standard' | 'relaxed';
  
  // Extended: 字符边距与缩进
  paddingTopDots?: number;
  paddingBottomDots?: number;
  paddingXDots?: number;
  indentDots?: number;

  // Extended: 大小微调与字号
  fontSizePt?: number;
  aspectRatioLocked?: boolean;

  // Extended: 粗细与重叠冲击
  fontWeight?: FontWeight;
  doubleStrikeG?: boolean; // ESC G (加黑重叠击打)
  inkingDensity?: number; // 80% ~ 150%

  // Extended: 容器内元素布局属性
  layoutDirection?: ContainerLayoutDirection;
  layoutJustify?: ContainerJustify;
  columnLayout?: ContainerColumnLayout;

  // Extended: 行高、代码页与字符变换
  lineHeight?: number; // 1.0 ~ 2.5
  textTransform?: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  strikethrough?: boolean;
  leaderDots?: boolean; // 引出点线 ········
  prefixText?: string;
  suffixText?: string;

  // Extended: 条码与图元参数
  qrEcc?: 'L' | 'M' | 'Q' | 'H';
  qrSize?: number;
  barcodeFormat?: 'CODE128' | 'EAN13' | 'CODE39' | 'UPCA' | 'ITF14';
  barcodeHeight?: number; // 24 ~ 192 dots
  barcodeWidth?: number; // 1 ~ 6 dots
  barcodeHri?: 'none' | 'below' | 'above' | 'both';
  barcodeHriFont?: 'fontA' | 'fontB';
  ditherMode?: 'floyd_steinberg' | 'bayer_4x4' | 'threshold' | 'atkinson';

  // Extended: 硬件外设动作
  cashDrawerKick?: boolean; // ESC p
  buzzerBeepCount?: number; // ESC B

  meta?: {
    subtext?: string;
    widthDots?: number;
    heightDots?: number;
    price?: string;
    quantity?: number;
    note?: string;
    // 结构化子行（编译器与预览共用——预览演示内容必须落进数据，见 2026-09-30 对照修复）
    lines?: Array<{ l: string; r?: string; note?: string; bold?: boolean; dots?: boolean }>;
    // WYSIWYG 盒装上下小字（2026-09-30 样张保真：盒内主文案上方/下方的辅助行）
    boxTop?: string;
    boxBottom?: string;
  };
}

export interface ReceiptCopy {
  id: string;
  suiteId?: string;
  screenId?: string;
  number: number;
  title: string;
  subtitle: string;
  tag: string;
  status: 'editing' | 'ready' | 'test';
  containers?: ReceiptContainer[];
  nodes: ReceiptNode[];
  /** 样张保真模式（WYSIWYG）：编译器不再注入通用票头/票尾，数据即全部版面 */
  fidelity?: boolean;
}

export interface TemplateSuite {
  id: string;
  screenId: string;
  title: string;
  subtitle: string;
  category: string;
  tag: string;
  badge: string;
  fontType: FontType;
  primaryWrap: NodeWrapStyle;
  align: NodeAlign;
  lineSpacing: number;
  fontSizePt: number;
  tableScale: '1x' | '2x' | '3x';
  invertTable: boolean;
  copies: ReceiptCopy[];
}

export interface AestheticPreset {
  id: string;
  screenId?: string;
  name: string;
  desc: string;
  fontType: FontType;
  primaryWrap: NodeWrapStyle;
  align: NodeAlign;
  lineSpacing: number;
  fontSizePt: number;
  tableScale: '1x' | '2x' | '3x';
  invertTable: boolean;
}

export interface MechanicalSettings {
  fontSizePt: number;
  tableScale: '1x' | '2x' | '3x';
  lineSpacingPx: number;
  marginMm: number;
  topFeedRows: number;
  cutFeedRows: number;
  rollWidth: RollWidth;
  fontType: FontType;
  renderMode: RenderMode;
  rasterOverlay: boolean;
  zoom: number;
  printDensity?: number; // 70% ~ 130%
  cutOffsetDots?: number; // -16 dots ~ +32 dots
  codePage?: 'GB18030' | 'PC437' | 'UTF-8' | 'CP850';
  cashDrawerKick?: boolean;
  buzzerBeepCount?: number;
  cutMode?: 'full' | 'partial' | 'feed_and_cut';
}
