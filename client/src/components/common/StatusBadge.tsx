import React from 'react';
import { BatchStatus, CandidateBatchStatus } from '../../types';

interface StatusBadgeProps {
  status: BatchStatus | CandidateBatchStatus;
  size?: 'sm' | 'md';
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, size = 'md' }) => {
  const getBadgeStyle = () => {
    switch (status) {
      case 'DRAFT':
        return 'bg-slate-800 text-slate-300 border-slate-700';
      case 'DATA_UPLOADED':
        return 'bg-sky-950/80 text-sky-300 border-sky-800/60';
      case 'UNDER_QUALITY_REVIEW':
      case 'UNDER_DISTRICT_REVIEW':
        return 'bg-amber-950/80 text-amber-300 border-amber-800/60';
      case 'QUALITY_REJECTED':
      case 'DISTRICT_REJECTED':
      case 'REJECTED':
      case 'ATTENDANCE_FAILED':
      case 'EXAM_FAILED':
        return 'bg-rose-950/80 text-rose-300 border-rose-800/60';
      case 'QUALITY_APPROVED':
        return 'bg-indigo-950/80 text-indigo-300 border-indigo-800/60';
      case 'APPROVED_FOR_ISSUANCE':
      case 'CERTIFIED':
      case 'ELIGIBLE_FOR_CERTIFICATE':
        return 'bg-emerald-950/80 text-emerald-300 border-emerald-800/60';
      case 'CERTIFICATES_GENERATING':
      case 'COMPLETED':
        return 'bg-purple-950/80 text-purple-300 border-purple-800/60';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  const formatText = (text: string) => {
    return text.replace(/_/g, ' ');
  };

  const sizeClasses = size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';

  return (
    <span
      className={`inline-flex items-center font-medium rounded-full border uppercase tracking-wider ${sizeClasses} ${getBadgeStyle()}`}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-75" />
      {formatText(status)}
    </span>
  );
};

