/**
 * PrintChainControlFab —— 出票链路监控入口悬浮按钮（2026-10-05 会话-07）
 * ---------------------------------------------------------------------------
 * 说明：原本 PrintChainControlFab 与重型 PrintChainControlModal 同文件导出，
 * App.tsx 静态 import 该具名组件会把整个 Modal（含自动出单引擎 / 打印桥探测 /
 * 监控台 UI，约数万行依赖）一起拖进首屏 entry chunk。
 *
 * 性能手术：切断首屏静态依赖，改按需加载。
 * 本文件仅持有「常驻悬浮按钮」这一极轻量组件，本身只依赖 react 与 Order 类型，
 * 不再静态 import 原 PrintChainControlModal.tsx。点击展开时，通过 React.lazy
 * 动态拉取 Modal chunk，避免首屏关键路径被重型模块污染。
 */

import { useState, lazy, Suspense } from 'react';
import { Order } from '../../types';

// 性能手术：切断首屏静态依赖，改按需加载（Modal 仅在点击展开时动态拉取 chunk）
const PrintChainControlModal = lazy(() =>
  import('./PrintChainControlModal').then((m) => ({ default: m.PrintChainControlModal }))
);

export function PrintChainControlFab({ orders }: { orders: Order[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="出票链路监控与控制台"
        className="fixed bottom-5 right-5 z-[70] flex items-center gap-1.5 rounded-full bg-neutral-900/90 px-4 py-2.5 text-xs font-bold text-white shadow-lg hover:bg-neutral-800 active:scale-95 transition"
      >
        <span>🖨</span>
        <span>出票链路</span>
      </button>
      {open && (
        <Suspense fallback={null}>
          <PrintChainControlModal orders={orders} onClose={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  );
}
