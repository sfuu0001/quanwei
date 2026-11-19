export type RollWidth = '58' | '80';
export type FontType = 'hei' | 'mono' | 'serif';
export type RenderMode = 'fancy' | 'standard_text';

export type NodeWrapStyle = 'standard_border' | 'stamp_voucher' | 'vip_black_gold' | 'black_invert_banner' | 'none';
export type NodeAlign = 'left' | 'center' | 'right';
export type NodeScale = '1x' | '2x' | '3x';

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
  meta?: {
    subtext?: string;
    widthDots?: number;
    heightDots?: number;
    price?: string;
    quantity?: number;
    note?: string;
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
}
