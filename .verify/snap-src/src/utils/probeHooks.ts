/**
 * 白盒探针钩子（2026-10-10）
 * ----------------------------------------------------------------------------
 * 【定位】外部 CDP 驱动器（.tmp/cart-final-round.mjs）需要拿到应用内模块函数
 * （原 dev 模式用 dynamic import('/src/...')，生产 dist 无裸路径）。本模块在
 * 页面带 **?probe=1** 时把探针所需的 11 个函数挂到 window.__probeAPI，
 * 其余场景（正常顾客/商家）零挂载、零暴露。
 *
 * 【用途】P0-P9 双机全链路回归 + 免刷新时延断言（Step 4 验收）。
 */

export function installProbeHooks(): void {
  try {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('probe')) return;
    void Promise.all([
      import('./tableSessionCloud'),
      import('./tableCartSync'),
      import('./tableSessionEngine'),
      import('./identityBinding'),
      import('./tableOccupancy')
    ]).then(([cloud, cartSync, engine, identity, occupancy]) => {
      (window as unknown as Record<string, unknown>).__probeAPI = {
        callTableLinkRaw: cloud.callTableLinkRaw,
        pullTableSessionAuthoritative: cloud.pullTableSessionAuthoritative,
        settleLinkAuthoritative: cloud.settleLinkAuthoritative,
        requestJoinAuthoritative: cloud.requestJoinAuthoritative,
        fetchPendingRequestsForSession: cloud.fetchPendingRequestsForSession,
        createDefaultLinkService: cloud.createDefaultLinkService,
        hashCart: cartSync.hashCart,
        resolveIdentity: identity.resolveIdentity,
        requestLink: engine.requestLink,
        replaceLinkRequest: engine.replaceLinkRequest,
        ingestRemoteLinkRequest: engine.ingestRemoteLinkRequest,
        invalidateOpenTablesCache: occupancy.invalidateOpenTablesCache
      };
    }).catch(() => { /* 静默 */ });
  } catch { /* 静默 */ }
}
