/**
 * CCTV 审计导出 (S4 加固与合规)
 * ---------------------------------------------------------------------------
 * 用途：把审计账本导出为可提交给监管/纠纷处理方的文件。
 * 特点：
 *   · 格式：CSV（Excel 可直接打开）+ JSON（机器可读，含链式哈希）
 *   · 每行带 seq / prevHash / hash 三列 —— 接收方可用 verifyAuditChain 同法复算
 *   · 默认**排除演示数据**（demo=true 的条目不进导出件，避免混淆证据链）
 *   · 导出动作本身写入审计留痕（谁、何时、导出了多少条）
 */
import { listAuditEntries, verifyAuditChain, type CctvAuditEntry } from './cctvAuditStore';
import { recordCctvOp, currentActor } from './cctvAuditCollector';
import { currentCctvPermission } from './cctvAuditPolicy';

function csvCell(v: unknown): string {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function buildAuditCsv(entries: CctvAuditEntry[]): string {
  const header = [
    'seq', '时间', '桌台', '会话', '事件类型', '工序阶段', '动作', '明细',
    '操作者角色', '操作者', '来源', '证据', '证据已核验', 'prevHash', 'hash'
  ];
  const rows = entries.map((e) => [
    e.seq,
    new Date(e.tsMs).toLocaleString('zh-CN', { hour12: false }),
    e.tableCode,
    e.sessionId || '',
    e.eventType,
    e.phase || '',
    e.actionName,
    e.detail,
    e.actor?.role || '',
    e.actor?.name || '',
    e.source,
    e.evidence?.ref || '',
    e.evidence ? (e.evidence.verified ? '是' : '否') : '',
    e.prevHash,
    e.hash
  ].map(csvCell).join(','));
  // BOM 让 Excel 正确识别 UTF-8
  return '\uFEFF' + [header.join(','), ...rows].join('\r\n');
}

export interface ExportResult {
  ok: boolean;
  count?: number;
  chainOk?: boolean;
  error?: string;
}

/** 导出审计（需 manager 及以上；导出动作留痕） */
export function exportCctvAudit(opts: { tableCode?: string; format: 'csv' | 'json' }): ExportResult {
  const perm = currentCctvPermission();
  if (!perm.canExport) {
    recordCctvOp('export', opts.tableCode || 'ALL', `导出被拒绝（${perm.reason || '权限不足'}）`);
    return { ok: false, error: perm.reason || '当前角色无权导出审计记录' };
  }

  const entries = listAuditEntries({ tableCode: opts.tableCode, limit: 3000, excludeDemo: true });
  if (entries.length === 0) {
    return { ok: false, error: '该范围暂无可导出的真实审计记录（演示数据不参与导出）' };
  }

  const chain = verifyAuditChain();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `cctv-audit-${opts.tableCode || 'ALL'}-${stamp}.${opts.format}`;

  let blob: Blob;
  if (opts.format === 'csv') {
    blob = new Blob([buildAuditCsv(entries)], { type: 'text/csv;charset=utf-8' });
  } else {
    blob = new Blob([JSON.stringify({
      exportedAt: new Date().toISOString(),
      exportedBy: currentActor(),
      scope: opts.tableCode || 'ALL',
      chainVerified: chain.ok,
      chainTotal: chain.total,
      count: entries.length,
      entries
    }, null, 2)], { type: 'application/json;charset=utf-8' });
  }

  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  } catch (e) {
    return { ok: false, error: `导出失败：${(e as Error)?.message || '未知错误'}` };
  }

  recordCctvOp('export', opts.tableCode || 'ALL', `已导出 ${entries.length} 条（链校验：${chain.ok ? '通过' : '异常'}）`);
  return { ok: true, count: entries.length, chainOk: chain.ok };
}
