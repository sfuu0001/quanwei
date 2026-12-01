/**
 * 出摊排期数据 —— 独立餐车表单隔离（2026-11-29）
 * ----------------------------------------------------------------------------
 * 每辆餐车拥有完全独立的排期表单：休摊日 / 夜宵延长日 / 每日备注
 * 均按 truckId 维度隔离，切换餐车后食客端排期日历与时段流转互不影响。
 * 数据形状与首屏设计稿（stitch 首屏源码）的 scheduleMonths 对齐。
 */
export interface ScheduleMonth {
  /** 年份 */
  year: number;
  /** 月 1-12 */
  month: number;
  /** 该月天数 */
  days: number;
  /** 该月 1 日是星期几：1=周一 … 7=周日 */
  firstWeekday: number;
  /** 休摊日（日期号） */
  restDays: number[];
  /** 夜宵延长日（日期号） */
  extendedDays: number[];
  /** 特别备注（日期号 → 文案） */
  notes: Record<number, string>;
}

/* ---- 01 车 · 静安大悦城（设计稿原数据） ---- */
const TRUCK01: ScheduleMonth[] = [
  {
    year: 2026, month: 10, days: 31, firstWeekday: 4,
    restDays: [5, 12, 19, 26],
    extendedDays: [1, 2, 3, 10, 17, 24, 31],
    notes: {
      1: '国庆市集专场 · 静安大悦城北广场加开午夜场',
      5: '周一设备深度清洁与牛骨汤底集中熬制',
      31: '万圣夜宵延长营业至 23:30，赠手工冰粉'
    }
  },
  {
    year: 2026, month: 11, days: 30, firstWeekday: 7,
    restDays: [2, 9, 16, 23, 30],
    extendedDays: [7, 14, 21, 28],
    notes: {
      7: '静安大悦城北广场 · 周六夜宵延长至 23:30',
      11: '双11档期 · 堂食/自提满 ¥25 立减 ¥6 全天可用',
      28: '静安大悦城北广场 · 周末夜宵延长1小时，加推限量牛骨浓汤',
      30: '月末餐车例行保养休摊，次日 10:30 恢复'
    }
  },
  {
    year: 2026, month: 12, days: 31, firstWeekday: 2,
    restDays: [7, 14, 21, 28],
    extendedDays: [5, 12, 19, 24, 25, 26],
    notes: {
      24: '平安夜冬日暖胃专场 · 免费续加现熬牛骨热汤',
      25: '圣诞市集驻点 · 营业延长至 23:30',
      31: '跨年夜通宵出摊预告 · 敬请提前预约自提'
    }
  }
];

/* ---- 02 车 · 市北高新（煎炸料理）独立排期 ---- */
const TRUCK02: ScheduleMonth[] = [
  {
    year: 2026, month: 10, days: 31, firstWeekday: 4,
    restDays: [6, 13, 20, 27],
    extendedDays: [3, 4, 11, 18, 25],
    notes: {
      3: '市北高新园区宵夜档 · 现炸天妇罗限时加推',
      13: '油炸设备月度保养 · 全车深度除垢',
      31: '万圣园区夜市 · 招牌炸鸡买一送一'
    }
  },
  {
    year: 2026, month: 11, days: 30, firstWeekday: 7,
    restDays: [3, 10, 17, 24],
    extendedDays: [6, 7, 13, 20, 27],
    notes: {
      6: '市北高新晚市延长至 23:00 · 现炸串拼盘半价',
      11: '双11炸物狂欢 · 满 ¥30 赠爆浆鸡块 3 块',
      24: '月末盘点休摊前最后一天 · 全场 88 折'
    }
  },
  {
    year: 2026, month: 12, days: 31, firstWeekday: 2,
    restDays: [8, 15, 22, 29],
    extendedDays: [4, 11, 18, 24, 25, 31],
    notes: {
      24: '平安夜热红酒 × 炸物专场 · 营业至 23:00',
      31: '跨年夜园区钟楼前驻点 · 通宵炸物档'
    }
  }
];

/* ---- 03 车 · 陆家嘴（流动快取）独立排期 ---- */
const TRUCK03: ScheduleMonth[] = [
  {
    year: 2026, month: 10, days: 31, firstWeekday: 4,
    restDays: [4, 11, 18, 25],
    extendedDays: [9, 10, 16, 23, 30],
    notes: {
      9: '陆家嘴中心绿地音乐节驻点 · 全天快取档',
      18: '绿地灯光秀专场 · 延长至 23:00'
    }
  },
  {
    year: 2026, month: 11, days: 30, firstWeekday: 7,
    restDays: [4, 11, 18, 25],
    extendedDays: [7, 8, 14, 21, 28],
    notes: {
      7: '陆家嘴金融城周末市集 · 快取窗加开双通道',
      11: '双11写字楼团购日 · 满 ¥40 立减 ¥8'
    }
  },
  {
    year: 2026, month: 12, days: 31, firstWeekday: 2,
    restDays: [9, 16, 23, 30],
    extendedDays: [5, 12, 19, 26, 31],
    notes: {
      31: '跨年灯光秀专场 · 环球金融塔下通宵快取'
    }
  }
];

/* ---- 04 车 · 静安国际中心（黑曜石旗舰）独立排期 ---- */
const TRUCK04: ScheduleMonth[] = [
  {
    year: 2026, month: 10, days: 31, firstWeekday: 4,
    restDays: [7, 14, 21, 28],
    extendedDays: [2, 3, 9, 16, 23, 30],
    notes: {
      2: '汉中路光复路口旗舰首夜 · 黑金卡友专享试吃',
      28: '旗舰车月度品鉴会 · 主理人定制隐藏菜单'
    }
  },
  {
    year: 2026, month: 11, days: 30, firstWeekday: 7,
    restDays: [5, 12, 19, 26],
    extendedDays: [6, 7, 13, 20, 27],
    notes: {
      6: '静安国际中心周末夜宵 · 牛舌饭限量 50 份',
      11: '双11黑金会员日 · 全场满 ¥50 立减 ¥11'
    }
  },
  {
    year: 2026, month: 12, days: 31, firstWeekday: 2,
    restDays: [6, 13, 20, 27],
    extendedDays: [4, 11, 18, 24, 25, 31],
    notes: {
      24: '平安夜极炙和牛拼盘限定 · 需提前 2 小时预约',
      31: '跨年夜旗舰通宵档 · 元旦限定和牛套餐首发'
    }
  }
];

/** 按 truckId 隔离的排期表单（每车独立，切换餐车互不影响） */
export const TRUCK_SCHEDULES: Record<string, ScheduleMonth[]> = {
  'truck-01': TRUCK01,
  'truck-02': TRUCK02,
  'truck-03': TRUCK03,
  'truck-04': TRUCK04
};

/** 取指定餐车的排期：商家端覆盖层优先 → 静态默认 → 01 车兜底 */
export function getTruckSchedule(truckId: string): ScheduleMonth[] {
  /* 解耦自 truckEntryConfig（2026-12-01 v2 删除首屏引擎）：直接读首屏配置分桶的排期覆盖，缺省为空 */
  let override: ScheduleMonth[] | null = null;
  try {
    const raw = window.localStorage.getItem('obsidian_truck_entry_config');
    const bucket: Record<string, { schedule?: ScheduleMonth[] }> | null = raw ? JSON.parse(raw) : null;
    const cfg = bucket && typeof bucket === 'object' ? bucket[truckId] : null;
    override = Array.isArray(cfg?.schedule) ? (cfg?.schedule as ScheduleMonth[]) : null;
  } catch {
    override = null;
  }
  if (override && override.length > 0) return override;
  return TRUCK_SCHEDULES[truckId] || TRUCK01;
}
