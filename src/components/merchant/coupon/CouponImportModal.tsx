/**
 * 优惠券 CSV 导入弹层（2026-11-19）
 *
 * 流程：选文件 → 解析（逐行校验）→ 预览合法行 + 错误行清单 → 确认导入
 * 错误行不静默丢弃，逐条给出行号与原因。
 */
import React, { useRef, useState } from 'react';
import { X, Upload, FileText, AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import type { CouponItem } from '../../../types/coupon';
import {
  parseCouponCsv,
  rowToCouponItem,
  buildCouponCsvTemplate,
  type CsvParseResult
} from '../../../utils/couponCsv';

interface Props {
  existingCoupons: CouponItem[];
  onClose: () => void;
  onImport: (items: CouponItem[]) => void;
  showToast?: (msg: string) => void;
}

export const CouponImportModal: React.FC<Props> = ({ existingCoupons, onClose, onImport, showToast }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<CsvParseResult | null>(null);
  const [fileName, setFileName] = useState('');

  const handleFile = async (file: File) => {
    setFileName(file.name);
    const text = await file.text();
    const parsed = parseCouponCsv(text, existingCoupons.map((c) => c.code));
    setResult(parsed);
  };

  const downloadTemplate = () => {
    const blob = new Blob([buildCouponCsvTemplate()], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '优惠券导入模板.csv';
    a.click();
    URL.revokeObjectURL(a.href);
    showToast?.('导入模板已下载，按列填写后回传');
  };

  const confirmImport = () => {
    if (!result || result.rows.length === 0) return;
    const items = result.rows.map(rowToCouponItem);
    onImport(items);
    showToast?.(`已导入 ${items.length} 张券模板${result.errors.length ? `，跳过 ${result.errors.length} 行` : ''}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="bg-card-bg w-full max-w-[720px] max-h-[88vh] rounded-console border border-border-main shadow-console-2 overflow-hidden flex flex-col animate-in fade-in zoom-in-95">
        <div className="bg-dark-container px-space-md py-space-sm flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-console bg-white/10 text-white flex items-center justify-center">
              <Upload className="w-3.5 h-3.5 text-accent-orange" />
            </div>
            <h3 className="font-headline-sm font-bold text-white">导入优惠券模板</h3>
            <span className="font-label-micro px-1.5 py-0.5 rounded-console bg-white/10 text-white/80 font-code-sm">CSV</span>
          </div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white cursor-pointer transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-space-md space-y-space-sm">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />选择 CSV 文件
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleFile(f); e.target.value = ''; }}
            />
            <button
              type="button"
              onClick={downloadTemplate}
              className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg hover:text-text-prominent font-label-micro font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />下载模板
            </button>
            {fileName && <span className="font-label-micro text-text-muted truncate max-w-[220px]">{fileName}</span>}
          </div>

          {!result ? (
            <div className="py-14 text-center">
              <p className="font-label-sm text-text-muted">选择 CSV 文件后在此显示逐行校验结果</p>
              <p className="font-label-micro text-text-light-mono mt-1">
                表头需包含：券码 / 标题 / 类型 / 面额（其余列可留空，缺省按导出格式处理）
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3 flex-wrap">
                <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-console bg-signal-live-surface border border-signal-live-border">
                  <CheckCircle2 className="w-3.5 h-3.5 text-signal-live" />
                  <span className="font-label-micro font-bold text-signal-live-text">可导入 {result.rows.length} 行</span>
                </span>
                {result.errors.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-console bg-signal-critical-surface border border-signal-critical-border">
                    <AlertTriangle className="w-3.5 h-3.5 text-signal-critical" />
                    <span className="font-label-micro font-bold text-signal-critical-strong">跳过 {result.errors.length} 行</span>
                  </span>
                )}
                <span className="font-label-micro text-text-muted">共解析 {result.totalLines} 行（含表头）</span>
              </div>

              {result.rows.length > 0 && (
                <div className="bg-card-bg rounded-console border border-border-main overflow-hidden">
                  <table className="w-full">
                    <thead className="bg-page-bg">
                      <tr className="font-label-micro uppercase tracking-wider text-text-muted">
                        <th className="text-left p-2">券码</th>
                        <th className="text-left p-2">标题</th>
                        <th className="text-left p-2">类型</th>
                        <th className="text-right p-2">面额</th>
                        <th className="text-right p-2">门槛</th>
                        <th className="text-left p-2">截止日</th>
                        <th className="text-left p-2">状态</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-main">
                      {result.rows.slice(0, 20).map((r) => (
                        <tr key={r.code} className="font-label-sm">
                          <td className="p-2 font-code-sm text-text-prominent">{r.code}</td>
                          <td className="p-2 text-text-prominent truncate max-w-[200px]">{r.title}</td>
                          <td className="p-2 text-text-secondary">{r.couponType}</td>
                          <td className="p-2 text-right font-code-sm font-bold text-signal-live-text">
                            {r.couponType === 'discount_percent' ? `${(r.discountValue * 10).toFixed(1).replace(/\.0$/, '')}折` : `¥${r.discountValue}`}
                          </td>
                          <td className="p-2 text-right font-code-sm text-text-secondary">{r.minSpend === 0 ? '无门槛' : `¥${r.minSpend}`}</td>
                          <td className="p-2 font-code-sm text-text-secondary">{r.expireDate}</td>
                          <td className="p-2 text-text-secondary">{r.status === 'active' ? '发放中' : r.status === 'paused' ? '已暂停' : '已结束'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {result.rows.length > 20 && (
                    <p className="p-2 text-center font-label-micro text-text-light-mono">仅预览前 20 行，导入时按全部 {result.rows.length} 行执行</p>
                  )}
                </div>
              )}

              {result.errors.length > 0 && (
                <div className="bg-signal-critical-surface border border-signal-critical-border rounded-console p-space-sm">
                  <div className="font-label-sm font-bold text-signal-critical-strong mb-1">被跳过的行（不会写入）</div>
                  <ul className="space-y-0.5 max-h-[180px] overflow-y-auto">
                    {result.errors.map((e, i) => (
                      <li key={i} className="font-label-micro text-text-secondary">
                        第 {e.line} 行：{e.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>

        <div className="bg-page-bg border-t border-border-main px-space-md py-space-sm flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-console border border-border-main bg-card-bg text-text-secondary hover:bg-page-bg font-label-micro font-bold uppercase tracking-wider cursor-pointer"
          >
            取消
          </button>
          <button
            type="button"
            disabled={!result || result.rows.length === 0}
            onClick={confirmImport}
            className="h-8 px-3 rounded-console bg-dark-container text-white hover:bg-dark-container-hover font-label-micro font-bold uppercase tracking-wider disabled:opacity-40 cursor-pointer"
          >
            确认导入{result && result.rows.length > 0 ? `（${result.rows.length}）` : ''}
          </button>
        </div>
      </div>
    </div>
  );
};
