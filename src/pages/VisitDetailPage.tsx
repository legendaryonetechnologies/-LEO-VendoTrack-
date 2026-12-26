import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Play, Printer, RotateCcw } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { formatDate, formatDateTime } from '../domain/formatters';
import { printCurrentView } from '../domain/export';
import { toastError, toastSuccess } from '../store/useToastStore';
import { Button, Card, Input, Modal, PageHeader, StatusBadge } from '../components/ui/Primitives';

export const VisitDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    activeRole,
    visits,
    routes,
    machines,
    machineSlots,
    products,
    stockLedger,
    updateVisit,
    startVisit,
    completeVisit,
    reverseVisit,
  } = useVendoStore();

  const canExecute = hasPermission(activeRole, 'visits.execute');
  const canReverse = hasPermission(activeRole, 'visits.reverse');

  const visit = visits.find((v) => v.id === id);
  const [reverseOpen, setReverseOpen] = useState(false);
  const [reverseReason, setReverseReason] = useState('');

  if (!visit) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/visits')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Visits
        </Button>
        <Card className="p-8 text-center text-sm text-[#657E7F]">Refill visit not found.</Card>
      </div>
    );
  }

  const route = routes.find((r) => r.id === visit.routeId);
  const machMap = new Map(machines.map((m) => [m.id, m]));
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const slotMap = new Map(machineSlots.map((s) => [s.id, s]));
  const relLedger = stockLedger.filter((l) => l.sourceRefId === visit.id);
  const editable = visit.status !== 'completed' && visit.status !== 'reversed' && canExecute;

  const updateItemField = (itemId: string, field: 'actualLoaded' | 'removedExpired', val: number) => {
    const nextItems = visit.items.map((item) => {
      if (item.id !== itemId) return item;
      const next = { ...item, [field]: Math.max(0, val) };
      next.closingCount = Math.max(0, next.openingCount - next.removedExpired + next.actualLoaded);
      return next;
    });
    updateVisit(visit.id, { items: nextItems });
  };

  const handleComplete = () => {
    const res = completeVisit(visit.id);
    if (!res.ok) {
      toastError('Cannot complete visit', res.error);
      return;
    }
    toastSuccess('Visit completed atomically', 'Warehouse & slot stock ledgers updated.');
  };

  const handleReverse = () => {
    if (!reverseReason.trim()) return;
    const res = reverseVisit(visit.id, reverseReason.trim());
    if (!res.ok) {
      toastError('Cannot reverse visit', res.error);
      return;
    }
    toastSuccess('Visit reversed', 'Stock returned to warehouse ledger.');
    setReverseOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="no-print">
        <Button variant="ghost" size="sm" onClick={() => navigate('/visits')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Refill Visits
        </Button>
      </div>

      <PageHeader
        title={`Refill Visit ${visit.refNo}`}
        subtitle={`${route?.name ?? 'Route'} • ${visit.assignedWorker} • Scheduled ${formatDate(visit.visitDate)} at ${visit.scheduledTime}`}
        badge={<StatusBadge status={visit.status} />}
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            <Button variant="secondary" size="sm" onClick={printCurrentView}>
              <Printer className="h-3.5 w-3.5" /> Print Pick List
            </Button>
            {(visit.status === 'draft' || visit.status === 'planned') && canExecute && (
              <Button variant="secondary" size="sm" onClick={() => { startVisit(visit.id); toastSuccess('Visit started'); }}>
                <Play className="h-3.5 w-3.5" /> Start Visit
              </Button>
            )}
            {editable && (
              <Button variant="accent" size="sm" onClick={handleComplete}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Complete & Post Ledger
              </Button>
            )}
            {visit.status === 'completed' && canReverse && (
              <Button variant="danger" size="sm" onClick={() => setReverseOpen(true)}>
                <RotateCcw className="h-3.5 w-3.5" /> Reverse Visit
              </Button>
            )}
          </div>
        }
      />

      <Card className="overflow-hidden print-card">
        <div className="border-b border-[#DBE5E5] bg-[#F7FAFA] px-4 py-2.5 text-xs font-bold text-[#0B2425] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#EEF7F7]">
          Slot-Level Pick List & Load Reconciliation ({visit.items.length} item{visit.items.length > 1 ? 's' : ''})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DBE5E5] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41]">
              <tr>
                <th className="px-3.5 py-2.5">Machine / Slot</th>
                <th className="px-3.5 py-2.5">Product (SKU)</th>
                <th className="px-3.5 py-2.5 text-right">Opening / Cap</th>
                <th className="px-3.5 py-2.5 text-right">Planned</th>
                <th className="px-3.5 py-2.5 text-right">Actual Loaded</th>
                <th className="px-3.5 py-2.5 text-right">Removed Exp.</th>
                <th className="px-3.5 py-2.5 text-right">Closing</th>
                <th className="px-3.5 py-2.5 text-right">WH Avail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
              {visit.items.map((item) => {
                const m = machMap.get(item.machineId);
                const p = prodMap.get(item.productId);
                const s = slotMap.get(item.slotId);
                return (
                  <tr key={item.id}>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">
                      {m?.machineId ?? item.machineId} : {item.slotCode}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold">{p?.name ?? '—'}</div>
                      <div className="text-[10px] text-[#657E7F]">{p?.sku} • Batch {item.warehouseBatchRef}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">
                      {editable ? s?.filledCount ?? item.openingCount : item.openingCount} / {s?.capacity ?? '—'}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold">{item.plannedUnits}</td>
                    <td className="px-3.5 py-2.5 text-right w-28">
                      {editable ? (
                        <Input
                          type="number"
                          min={0}
                          className="h-7 text-right text-xs"
                          value={item.actualLoaded > 0 ? item.actualLoaded : item.plannedUnits}
                          onChange={(e) => updateItemField(item.id, 'actualLoaded', Number(e.target.value))}
                        />
                      ) : (
                        <span className="font-bold tabular-nums text-[#65A30D] dark:text-[#BEF264]">{item.actualLoaded}</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right w-24">
                      {editable ? (
                        <Input
                          type="number"
                          min={0}
                          className="h-7 text-right text-xs"
                          value={item.removedExpired}
                          onChange={(e) => updateItemField(item.id, 'removedExpired', Number(e.target.value))}
                        />
                      ) : (
                        <span className="tabular-nums">{item.removedExpired}</span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{item.closingCount}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-[#657E7F]">{p?.warehouseAvailable ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {visit.reversalReason && (
        <Card className="border-rose-200 bg-rose-50/70 p-3 text-xs text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200">
          <strong>Reversed:</strong> {visit.reversalReason} ({formatDateTime(visit.reversedAt)})
        </Card>
      )}

      {relLedger.length > 0 && (
        <Card className="p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#415C5D] dark:text-[#B4CCCC]">
            Linked Stock Ledger Movements ({relLedger.length})
          </h3>
          <div className="divide-y divide-[#DBE5E5] text-xs dark:divide-[#183E41]">
            {relLedger.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div>
                  <span className="font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{l.refNo}</span>
                  <span className="mx-2 rounded bg-[#EEF7F7] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#0B4345] dark:bg-[#167377]/25 dark:text-[#A3E635]">
                    {l.scope} • {l.movementType.replace('_', ' ')}
                  </span>
                  <span className="text-[#415C5D] dark:text-[#B4CCCC]">{l.note}</span>
                </div>
                <div className="tabular-nums font-semibold">
                  <span className={l.qtyDelta >= 0 ? 'text-[#65A30D]' : 'text-rose-600'}>
                    {l.qtyDelta >= 0 ? '+' : ''}{l.qtyDelta}
                  </span>
                  <span className="ml-2 text-[#657E7F]">Bal: {l.balanceAfter}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={reverseOpen}
        title={`Reverse Completed Visit ${visit.refNo}`}
        subtitle="Atomically returns loaded units back to warehouse available stock and logs a reversal entry."
        size="sm"
        onClose={() => setReverseOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setReverseOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleReverse}>Confirm Reversal</Button>
          </>
        }
      >
        <Input
          value={reverseReason}
          onChange={(e) => setReverseReason(e.target.value)}
          placeholder="Reason for reversal (required)..."
        />
      </Modal>
    </div>
  );
};
