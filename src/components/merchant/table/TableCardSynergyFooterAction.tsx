import React from 'react';
import { Users } from 'lucide-react';
import { TableSession } from '../../../types/tableSession';
import { useTableSynergyBadge } from './useTableSynergyBadge';
import { getOpenSessionByTableCode } from '../../../utils/tableSessionEngine';

interface TableCardSynergyFooterActionProps {
  tableCode: string;
  onOpenSynergyDrawer: (session: TableSession) => void;
}

export function TableCardSynergyFooterAction({
  tableCode,
  onOpenSynergyDrawer
}: TableCardSynergyFooterActionProps) {
  const { hasSession, participantCount, pendingCount } = useTableSynergyBadge(tableCode);

  if (!hasSession) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        const sess = getOpenSessionByTableCode(tableCode);
        if (sess) onOpenSynergyDrawer(sess);
      }}
      className={`shrink-0 py-1 px-1.5 sm:px-2 rounded-[3px] font-medium text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
        pendingCount > 0
          ? 'bg-[#f7e9c9] hover:bg-[#ecd9a8] text-[#6b3900] border border-[#dcbd7e] animate-pulse'
          : 'bg-[#edf3ec] hover:bg-[#dfe9dc] text-[#1f4230] border border-[#c4dcbc]'
      }`}
      title={`协同监管：当前 ${participantCount} 人在线/在座${pendingCount > 0 ? `，${pendingCount}人待审批` : ''}`}
    >
      <Users className="w-3 h-3 text-[#244c35] shrink-0" />
      <span>协同{participantCount > 0 ? `(${participantCount})` : ''}</span>
    </button>
  );
}
