/**
 * mobileConsoleHarness.tsx —— 手机端订单中心（工业副本 v2.0）独立验证入口（dev 专用）
 *
 * 目的：不依赖商家登录态即可对移植后的手机端界面做视觉与交互验证（占位替换后的接线自检）。
 *
 * 2026-10-03 升级：改为渲染真实的 MerchantOperationsConsoleReplica（含设备端口切换条 +
 * DeckThemeSwitcher + 手机端本体），而非只挂 MobileOperationsConsole。
 * 原因：此前外壳顶栏的问题（标题竖排 / 左右簇重叠）发生在真实外壳里，只测本体测不到；
 * 直接挂真组件可让验证路径 = 生产路径，彻底消除模拟失真。
 */
import React from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { MerchantOperationsConsoleReplica } from '../components/merchant/console/MerchantOperationsConsoleReplica';
import { INITIAL_ORDERS } from '../data/mockData';
import { INITIAL_TABLES } from '../data/posMockData';
import type { Order, TableItem } from '../types';

const hostOrders: Order[] = INITIAL_ORDERS || [];
const hostTables: TableItem[] = INITIAL_TABLES || [];

/** 视口宽度上限：模拟宿主订单 tab 的内容列（AGENTS.md 第 7 条工作台宽度裁决） */
const COLUMN_MAX = Number(new URLSearchParams(window.location.search).get('w') || 430);

const Harness: React.FC = () => (
  <div
    style={{
      maxWidth: COLUMN_MAX,
      margin: '0 auto',
      // 宿主页面通常是浅灰底，副本自身浅色，加一点对比便于观察边界
      background: '#f4f5f5',
      padding: '8px 0',
    }}
  >
    <MerchantOperationsConsoleReplica
      orders={hostOrders}
      tables={hostTables}
      showToast={(msg, ok) => {
        console.log('[HOST TOAST]', ok ? 'SUCCESS' : 'FAIL', msg);
      }}
      onSwitchToClassic={() => console.log('[HOST] onSwitchToClassic fired')}
    />
  </div>
);

const el = document.getElementById('root');
if (el) createRoot(el).render(<Harness />);
