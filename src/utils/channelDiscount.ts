// 支付渠道立减金额 —— 唯一可信来源（2026-11-10 从 CheckoutPageView 抽出）。
// 说明：结算页（CheckoutPageView，约 64KB）此前被 App / CartPageView 静态 import 的
// getChannelDiscount 钉死在首屏闭包里，无法懒加载。抽出到这里后，渠道立减成为独立的小模块，
// 结算页即可随 React.lazy 按需拉取。
import type { PaymentChannelId } from '../types/payment';

/** 各支付渠道的立减金额（单一真相源）。键严格对应 PAYMENT_OPTIONS 的 channelId。 */
export const CHANNEL_DISCOUNTS: Partial<Record<PaymentChannelId, number>> = {
  wechat: 3.0,
  alipay: 2.5,
  card: 2.0,
  dcep: 4.0,
  enterprise: 5.0
};

/**
 * 按支付渠道标识返回该渠道的立减金额。
 * 行为与原实现 `PAYMENT_OPTIONS.find((p) => p.channelId === channelId)?.discount ?? 0` 完全一致。
 */
export function getChannelDiscount(channelId: PaymentChannelId): number {
  return CHANNEL_DISCOUNTS[channelId] ?? 0;
}
