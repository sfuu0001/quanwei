import { Order } from '../types';

export interface StatusStyleConfig {
  key: string;
  label: string;
  dotBg: string;
  dotRing: string;
  dotPulse: boolean;
  dotAnimation: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  badgeAnimation: string;
  cardLeftBorder: string;
  accentGradient: string;
}

/**
 * 格式化紧凑工单号：去除冗长前缀如 UR-DIN-、UR-PK-、UR-DEL-，保留核心工单识别编号
 * 例如：UR-DIN-7078 -> 7078, UR-DEL-98220 -> 98220, UR-PK-6688 -> 6688
 */
export function formatShortOrderId(orderId: string): string {
  if (!orderId) return '';
  return orderId
    .replace(/^UR-(DIN-|PK-|DEL-)?/i, '')
    .replace(/^(DIN-|PK-|DEL-)/i, '')
    .replace(/^UR-/i, '');
}

/**
 * 显示渠道标签全部文字（堂食外摆 / 到车自提 / 外卖专送），杜绝文字被遮挡
 */
export function formatShortChannelLabel(label: string): string {
  if (!label) return '';
  if (label.includes('堂食')) return '堂食外摆';
  if (label.includes('自提')) return '到车自提';
  if (label.includes('专送') || label.includes('外卖')) return '外卖专送';
  return label;
}

/**
 * 状态文本规范：现制中 / 待自提 / 配送中 / 待接单 / 已传菜，完整展示不省略
 */
export function formatShortStatusText(statusText: string): string {
  if (!statusText) return '';
  if (statusText === '后厨现制中') return '现制中';
  if (statusText === '保温仓就绪') return '待自提';
  if (statusText.startsWith('配送中')) return '配送中';
  if (statusText === '待调度确认') return '待接单';
  if (statusText === '已妥投完成') return '已妥投';
  if (statusText === '制作完成') return '已出餐';
  return statusText;
}

/**
 * 状态统一色配置体系 (Unified Status Color Palette)
 * 确保工单卡片左侧指示器/指示点与右侧状态徽标严格采用统一的视觉色彩语义体系
 */
export function getOrderStatusConfig(order: Order): StatusStyleConfig {
  // 1. 已完成 / 已传菜 / 已妥投 / 已结单离席
  if (order.isCompleted || order.isDelivered || order.status === 'done') {
    const rawLabel = order.isCompleted
      ? '已传菜'
      : order.isDelivered
      ? '已妥投'
      : order.statusText || '已出餐';

    return {
      key: 'done',
      label: formatShortStatusText(rawLabel),
      dotBg: 'bg-status-done-dot',
      dotRing: 'ring-2 ring-status-done-dot/25',
      dotPulse: false,
      dotAnimation: 'animate-done-burst',
      badgeBg: 'bg-status-done-bg',
      badgeText: 'text-status-done-fg',
      badgeBorder: 'border-status-done-border',
      badgeAnimation: 'animate-status-switch',
      cardLeftBorder: 'border-l-status-done-dot',
      accentGradient: 'from-[#4d7a45] via-[#7f9fc4] to-[#2b593f]',
    };
  }

  // 2. 退单申请 (警示朱红)
  if (order.status === 'refund') {
    return {
      key: 'refund',
      label: formatShortStatusText(order.statusText || '退单申请'),
      dotBg: 'bg-status-rush-dot',
      dotRing: 'ring-2 ring-status-rush-dot/30',
      dotPulse: true,
      dotAnimation: 'animate-rush-flash',
      badgeBg: 'bg-status-rush-bg',
      badgeText: 'text-status-rush-fg',
      badgeBorder: 'border-status-rush-dot/30',
      badgeAnimation: 'animate-rush-flash',
      cardLeftBorder: 'border-l-status-rush-dot',
      accentGradient: 'from-[#a01616] via-[#d4736d] to-[#881313]',
    };
  }

  // 3. 待接单 / 待调度确认 (待办暖橙)
  if (order.status === 'pending') {
    return {
      key: 'pending',
      label: formatShortStatusText(order.statusText || '待接单'),
      dotBg: 'bg-status-pending-dot',
      dotRing: 'ring-2 ring-status-pending-dot/30',
      dotPulse: true,
      dotAnimation: 'animate-ready-ring',
      badgeBg: 'bg-status-pending-bg',
      badgeText: 'text-status-pending-fg',
      badgeBorder: 'border-status-pending-border',
      badgeAnimation: 'animate-status-switch',
      cardLeftBorder: 'border-l-status-pending-dot',
      accentGradient: 'from-[#a85b00] via-[#c99b3a] to-[#a85b00]',
    };
  }

  // 4. 到车自提 / 保温仓就绪 (恒温金黄 / 待自提)
  if (
    order.type === 'pickup' &&
    (order.statusText.includes('就绪') ||
      order.statusText.includes('保温') ||
      order.statusText.includes('自提') ||
      order.statusText.includes('待取'))
  ) {
    return {
      key: 'pickup-ready',
      label: formatShortStatusText(order.statusText),
      dotBg: 'bg-status-ready-dot',
      dotRing: 'ring-2 ring-status-ready-dot/30',
      dotPulse: true,
      dotAnimation: 'animate-ready-ring',
      badgeBg: 'bg-status-ready-bg',
      badgeText: 'text-status-ready-fg',
      badgeBorder: 'border-status-ready-border',
      badgeAnimation: 'animate-status-switch',
      cardLeftBorder: 'border-l-status-ready-dot',
      accentGradient: 'from-[#c26d00] via-[#c99b3a] to-[#a85b00]',
    };
  }

  // 5. 专送配送中 (专送靛蓝)
  if (
    order.type === 'delivery' &&
    (order.status === 'delivery' ||
      order.statusText.includes('配') ||
      order.statusText.includes('送') ||
      order.statusText.includes('约'))
  ) {
    return {
      key: 'delivery',
      label: formatShortStatusText(order.statusText),
      dotBg: 'bg-status-delivering-dot',
      dotRing: 'ring-2 ring-status-delivering-dot/30',
      dotPulse: true,
      dotAnimation: 'animate-delivery-motion',
      badgeBg: 'bg-status-delivering-bg',
      badgeText: 'text-status-delivering-fg',
      badgeBorder: 'border-status-delivering-border',
      badgeAnimation: 'animate-status-switch',
      cardLeftBorder: 'border-l-status-delivering-dot',
      accentGradient: 'from-[#1a4d88] via-[#7f9fc4] to-[#1a4d88]',
    };
  }

  // 6. 后厨制作中 (现制海蓝)
  return {
    key: 'kitchen',
    label: formatShortStatusText(order.statusText || '现制中'),
    dotBg: 'bg-status-making-dot',
    dotRing: 'ring-2 ring-status-making-dot/30',
    dotPulse: true,
    dotAnimation: 'animate-making-halo',
    badgeBg: 'bg-status-making-bg',
    badgeText: 'text-status-making-fg',
    badgeBorder: 'border-status-making-border',
    badgeAnimation: 'animate-status-switch',
    cardLeftBorder: 'border-l-status-making-dot',
    accentGradient: 'from-[#1a4d88] via-[#7f9fc4] to-brand-primary',
  };
}
