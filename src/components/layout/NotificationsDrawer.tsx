import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CalendarClock, Calculator, CheckCircle2, Wrench, X } from 'lucide-react';
import { useVendoStore } from '../../store/useVendoStore';
import { isSlotLowStock } from '../../domain/rules';
import { Button } from '../ui/Primitives';

interface NoticeItem {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  detail: string;
  to: string;
  icon: React.ReactNode;
}

export const NotificationsDrawer: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const navigate = useNavigate();
  const { machines, machineSlots, tickets, sales, visits, commissions, settings } = useVendoStore();

  const notices = useMemo<NoticeItem[]>(() => {
    const items: NoticeItem[] = [];
    const machMap = new Map(machines.map((m) => [m.id, m]));

    if (settings.notifications.outOfServiceAlerts) {
      tickets
        .filter((t) => t.markOutOfService && t.stage !== 'resolved' && t.stage !== 'closed')
        .forEach((t) => {
          items.push({
            id: `oos_${t.id}`,
            severity: 'critical',
            title: `${machMap.get(t.machineId)?.machineId ?? 'Machine'} Out of Service`,
            detail: `${t.ticketNo}: ${t.faultLabel} (${t.technician})`,
            to: `/maintenance/${t.id}`,
            icon: <Wrench className="h-4 w-4 text-rose-500" />,
          });
        });
    }

    if (settings.notifications.varianceReviewAlerts) {
      sales
        .filter((s) => s.status === 'pending_review')
        .forEach((s) => {
          items.push({
            id: `var_${s.id}`,
            severity: 'warning',
            title: `Variance Review: ${s.refNo}`,
            detail: `${machMap.get(s.machineId)?.machineId ?? ''} Slot ${s.slotCode} variance ${s.variance > 0 ? '+' : ''}${s.variance} units`,
            to: `/sales?status=pending_review`,
            icon: <Calculator className="h-4 w-4 text-amber-500" />,
          });
        });
    }

    if (settings.notifications.lowStockAlerts) {
      const lowByMachine = new Map<string, number>();
      machineSlots.forEach((slot) => {
        if (isSlotLowStock(slot, settings.lowStockThresholdPct)) {
          lowByMachine.set(slot.machineId, (lowByMachine.get(slot.machineId) ?? 0) + 1);
        }
      });
      lowByMachine.forEach((count, macId) => {
        const m = machMap.get(macId);
        if (!m || m.status === 'inactive' || m.status === 'archived') return;
        items.push({
          id: `low_${macId}`,
          severity: 'warning',
          title: `${m.machineId}: ${count} Low/Empty Slot${count > 1 ? 's' : ''}`,
          detail: 'Queue slot-level refill pick list to restore fill ratio.',
          to: `/machines/${macId}`,
          icon: <AlertTriangle className="h-4 w-4 text-amber-500" />,
        });
      });
    }

    if (settings.notifications.overdueVisitAlerts) {
      visits
        .filter((v) => v.status === 'planned' || v.status === 'in_progress')
        .forEach((v) => {
          items.push({
            id: `vis_${v.id}`,
            severity: 'info',
            title: `Visit ${v.refNo} (${v.status.replace('_', ' ')})`,
            detail: `${v.assignedWorker} • Scheduled ${v.visitDate} at ${v.scheduledTime}`,
            to: `/visits/${v.id}`,
            icon: <CalendarClock className="h-4 w-4 text-[#167377]" />,
          });
        });
    }

    commissions
      .filter((c) => c.status === 'draft' || c.status === 'reviewed')
      .slice(0, 3)
      .forEach((c) => {
        items.push({
          id: `com_${c.id}`,
          severity: 'info',
          title: `Commission ${c.refNo} (${c.status})`,
          detail: `Period ${c.period} awaiting posting / settlement.`,
          to: `/accounts`,
          icon: <CheckCircle2 className="h-4 w-4 text-[#65A30D]" />,
        });
      });

    return items;
  }, [machines, machineSlots, tickets, sales, visits, commissions, settings]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#052224]/45 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-[#C2D2D2] bg-white shadow-2xl dark:border-[#235458] dark:bg-[#0B2426]">
        <div className="flex items-center justify-between border-b border-[#DBE5E5] px-4 py-3.5 dark:border-[#183E41]">
          <div>
            <h2 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
              Action Queue & Exceptions ({notices.length})
            </h2>
            <p className="text-[11px] text-[#657E7F]">Live derived from local persisted records</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close drawer">
            <X className="h-4 w-4" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {notices.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#657E7F]">
              No active exceptions right now. All queues are clear!
            </div>
          ) : (
            notices.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => {
                  navigate(n.to);
                  onClose();
                }}
                className="flex w-full items-start gap-2.5 rounded-xl border border-[#DBE5E5] bg-[#F7FAFA] p-3 text-left transition-colors hover:border-[#167377] hover:bg-white dark:border-[#183E41] dark:bg-[#0E2D30] dark:hover:border-[#A3E635]/50 cursor-pointer"
              >
                <div className="mt-0.5 shrink-0">{n.icon}</div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                    {n.title}
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#657E7F] dark:text-[#7FA0A1]">
                    {n.detail}
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
