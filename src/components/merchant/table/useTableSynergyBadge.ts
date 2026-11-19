import { useState, useEffect } from 'react';
import { getOpenSessionByTableCode, getLinkRequests, activeParticipants } from '../../../utils/tableSessionEngine';
import { reactiveSyncBus } from '../../../utils/reactiveSyncBus';
import { subscribeTick } from '../../../utils/sharedTick';

export interface TableSynergyHeaderBadgeInfo {
  hasSession: boolean;
  participantCount: number;
  pendingCount: number;
  isAllOffline: boolean;
}

export function useTableSynergyBadge(tableCode: string): TableSynergyHeaderBadgeInfo {
  const [, setTick] = useState(0);

  useEffect(() => {
    const unsubs = [
      reactiveSyncBus.subscribe('TABLE_SESSION_MUTATED', (payload) => {
        if (!payload?.tableCode || payload.tableCode.toUpperCase() === tableCode.toUpperCase()) {
          setTick((n) => n + 1);
        }
      }),
      reactiveSyncBus.subscribe('TABLE_LINK_REQUEST', (payload) => {
        if (!payload?.tableCode || payload.tableCode.toUpperCase() === tableCode.toUpperCase()) {
          setTick((n) => n + 1);
        }
      }),
      reactiveSyncBus.subscribe('TABLE_LINK_SETTLED', (payload) => {
        if (!payload?.tableCode || payload.tableCode.toUpperCase() === tableCode.toUpperCase()) {
          setTick((n) => n + 1);
        }
      })
    ];
    // 15s 兜底刷新：改用**共享时钟**（2026-10-02 性能修正）。
    // 原实现是「每张桌卡一个 setInterval(15000)」，N 张卡 = N 个定时器且创建时刻
    // 几乎相同 ⇒ 每 15s 一次 N 连击整卡重渲染（实测长帧间隔 15008/14991ms，
    // 单次 173~214ms）。共享时钟全局只有 1 个 250ms 巡检定时器，
    // 且各订阅者相位均匀错开，仍保证每 15s 兜底刷新一次。
    const unsubscribeTick = subscribeTick(() => setTick((n) => n + 1));
    return () => {
      unsubs.forEach((fn) => fn());
      unsubscribeTick();
    };
  }, [tableCode]);

  const session = getOpenSessionByTableCode(tableCode);
  const pendingRequests = session
    ? (session.pendingRequests || []).filter((r) => r.status === 'pending')
    : getLinkRequests().filter(
        (r) => r.tableCode.toUpperCase() === tableCode.toUpperCase() && r.status === 'pending'
      );

  const participants = session ? activeParticipants(session) : [];
  const onlineCount = participants.filter((p) => p.presence === 'online').length;
  const isAllOffline = pendingRequests.length > 0 && participants.length > 0 && onlineCount === 0;

  return {
    hasSession: !!session,
    participantCount: participants.length,
    pendingCount: pendingRequests.length,
    isAllOffline
  };
}
