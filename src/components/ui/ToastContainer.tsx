import React from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import { useToastStore } from '../../store/useToastStore';
import { cn } from '../../lib/utils';

export const ToastContainer: React.FC = () => {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex w-full max-w-sm flex-col gap-2 no-print"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" />
          ) : t.type === 'error' ? (
            <XCircle className="h-4 w-4 text-rose-500" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          ) : (
            <Info className="h-4 w-4 text-[#167377]" />
          );
        return (
          <div
            key={t.id}
            className={cn(
              'flex items-start gap-2.5 rounded-xl border bg-white p-3 shadow-lg dark:bg-[#0B2426]',
              t.type === 'success' && 'border-[#BEF264] dark:border-[#A3E635]/40',
              t.type === 'error' && 'border-rose-200 dark:border-rose-500/40',
              t.type === 'warning' && 'border-amber-200 dark:border-amber-500/40',
              t.type === 'info' && 'border-[#C2D2D2] dark:border-[#235458]',
            )}
          >
            <div className="mt-0.5 shrink-0">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">{t.title}</div>
              {t.message && (
                <div className="mt-0.5 text-[11px] text-[#657E7F] dark:text-[#7FA0A1]">{t.message}</div>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="text-[#657E7F] hover:text-[#0B2425] dark:hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
