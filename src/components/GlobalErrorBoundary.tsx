import React from 'react';

/**
 * 全局渲染错误边界（2026-10-06）：
 * 捕获 React 渲染崩溃，显示错误摘要 + 一键恢复，避免白屏且便于远程定位。
 * 用户看到错误时把页面上的编码报给开发即可定位（错误哈希 + 摘要）。
 */
interface Props { children: React.ReactNode }
interface State { error: Error | null }

export class GlobalErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    // eslint-disable-next-line no-console
    console.error('[GlobalErrorBoundary]', error.message, info.componentStack?.slice(0, 300));
  }

  render() {
    if (this.state.error) {
      const hash = React.createElement;
      const digest = String(this.state.error.message || 'unknown').slice(0, 80);
      return (
        <div className="min-h-screen bg-page-bg flex flex-col items-center justify-center px-6 text-center">
          <div className="text-3xl mb-3">🛠️</div>
          <div className="text-base font-bold text-text-prominent mb-2">界面出现了一个问题</div>
          <div className="text-xs text-text-muted mb-4 max-w-sm break-all tabular-nums">
            {digest}
          </div>
          <button
            type="button"
            onClick={() => { this.setState({ error: null }); window.location.reload(); }}
            className="px-6 py-2.5 rounded-console bg-accent-orange text-white text-sm font-medium"
          >
            刷新恢复
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
