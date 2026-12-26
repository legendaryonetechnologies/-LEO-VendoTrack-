import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calculator, Wrench } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { getMachineFillSummary } from '../domain/rules';
import { formatCurrency, formatDate } from '../domain/formatters';
import type { MachineSlot } from '../domain/types';
import { toastError, toastSuccess } from '../store/useToastStore';
import { SlotGridMatrix } from '../components/ui/SlotGridMatrix';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
} from '../components/ui/Primitives';

export const MachineDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    activeRole,
    sites,
    machines,
    slotTemplates,
    machineSlots,
    products,
    visits,
    sales,
    tickets,
    settings,
    updateSlot,
    archiveMachine,
    restoreMachine,
  } = useVendoStore();

  const canManageSlots = hasPermission(activeRole, 'slots.manage');
  const canManageMachines = hasPermission(activeRole, 'machines.manage');

  const machine = machines.find((m) => m.id === id);
  const [selectedSlot, setSelectedSlot] = useState<MachineSlot | null>(null);
  const [slotForm, setSlotForm] = useState({
    productId: '',
    capacity: 12,
    filledCount: 0,
    price: 0,
    reorderThreshold: 3,
    active: true,
  });

  const slots = useMemo(
    () => machineSlots.filter((s) => s.machineId === id),
    [machineSlots, id],
  );
  const relVisits = useMemo(
    () => visits.filter((v) => v.machineSequence.includes(id ?? '') || v.items.some((i) => i.machineId === id)),
    [visits, id],
  );
  const relSales = useMemo(
    () => sales.filter((s) => s.machineId === id),
    [sales, id],
  );
  const relTickets = useMemo(
    () => tickets.filter((t) => t.machineId === id),
    [tickets, id],
  );

  if (!machine) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/machines')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Machines
        </Button>
        <Card className="p-8 text-center text-sm text-[#657E7F]">Machine record not found.</Card>
      </div>
    );
  }

  const site = sites.find((s) => s.id === machine.siteId);
  const tpl = slotTemplates.find((t) => t.id === machine.slotTemplateId);
  const fill = getMachineFillSummary(slots);

  const openSlotEditor = (slot: MachineSlot) => {
    setSelectedSlot(slot);
    setSlotForm({
      productId: slot.productId ?? '',
      capacity: slot.capacity,
      filledCount: slot.filledCount,
      price: slot.price,
      reorderThreshold: slot.reorderThreshold,
      active: slot.active,
    });
  };

  const handleSaveSlot = () => {
    if (!selectedSlot) return;
    const res = updateSlot(selectedSlot.id, {
      productId: slotForm.productId || null,
      capacity: slotForm.capacity,
      filledCount: slotForm.filledCount,
      price: slotForm.price,
      reorderThreshold: slotForm.reorderThreshold,
      active: slotForm.active,
    });
    if (!res.ok) {
      toastError('Cannot update slot', res.error);
      return;
    }
    toastSuccess(`Slot ${selectedSlot.slotCode} updated`);
    setSelectedSlot(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate('/machines')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Machines
        </Button>
      </div>

      <PageHeader
        title={`${machine.machineId} — ${site?.alias ?? 'Unassigned Site'}`}
        subtitle={`${machine.modelLabel} • Serial ${machine.serialNo} • Template: ${tpl?.name ?? '—'} (Rev ${machine.templateRevision})`}
        badge={<StatusBadge status={machine.status} />}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/sales?new=1&machine=${machine.id}`)}>
              <Calculator className="h-3.5 w-3.5" /> Record Sales
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate(`/maintenance?new=1&machine=${machine.id}`)}>
              <Wrench className="h-3.5 w-3.5" /> Log Fault
            </Button>
            {canManageMachines &&
              (machine.status !== 'archived' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    archiveMachine(machine.id);
                    toastSuccess('Machine archived', machine.machineId);
                  }}
                >
                  Archive
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    restoreMachine(machine.id);
                    toastSuccess('Machine restored', machine.machineId);
                  }}
                >
                  Restore
                </Button>
              ))}
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Fill Ratio</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{fill.fillPct}%</div>
          <div className="text-[11px] text-[#657E7F]">{fill.totalFilled}/{fill.totalCapacity} units</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Refill Needed</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{fill.neededUnits}</div>
          <div className="text-[11px] text-amber-700 dark:text-amber-300">{fill.lowSlots} low • {fill.emptySlots} empty</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Posted Sales</div>
          <div className="mt-1 text-xl font-bold tabular-nums">
            {formatCurrency(
              relSales.filter((s) => s.status === 'posted').reduce((s, r) => s + r.grossAmount, 0),
              settings.currencySymbol,
            )}
          </div>
          <div className="text-[11px] text-[#657E7F]">{relSales.length} counter entries</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Commission Terms</div>
          <div className="mt-1 text-xs font-semibold">{machine.commissionTerms || site?.commissionTerms || '—'}</div>
          <div className="text-[11px] text-[#657E7F]">Installed {formatDate(machine.installDate)}</div>
        </Card>
      </div>

      {/* Interactive Slot Grid */}
      <Card className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
              Slot Matrix ({machine.rows}×{machine.cols} • {slots.length} slots)
            </h2>
            <p className="text-[11px] text-[#657E7F]">
              {canManageSlots ? 'Click any slot to configure mapped product, price, capacity or stock.' : 'Read-only slot overview for your current role.'}
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#657E7F]">
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#65A30D]" /> Healthy</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Low Stock</span>
            <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> Empty</span>
          </div>
        </div>
        <SlotGridMatrix
          cols={machine.cols}
          slots={slots}
          products={products}
          currencySymbol={settings.currencySymbol}
          lowStockThresholdPct={settings.lowStockThresholdPct}
          onSelectSlot={openSlotEditor}
        />
      </Card>

      {/* Linked records */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#415C5D] dark:text-[#B4CCCC]">
            Refill Visits ({relVisits.length})
          </h3>
          <div className="space-y-1.5">
            {relVisits.length === 0 ? (
              <p className="text-xs text-[#657E7F]">No refill visits logged yet.</p>
            ) : (
              relVisits.slice(0, 6).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => navigate(`/visits/${v.id}`)}
                  className="flex w-full items-center justify-between rounded-lg bg-[#F7FAFA] px-2.5 py-2 text-left text-xs hover:bg-[#EEF7F7] cursor-pointer dark:bg-[#0E2D30]"
                >
                  <div>
                    <div className="font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{v.refNo}</div>
                    <div className="text-[11px] text-[#657E7F]">{formatDate(v.visitDate)} • {v.assignedWorker}</div>
                  </div>
                  <StatusBadge status={v.status} />
                </button>
              ))
            )}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#415C5D] dark:text-[#B4CCCC]">
            Recent Sales ({relSales.length})
          </h3>
          <div className="space-y-1.5">
            {relSales.length === 0 ? (
              <p className="text-xs text-[#657E7F]">No sales records yet.</p>
            ) : (
              relSales.slice(0, 6).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg bg-[#F7FAFA] px-2.5 py-2 text-xs dark:bg-[#0E2D30]">
                  <div>
                    <div className="font-mono font-bold">{s.refNo} • Slot {s.slotCode}</div>
                    <div className="text-[11px] text-[#657E7F]">{formatDate(s.date)} • {s.recordedSalesUnits}u</div>
                  </div>
                  <div className="text-right">
                    <div className="font-semibold tabular-nums">{formatCurrency(s.grossAmount, settings.currencySymbol)}</div>
                    <StatusBadge status={s.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-[#415C5D] dark:text-[#B4CCCC]">
            Maintenance History ({relTickets.length})
          </h3>
          <div className="space-y-1.5">
            {relTickets.length === 0 ? (
              <p className="text-xs text-[#657E7F]">No maintenance tickets recorded.</p>
            ) : (
              relTickets.slice(0, 6).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => navigate(`/maintenance/${t.id}`)}
                  className="flex w-full items-center justify-between rounded-lg bg-[#F7FAFA] px-2.5 py-2 text-left text-xs hover:bg-[#EEF7F7] cursor-pointer dark:bg-[#0E2D30]"
                >
                  <div>
                    <div className="font-mono font-bold">{t.ticketNo}</div>
                    <div className="text-[11px] text-[#657E7F]">{t.faultLabel}</div>
                  </div>
                  <StatusBadge status={t.stage} />
                </button>
              ))
            )}
          </div>
        </Card>
      </div>

      <Modal
        open={Boolean(selectedSlot)}
        title={`Configure Slot ${selectedSlot?.slotCode ?? ''}`}
        subtitle="Enforces slot capacity bounds and active catalog products only."
        onClose={() => setSelectedSlot(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setSelectedSlot(null)}>Cancel</Button>
            {canManageSlots && (
              <Button variant="primary" onClick={handleSaveSlot}>Save Slot</Button>
            )}
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Mapped Product (Active SKUs Only)">
            <Select
              disabled={!canManageSlots}
              value={slotForm.productId}
              onChange={(e) => {
                const pid = e.target.value;
                const prod = products.find((p) => p.id === pid);
                setSlotForm((f) => ({ ...f, productId: pid, price: prod ? prod.defaultPrice : f.price }));
              }}
            >
              <option value="">— Unassigned —</option>
              {products.filter((p) => p.active).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — WH Avail: {p.warehouseAvailable}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Capacity">
              <Input
                disabled={!canManageSlots}
                type="number"
                min={1}
                max={40}
                value={slotForm.capacity}
                onChange={(e) => setSlotForm({ ...slotForm, capacity: Number(e.target.value) })}
              />
            </Field>
            <Field label="Filled Count">
              <Input
                disabled={!canManageSlots}
                type="number"
                min={0}
                max={slotForm.capacity}
                value={slotForm.filledCount}
                onChange={(e) => setSlotForm({ ...slotForm, filledCount: Number(e.target.value) })}
              />
            </Field>
            <Field label={`Price (${settings.currencySymbol})`}>
              <Input
                disabled={!canManageSlots}
                type="number"
                min={0}
                value={slotForm.price}
                onChange={(e) => setSlotForm({ ...slotForm, price: Number(e.target.value) })}
              />
            </Field>
            <Field label="Reorder At">
              <Input
                disabled={!canManageSlots}
                type="number"
                min={0}
                value={slotForm.reorderThreshold}
                onChange={(e) => setSlotForm({ ...slotForm, reorderThreshold: Number(e.target.value) })}
              />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManageSlots}
              checked={slotForm.active}
              onChange={(e) => setSlotForm({ ...slotForm, active: e.target.checked })}
              className="h-4 w-4 accent-[#0B4345]"
            />
            Slot is active for refills and sales
          </label>
        </div>
      </Modal>
    </div>
  );
};
