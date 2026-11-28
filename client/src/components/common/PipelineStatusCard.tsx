import React from 'react';

interface PipelineItem {
  label: string;
  count: number;
  color: string; // Tailwind text color class e.g. 'text-emerald-400'
  bgColor?: string; // Tailwind bg color class e.g. 'bg-emerald-500/10'
  borderColor?: string; // e.g. 'border-emerald-500/20'
  icon?: React.ReactNode;
}

interface PipelineStatusCardProps {
  title: string;
  subtitle?: string;
  items: PipelineItem[];
  headerIcon?: React.ReactNode;
  className?: string;
}

export const PipelineStatusCard: React.FC<PipelineStatusCardProps> = ({
  title,
  subtitle,
  items,
  headerIcon,
  className = '',
}) => {
  return (
    <div className={`bg-slate-900 border border-slate-800 rounded-2xl p-5 ${className}`}>
      <div className="flex items-center gap-2 mb-4">
        {headerIcon && <span className="flex-shrink-0">{headerIcon}</span>}
        <div>
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">{title}</h3>
          {subtitle && <p className="text-[10px] text-slate-500 mt-0.5">{subtitle}</p>}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {items.map((item) => (
          <div
            key={item.label}
            className={`rounded-xl p-3 border ${
              item.bgColor || 'bg-slate-950/60'
            } ${item.borderColor || 'border-slate-700/40'}`}
          >
            <div className="flex items-center gap-1.5 mb-1">
              {item.icon && <span className={`${item.color} flex-shrink-0`}>{item.icon}</span>}
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wide truncate">
                {item.label}
              </span>
            </div>
            <div className={`text-xl font-bold ${item.color}`}>{item.count.toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
};
