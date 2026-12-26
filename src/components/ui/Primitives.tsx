import React from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { slugStatus } from '../../domain/formatters';

export const StatusBadge: React.FC<{ status: string; className?: string }> = ({
  status,
  className,
}) => {
  const s = status.toLowerCase();
  const styles = (() => {
    if (['active', 'completed', 'posted', 'settled', 'resolved', 'closed'].includes(s)) {
      return 'bg-[#ECFCCB] text-[#3F6212] border-[#BEF264] dark:bg-[#A3E635]/15 dark:text-[#BEF264] dark:border-[#A3E635]/30';
    }
    if (['low_stock', 'pending_review', 'in_progress', 'diagnosed', 'scheduled', 'reviewed', 'high'].includes(s)) {
      return 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30';
    }
    if (['maintenance', 'critical', 'rejected', 'reversed', 'reported'].includes(s)) {
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30';
    }
    if (['planned', 'medium'].includes(s)) {
      return 'bg-[#EEF7F7] text-[#0B4345] border-[#C2D2D2] dark:bg-[#167377]/25 dark:text-[#B4CCCC] dark:border-[#1E8F94]/40';
    }
    return 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';
  })();

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap',
        styles,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" />
      {slugStatus(status)}
    </span>
  );
};

export const Button: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'icon';
  }
> = ({ variant = 'secondary', size = 'md', className, type = 'button', ...props }) => {
  const variants = {
    primary:
      'bg-[#0B4345] text-white hover:bg-[#105A5D] border border-[#0B4345] dark:bg-[#167377] dark:hover:bg-[#1E8F94] dark:border-[#167377]',
    accent:
      'bg-[#A3E635] text-[#052224] hover:bg-[#BEF264] border border-[#84CC16] font-semibold',
    secondary:
      'bg-white text-[#0B2425] hover:bg-[#F3F6F6] border border-[#C2D2D2] dark:bg-[#0E2D30] dark:text-[#EEF7F7] dark:border-[#235458] dark:hover:bg-[#143D41]',
    ghost:
      'bg-transparent text-[#415C5D] hover:bg-[#EEF7F7] hover:text-[#0B4345] border border-transparent dark:text-[#B4CCCC] dark:hover:bg-[#143D41]',
    danger:
      'bg-rose-600 text-white hover:bg-rose-700 border border-rose-600',
  };
  const sizes = {
    sm: 'h-8 px-2.5 text-xs rounded-md',
    md: 'h-9 px-3.5 text-sm rounded-lg',
    icon: 'h-8 w-8 rounded-lg flex items-center justify-center',
  };
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#A3E635]',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
};

export const Card: React.FC<{
  className?: string;
  children: React.ReactNode;
  onClick?: () => void;
}> = ({ className, children, onClick }) => (
  <div
    onClick={onClick}
    className={cn(
      'rounded-xl border border-[#DBE5E5] bg-white shadow-[0_1px_2px_rgba(7,46,48,0.04)] dark:border-[#183E41] dark:bg-[#0B2426]',
      onClick && 'cursor-pointer hover:border-[#167377] transition-colors',
      className,
    )}
  >
    {children}
  </div>
);

export const Input: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = ({
  className,
  ...props
}) => (
  <input
    className={cn(
      'h-9 w-full rounded-lg border border-[#C2D2D2] bg-white px-3 text-sm text-[#0B2425] placeholder:text-[#657E7F] focus:border-[#0B4345] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/40 dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#EEF7F7] dark:placeholder:text-[#7FA0A1] dark:focus:border-[#A3E635]',
      className,
    )}
    {...props}
  />
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({
  className,
  children,
  ...props
}) => (
  <select
    className={cn(
      'h-9 w-full rounded-lg border border-[#C2D2D2] bg-white px-2.5 text-sm text-[#0B2425] focus:border-[#0B4345] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/40 dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#EEF7F7] dark:focus:border-[#A3E635]',
      className,
    )}
    {...props}
  >
    {children}
  </select>
);

export const Textarea: React.FC<React.TextareaHTMLAttributes<HTMLTextAreaElement>> = ({
  className,
  ...props
}) => (
  <textarea
    className={cn(
      'w-full rounded-lg border border-[#C2D2D2] bg-white px-3 py-2 text-sm text-[#0B2425] placeholder:text-[#657E7F] focus:border-[#0B4345] focus:outline-none focus:ring-2 focus:ring-[#A3E635]/40 dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#EEF7F7] dark:placeholder:text-[#7FA0A1] dark:focus:border-[#A3E635]',
      className,
    )}
    {...props}
  />
);

export const Field: React.FC<{
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}> = ({ label, required, error, hint, children }) => (
  <label className="block space-y-1">
    <span className="text-xs font-semibold text-[#415C5D] dark:text-[#B4CCCC]">
      {label}
      {required && <span className="ml-0.5 text-rose-500">*</span>}
    </span>
    {children}
    {error ? (
      <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{error}</p>
    ) : hint ? (
      <p className="text-[11px] text-[#657E7F] dark:text-[#7FA0A1]">{hint}</p>
    ) : null}
  </label>
);

export const Modal: React.FC<{
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}> = ({ open, title, subtitle, onClose, size = 'md', children, footer }) => {
  if (!open) return null;
  const widths = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-3xl',
    xl: 'max-w-5xl',
  };
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#052224]/55 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col rounded-2xl border border-[#C2D2D2] bg-white shadow-2xl dark:border-[#235458] dark:bg-[#0B2426]',
          widths[size],
        )}
      >
        <div className="flex items-start justify-between border-b border-[#DBE5E5] px-5 py-3.5 dark:border-[#183E41]">
          <div>
            <h2 className="text-base font-bold text-[#0B2425] dark:text-[#EEF7F7]">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[#657E7F] dark:text-[#7FA0A1]">{subtitle}</p>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close dialog">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[#DBE5E5] bg-[#F7FAFA] px-5 py-3 rounded-b-2xl dark:border-[#183E41] dark:bg-[#091F21]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#C2D2D2] bg-[#F7FAFA] px-6 py-10 text-center dark:border-[#235458] dark:bg-[#091F21]">
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#EEF7F7] text-[#0B4345] dark:bg-[#167377]/25 dark:text-[#A3E635]">
      {icon}
    </div>
    <h3 className="text-sm font-semibold text-[#0B2425] dark:text-[#EEF7F7]">{title}</h3>
    <p className="mt-1 max-w-sm text-xs text-[#657E7F] dark:text-[#7FA0A1]">{description}</p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const PageHeader: React.FC<{
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  badge?: React.ReactNode;
}> = ({ title, subtitle, actions, badge }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-bold tracking-tight text-[#0B2425] dark:text-[#EEF7F7]">
          {title}
        </h1>
        {badge}
      </div>
      {subtitle && (
        <p className="mt-0.5 text-xs text-[#657E7F] dark:text-[#7FA0A1]">{subtitle}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);
