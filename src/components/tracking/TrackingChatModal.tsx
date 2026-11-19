import React, { lazy, Suspense } from 'react';
import { CourierInfo } from '../../types/tracking';
import { Order } from '../../types';
// 性能手术：切断首屏静态依赖，改按需加载（聊天 Modal 仅在打开物流聊天时动态拉取）
const UnifiedOmniChatModal = lazy(() =>
  import('../chat/UnifiedOmniChatModal').then((m) => ({ default: m.UnifiedOmniChatModal }))
);

export interface TrackingChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  courier?: CourierInfo;
  order?: Order;
  orderId?: string;
  deliveryAddress?: string;
  onCallPhone?: () => void;
  onAdvanceOrderStatus?: (orderId: string, targetStatus?: Order['status'], extraDetails?: Partial<Order>) => void;
  showToast?: (msg: string) => void;
}

export const TrackingChatModal: React.FC<TrackingChatModalProps> = ({
  isOpen,
  onClose,
  courier,
  order,
  orderId = '#DEL-9912',
  deliveryAddress,
  onCallPhone,
  onAdvanceOrderStatus,
  showToast
}) => {
  return (
    <Suspense fallback={null}>
      <UnifiedOmniChatModal
        isOpen={isOpen}
        onClose={onClose}
        order={order}
        orderNo={order?.orderNo || orderId}
        viewerRole="user"
        onAdvanceOrderStatus={onAdvanceOrderStatus}
        showToast={showToast}
      />
    </Suspense>
  );
};
