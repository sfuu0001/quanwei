import {
  ReceiptCopy,
  AestheticPreset,
  MechanicalSettings,
  TemplateSuite,
} from '../types/receipt';
import { suite1 } from './suites/suite1';
import { suite2 } from './suites/suite2';
import { suite3 } from './suites/suite3';
import { suite4 } from './suites/suite4';
import { suite5 } from './suites/suite5';
import { suite6 } from './suites/suite6';
import { suite7 } from './suites/suite7';
import { suite8 } from './suites/suite8';

export const STITCH_PROJECT_INFO = {
  title: 'Minimalist Editor Design Tokens',
  id: '447062741567893503',
  screensCount: 7,
};

export const INITIAL_MECHANICAL_SETTINGS: MechanicalSettings = {
  fontSizePt: 9.5,
  tableScale: '3x',
  lineSpacingPx: 4,
  marginMm: 2.5,
  topFeedRows: 2,
  cutFeedRows: 4,
  rollWidth: '80',
  fontType: 'hei',
  renderMode: 'fancy',
  rasterOverlay: false,
  zoom: 100,
  printDensity: 100,
  cutOffsetDots: 0,
};

// 7套穿透模板套系数据库 (7 Suites × 7 Copies = 49 dedicated business copy templates)
export const TEMPLATE_SUITES: TemplateSuite[] = [
  suite1,
  suite2,
  suite3,
  suite4,
  suite5,
  suite6,
  suite7,
  suite8,
];

// Flat export of initial copies for compatibility
export const INITIAL_COPIES: ReceiptCopy[] = TEMPLATE_SUITES[0].copies;

export const INITIAL_PRESETS: AestheticPreset[] = TEMPLATE_SUITES.map((suite, idx) => ({
  id: `p${idx + 1}`,
  screenId: suite.screenId,
  name: suite.title,
  desc: suite.subtitle,
  fontType: suite.fontType,
  primaryWrap: suite.primaryWrap,
  align: suite.align,
  lineSpacing: suite.lineSpacing,
  fontSizePt: suite.fontSizePt,
  tableScale: suite.tableScale,
  invertTable: suite.invertTable,
}));
