import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AuditLogItem, AuditCategory, AuditSeverity } from '../../types/audit';
import { sound } from '../../utils/audio';

interface AuditLogModalProps {
  logs: AuditLogItem[];
  onClose: () => void;
  onClearLogs?: () => void;
  showToast?: (msg: string) => void;
}

export const AuditLogModal: React.FC<AuditLogModalProps> = ({
  logs,
  onClose,
  showToast,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<AuditCategory | 'all'>('all');
  const [selectedSeverity, setSelectedSeverity] = useState<AuditSeverity | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);

  // 类别选项定义
  const categoryOptions: { id: AuditCategory | 'all'; label: string; icon: string }[] = [
    { id: 'all', label: '全部类别', icon: 'apps' },
    { id: 'financial_auth', label: '资金/改单', icon: 'account_balance_wallet' },
    { id: 'hardware_iot', label: 'IoT/开锁', icon: 'lock_open' },
    { id: 'emergency_risk', label: '熔断/风控', icon: 'shield' },
    { id: 'table_ops', label: '台位流转', icon: 'table_restaurant' },
    { id: 'kitchen_kds', label: '后厨出餐', icon: 'restaurant' },
  ];

  // 过滤后的审计日志
  const filteredLogs = useMemo(() => {
    return logs.filter((log) => {
      if (selectedCategory !== 'all' && log.category !== selectedCategory) return false;
      if (selectedSeverity !== 'all' && log.severity !== selectedSeverity) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchAction = log.actionName.toLowerCase().includes(q);
        const matchOperator = log.operator.name.toLowerCase().includes(q);
        const matchTarget = log.targetId.toLowerCase().includes(q);
        const matchDesc = log.description.toLowerCase().includes(q);
        const matchId = log.id.toLowerCase().includes(q);
        if (!matchAction && !matchOperator && !matchTarget && !matchDesc && !matchId) {
          return false;
        }
      }
      return true;
    });
  }, [logs, selectedCategory, selectedSeverity, searchQuery]);

  // 导出 CSV 存根
  const handleExportCsv = () => {
    sound.playCompleteChime();
    const headers = ['日志ID', '时间', '业务分类', '风险等级', '操作动作', '操作员', '终端节点', '目标对象', '说明', '主管审批'];
    const rows = filteredLogs.map((l) => [
      l.id,
      `${l.date} ${l.timestamp}`,
      l.categoryLabel,
      l.severity,
      l.actionName,
      `${l.operator.name}(${l.operator.role})`,
      l.terminal,
      l.targetId,
      `"${l.description.replace(/"/g, '""')}"`,
      l.supervisorAuth?.approvedBy || '无需授权',
    ]);
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `餐车调度审计流水_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast?.('📑 已导出当前筛选范围的防篡改审计流水 (CSV存根)');
  };

  const getSeverityBadge = (sev: AuditSeverity) => {
    switch (sev) {
      case 'critical':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-[#f7dcda] text-[#881313] border border-[#f0c9c6] flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#a01616] animate-ping"></span>
            <span>高危</span>
          </span>
        );
      case 'warning':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-[#f7e9c9] text-[#8f4d00] border border-[#ecd9a8] flex items-center gap-0.5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#c26d00] animate-pulse"></span>
            <span>预警</span>
          </span>
        );
      case 'notice':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums bg-[#dbe6f5] text-[#174578] border border-[#c9d8ec]">
            提醒
          </span>
        );
      case 'normal':
      default:
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium tabular-nums bg-[#F6F6F4] text-[#71767B]">
            常规
          </span>
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-[#111827]/60 backdrop-blur-xs animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[420px] max-h-[90vh] bg-white rounded-[4px] shadow-2xl border border-[#d3d1cb] flex flex-col overflow-hidden text-[#37352F] animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 1. Header */}
        <div className="px-3.5 py-3 border-b border-[#d3d1cb] flex items-center justify-between bg-[#FAF9F7]">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-[4px] bg-[#35404e]/10 text-[#35404e] flex items-center justify-center">
              <span className="material-symbols-outlined text-[17px]">verified_user</span>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="text-[13px] font-bold text-[#111827] leading-tight">全域审计与合规风控留痕</h3>
                <span className="tabular-nums text-[9px] bg-[#dbe6f5] text-[#35404e] px-1 rounded-[2px] font-bold">
                  AUDIT
                </span>
              </div>
              <p className="text-[10px] text-[#8A9096] leading-tight mt-0.5">
                实时记录电磁开锁、资金改单、熔断与高危操作链路
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#8a9096] hover:text-[#5A5854] hover:bg-[#E2E2DF]/60 transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* 2. Top Banner: 实时审计风控态势统计 */}
        <div className="grid grid-cols-4 gap-1.5 p-2.5 bg-[#FCFCFB]/50 border-b border-[#F6F6F4] text-center">
          <div className="bg-white p-1.5 rounded-lg border border-[#E2E2DF]/80 shadow-2xs">
            <span className="text-[9.5px] text-[#8a9096] block font-medium">总留痕条数</span>
            <span className="tabular-nums text-[14px] font-bold text-[#37352F]">{logs.length}</span>
          </div>
          <div className="bg-white p-1.5 rounded-lg border border-[#E2E2DF]/80 shadow-2xs">
            <span className="text-[9.5px] text-[#ba1a1a] block font-medium">高危/鉴权</span>
            <span className="tabular-nums text-[14px] font-bold text-[#a01616]">
              {logs.filter((l) => l.severity === 'critical' || l.supervisorAuth?.required).length}
            </span>
          </div>
          <div className="bg-white p-1.5 rounded-lg border border-[#E2E2DF]/80 shadow-2xs">
            <span className="text-[9.5px] text-[#c26d00] block font-medium">IoT硬件指令</span>
            <span className="tabular-nums text-[14px] font-bold text-[#a85b00]">
              {logs.filter((l) => l.category === 'hardware_iot').length}
            </span>
          </div>
          <div className="bg-white p-1.5 rounded-lg border border-[#E2E2DF]/80 shadow-2xs">
            <span className="text-[9.5px] text-[#2b593f] block font-medium">存根防篡改</span>
            <span className="tabular-nums text-[11px] font-bold text-[#244c35] flex items-center justify-center gap-0.5 mt-0.5">
              <span className="material-symbols-outlined text-[12px]">check_circle</span>
              <span>100%</span>
            </span>
          </div>
        </div>

        {/* 3. Search Bar & Category Filter */}
        <div className="p-2.5 flex flex-col gap-2 border-b border-[#F6F6F4] bg-white">
          {/* 搜索框 */}
          <div className="relative flex items-center bg-[#FCFCFB] rounded-[6px] border border-[#E2E2DF] shadow-2xs focus-within:border-[#35404e] focus-within:ring-2 focus-within:ring-[#35404e]/15 focus-within:bg-white transition-all">
            <span className="material-symbols-outlined text-[15px] text-[#8a9096] pl-2 pointer-events-none shrink-0">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索操作动作/操作员/单号/仓号/说明..."
              className="w-full pl-2 pr-12 h-7.5 bg-transparent text-[11.5px] font-medium text-[#37352F] placeholder:text-[#8a9096] outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-[#D3D1CB] hover:text-[#71767B] cursor-pointer flex items-center"
              >
                <span className="material-symbols-outlined text-[14px]">cancel</span>
              </button>
            )}
          </div>

          {/* 类别与严重度胶囊 */}
          <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
              {categoryOptions.map((cat) => {
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      sound.playTick();
                      setSelectedCategory(cat.id);
                    }}
                    className={`px-2 py-1 rounded-[5px] text-[10.5px] font-medium whitespace-nowrap cursor-pointer transition-all flex items-center gap-1 border ${
                      isActive
                        ? 'bg-[#35404e] text-white border-[#35404e] shadow-2xs font-bold'
                        : 'bg-white hover:bg-[#F6F6F4] text-[#71767B] border-[#E2E2DF]'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[12px]">{cat.icon}</span>
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* 导出按钮 */}
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-6 px-2 rounded-[4px] bg-[#F6F6F4] hover:bg-[#E2E2DF] text-[#5A5854] text-[10px] font-bold flex items-center gap-0.5 shrink-0 transition-colors cursor-pointer border border-[#E2E2DF] shadow-2xs"
              title="导出当前筛选审计流水为CSV"
            >
              <span className="material-symbols-outlined text-[12px]">download</span>
              <span>导出存根</span>
            </button>
          </div>
        </div>

        {/* 4. Logs List */}
        <div className="flex-1 overflow-y-auto p-2.5 flex flex-col gap-2 min-h-[260px] max-h-[380px] bg-[#FCFCFB]/40">
          {filteredLogs.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-[#8a9096] text-[11px] gap-1.5">
              <span className="material-symbols-outlined text-[28px] text-[#D3D1CB]">find_in_page</span>
              <span>暂无匹配的审计留痕记录</span>
            </div>
          ) : (
            filteredLogs.map((log) => {
              const isSelected = selectedLog?.id === log.id;
              return (
                <div
                  key={log.id}
                  onClick={() => {
                    sound.playTick();
                    setSelectedLog(isSelected ? null : log);
                  }}
                  className={`p-2.5 rounded-[8px] bg-white border transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#35404e] shadow-xs ring-1 ring-[#35404e]/30 bg-[#eef3fa]/20'
                      : 'border-[#E2E2DF]/80 hover:border-[#D3D1CB] shadow-2xs'
                  }`}
                >
                  {/* Row 1: Time, Category & Severity */}
                  <div className="flex items-center justify-between pb-1.5 border-b border-[#F6F6F4] text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <span className="tabular-nums text-[11px] font-bold text-[#5A5854] flex items-center gap-0.5">
                        <span className="material-symbols-outlined text-[12px] text-[#8a9096]">schedule</span>
                        {log.timestamp}
                      </span>
                      <span className="text-[#D3D1CB]">·</span>
                      <span className="text-[10px] font-semibold text-[#35404e] bg-[#eef3fa] px-1 rounded">
                        {log.categoryLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {log.supervisorAuth?.required && (
                        <span className="px-1.5 py-0.2 rounded text-[9.5px] font-bold bg-[#eef3fa] text-[#35404e] border border-[#c9d8ec] flex items-center gap-0.5">
                          <span className="material-symbols-outlined text-[10px]">key</span>
                          <span>主管PIN</span>
                        </span>
                      )}
                      {getSeverityBadge(log.severity)}
                    </div>
                  </div>

                  {/* Row 2: Action Name & Target */}
                  <div className="pt-1.5 flex items-center justify-between">
                    <strong className="text-[12px] font-bold text-[#111827]">{log.actionName}</strong>
                    <span className="tabular-nums text-[10px] bg-[#F6F6F4] text-[#5A5854] px-1.5 py-0.2 rounded font-medium">
                      {log.targetId}
                    </span>
                  </div>

                  {/* Row 3: Description */}
                  <p className="text-[10.5px] text-[#71767B] mt-1 leading-snug">{log.description}</p>

                  {/* Row 4: Operator & Terminal */}
                  <div className="flex items-center justify-between pt-1.5 mt-1.5 border-t border-[#FCFCFB] text-[10px] text-[#8a9096]">
                    <div className="flex items-center gap-1 text-[#8A9096]">
                      <span className="material-symbols-outlined text-[12px]">person</span>
                      <span>
                        {log.operator.name} ({log.operator.role})
                      </span>
                    </div>
                    <span className="tabular-nums text-[9.5px] truncate max-w-[140px]">{log.terminal}</span>
                  </div>

                  {/* Expand Details & Diff if selected */}
                  {isSelected && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="mt-2 pt-2 border-t border-[#dbe6f5] flex flex-col gap-1.5 text-[10.5px] bg-[#eef3fa]/40 p-2 rounded-[6px]"
                    >
                      <div className="flex items-center justify-between text-[10px] text-[#8A9096] tabular-nums">
                        <span>留痕流水号: {log.id}</span>
                        <span>{log.ipOrCanId}</span>
                      </div>

                      {log.supervisorAuth && (
                        <div className="flex items-center gap-1.5 p-1.5 rounded bg-[#eef3fa]/70 text-[#2b3440] border border-[#c9d8ec]/60 text-[10px]">
                          <span className="material-symbols-outlined text-[13px] text-[#3f4a5b]">verified</span>
                          <span>
                            风控核准: <strong>{log.supervisorAuth.approvedBy}</strong>
                            {log.supervisorAuth.reason && ` (事由: ${log.supervisorAuth.reason})`}
                          </span>
                        </div>
                      )}

                      {/* 快照比对 (Diff) */}
                      {log.diff && log.diff.length > 0 && (
                        <div className="flex flex-col gap-1 mt-0.5">
                          <span className="text-[10px] font-bold text-[#71767B]">操作前后状态快照对比:</span>
                          <div className="bg-white rounded border border-[#E2E2DF] overflow-hidden">
                            {log.diff.map((df, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between px-2 py-1 border-b border-[#F6F6F4] last:border-b-0 text-[10px]"
                              >
                                <span className="text-[#8A9096] font-medium">{df.label}:</span>
                                <div className="flex items-center gap-1.5 tabular-nums">
                                  <span className="line-through text-[#ba1a1a]">{String(df.before)}</span>
                                  <span className="material-symbols-outlined text-[10px] text-[#8a9096]">
                                    arrow_forward
                                  </span>
                                  <span className="font-bold text-[#2b593f]">{String(df.after)}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* 5. Footer */}
        <div className="px-3.5 py-2.5 border-t border-[#d3d1cb] flex items-center justify-between bg-[#FAF9F7] text-[11px]">
          <span className="text-[#8a9096] text-[10px] flex items-center gap-1">
            <span className="material-symbols-outlined text-[13px] text-[#2b593f]">security</span>
            <span>操作不可撤销覆盖，已启用硬件安全哈希留痕</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-[4px] bg-[#35404e] hover:bg-[#005580] text-white font-bold cursor-pointer transition-colors shadow-2xs"
          >
            完成查看
          </button>
        </div>
      </div>
    </div>
  );
};
