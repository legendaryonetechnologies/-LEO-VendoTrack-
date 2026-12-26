import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Truck } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { getMachineFillSummary, isSlotLowStock } from '../domain/rules';
import { createId } from '../domain/formatters';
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

export const SlotsPlannerPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeRole,
    sites,
    machines,
    machineSlots,
    products,
    routes,
    settings,
    updateSlot,
    createVisit,
  } = useVendoStore();

  const canManage = hasPermission(activeRole, 'slots.manage');
  const canPlanVisit = hasPermission(activeRole, 'visits.execute');

  const activeMachines = useMemo(() => machines.filter((m) => m.status !== 'archived'), [machines]);
  const [machineId, setMachineId] = useState(
    activeMachines.find((m) => m.status === 'low_stock')?.id ?? activeMachines[0]?.id ?? '',
  );
  const [editingSlot, setEditingSlot] = useState<MachineSlot | null>(null);
  const [slotForm, setSlotForm] = useState({
    productId: '',
    capacity: 12,
    filledCount: 0,
    price: 0,
    reorderThreshold: 3,
    active: true,
  });

  const machine = activeMachines.find((m) => m.id === machineId);
  const site = sites.find((s) => s.id === machine?.siteId);
  const slots = useMemo(
    () => machineSlots.filter((s) => s.machineId === machineId),
    [machineSlots, machineId],
  );
  const lowSlots = useMemo(
    () => slots.filter((s) => isSlotLowStock(s, settings.lowStockThresholdPct)),
    [slots, settings.lowStockThresholdPct],
  );
  const fill = getMachineFillSummary(slots);

  const openSlot = (slot: MachineSlot) => {
    setEditingSlot(slot);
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
    if (!editingSlot) return;
    const res = updateSlot(editingSlot.id, {
      productId: slotForm.productId || null,
      capacity: slotForm.capacity,
      filledCount: slotForm.filledCount,
      price: slotForm.price,
      reorderThreshold: slotForm.reorderThreshold,
      active: slotForm.active,
    });
    if (!res.ok) {
      toastError('Validation error', res.error);
      return;
    }
    toastSuccess(`Slot ${editingSlot.slotCode} saved`);
    setEditingSlot(null);
  };

  const handleQuickPickList = () => {
    if (!machine || lowSlots.length === 0) return;
    const matchingRoute = routes.find((r) => r.machineIds.includes(machine.id)) ?? routes[0];
    if (!matchingRoute) {
      toastError('No routes available', 'Create a refill route first.');
      return;
    }
    const items = lowSlots
      .filter((s) => s.productId)
      .map((s) => {
        const prod = products.find((p) => p.id === s.productId);
        const need = Math.max(0, s.capacity - s.filledCount);
        const planned = Math.min(need, prod?.warehouseAvailable ?? need);
        return {
          id: createId('vi'),
          machineId: machine.id,
          slotId: s.id,
          slotCode: s.slotCode,
          productId: s.productId!,
          openingCount: s.filledCount,
          plannedUnits: planned,
          actualLoaded: 0,
          removedExpired: 0,
          closingCount: s.filledCount,
          unitPriceSnapshot: s.price,
          warehouseBatchRef: 'WH-AUTO-PLAN',
          note: 'Generated from Slot-Level Refill Planner.',
        };
      });
    const res = createVisit({
      routeId: matchingRoute.id,
      assignedWorker: matchingRoute.assignedWorker,
      visitDate: new Date().toISOString().slice(0, 10),
      scheduledTime: '10:30',
      machineSequence: [machine.id],
      items,
      notes: `Auto-planned pick list for ${lowSlots.length} low-stock slot(s) on ${machine.machineId}.`,
      status: 'planned',
    });
    if (!res.ok) {
      toastError('Could not generate pick list', res.error);
      return;
    }
    toastSuccess('Pick-list visit created', `${items.length} low-stock slot(s) queued for ${machine.machineId}.`);
    if (res.id) navigate(`/visits/${res.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Slot-Level Refill Planner"
        subtitle="Inspect and configure every spiral/rack slot, compare slot stock against warehouse stock, and auto-build refill pick lists."
        actions={
          canPlanVisit && lowSlots.length > 0 && (
            <Button variant="accent" size="sm" onClick={handleQuickPickList}>
              <Truck className="h-3.5 w-3.5" /> Generate Pick List ({lowSlots.length} low)
            </Button>
          )
        }
      />

      {/* Machine selector strip */}
      <Card className="p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#415C5D] dark:text-[#B4CCCC]">Machine:</span>
            <Select value={machineId} onChange={(e) => setMachineId(e.target.value)} className="w-72">
              {activeMachines.map((m) => {
                const s = sites.find((st) => st.id === m.siteId);
                return (
                  <option key={m.id} value={m.id}>
                    {m.machineId} — {s?.alias ?? 'Unassigned'} ({m.status.replace('_', ' ')})
                  </option>
                );
              })}
            </Select>
            {machine && <StatusBadge status={machine.status} />}
          </div>
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <span>Fill: <strong>{fill.fillPct}%</strong> ({fill.totalFilled}/{fill.totalCapacity})</span>
            <span className="text-amber-700 dark:text-amber-300 font-semibold">
              Need: {fill.neededUnits} units
            </span>
          </div>
        </div>
      </Card>

      {machine && (
        <Card className="p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
                {machine.machineId} • {site?.alias ?? '—'}
              </h2>
              <p className="text-[11px] text-[#657E7F]">
                {machine.modelLabel} • {machine.rows} rows × {machine.cols} cols • Click any slot tile to edit
              </p>
            </div>
            {lowSlots.length > 0 && (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 border border-amber-200 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                <AlertTriangle className="h-3.5 w-3.5" />
                {lowSlots.length} slot{lowSlots.length > 1 ? 's' : ''} below threshold
              </div>
            )}
          </div>
          <SlotGridMatrix
            cols={machine.cols}
            slots={slots}
            products={products}
            currencySymbol={settings.currencySymbol}
            lowStockThresholdPct={settings.lowStockThresholdPct}
            onSelectSlot={openSlot}
          />
        </Card>
      )}

      <Modal
        open={Boolean(editingSlot)}
        title={`Edit Slot ${editingSlot?.slotCode ?? ''}`}
        subtitle="Changes enforce slot capacity and active catalog SKU rules."
        onClose={() => setEditingSlot(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingSlot(null)}>Cancel</Button>
            {canManage && <Button variant="primary" onClick={handleSaveSlot}>Save Slot</Button>}
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Product (Active Only)">
            <Select
              disabled={!canManage}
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
                  {p.name} ({p.sku}) • WH: {p.warehouseAvailable}
                </option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Field label="Capacity">
              <Input disabled={!canManage} type="number" min={1} max={40} value={slotForm.capacity} onChange={(e) => setSlotForm({ ...slotForm, capacity: Number(e.target.value) })} />
            </Field>
            <Field label="Filled Count">
              <Input disabled={!canManage} type="number" min={0} max={slotForm.capacity} value={slotForm.filledCount} onChange={(e) => setSlotForm({ ...slotForm, filledCount: Number(e.target.value) })} />
            </Field>
            <Field label={`Price (${settings.currencySymbol})`}>
              <Input disabled={!canManage} type="number" min={0} value={slotForm.price} onChange={(e) => setSlotForm({ ...slotForm, price: Number(e.target.value) })} />
            </Field>
            <Field label="Reorder At">
              <Input disabled={!canManage} type="number" min={0} value={slotForm.reorderThreshold} onChange={(e) => setSlotForm({ ...slotForm, reorderThreshold: Number(e.target.value) })} />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input type="checkbox" disabled={!canManage} checked={slotForm.active} onChange={(e) => setSlotForm({ ...slotForm, active: e.target.checked })} className="h-4 w-4 accent-[#0B4345]" />
            Active slot
          </label>
        </div>
      </Modal>
    </div>
  );
};
