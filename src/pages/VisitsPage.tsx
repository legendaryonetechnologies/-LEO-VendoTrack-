import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Columns3, List, Plus, Search, Truck } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { createId, formatDate, slugStatus } from '../domain/formatters';
import type { RefillVisitItem, VisitStatus } from '../domain/types';
import { toastError, toastSuccess } from '../store/useToastStore';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const STAGES: VisitStatus[] = ['draft', 'planned', 'in_progress', 'completed', 'reversed'];

export const VisitsPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { activeRole, routes, machines, machineSlots, products, visits, createVisit } = useVendoStore();
  const canExecute = hasPermission(activeRole, 'visits.execute');

  const [view, setView] = useState<'table' | 'kanban'>('table');
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(params.get('new') === '1');

  const [routeId, setRouteId] = useState(routes[0]?.id ?? '');
  const [visitDate, setVisitDate] = useState(new Date().toISOString().slice(0, 10));
  const [scheduledTime, setScheduledTime] = useState('09:30');
  const [notes, setNotes] = useState('');
  const [selectedMachineId, setSelectedMachineId] = useState(machines[0]?.id ?? '');
  const [pickItems, setPickItems] = useState<RefillVisitItem[]>([]);
  const [formError, setFormError] = useState('');

  const routeMap = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);
  const machMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);
  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return visits.filter((v) => {
      if (statusFilter !== 'ALL' && v.status !== statusFilter) return false;
      const rt = routeMap.get(v.routeId);
      if (q && !`${v.refNo} ${v.assignedWorker} ${rt?.name ?? ''} ${v.visitDate}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [visits, statusFilter, query, routeMap]);

  const machineSlotsForPick = useMemo(
    () => machineSlots.filter((s) => s.machineId === selectedMachineId && s.productId && s.active),
    [machineSlots, selectedMachineId],
  );

  const addSlotToPickList = (slotId: string) => {
    if (pickItems.some((i) => i.slotId === slotId)) return;
    const slot = machineSlots.find((s) => s.id === slotId);
    if (!slot || !slot.productId) return;
    const prod = prodMap.get(slot.productId);
    const maxNeed = Math.max(0, slot.capacity - slot.filledCount);
    setPickItems((prev) => [
      ...prev,
      {
        id: createId('vi'),
        machineId: slot.machineId,
        slotId: slot.id,
        slotCode: slot.slotCode,
        productId: slot.productId!,
        openingCount: slot.filledCount,
        plannedUnits: Math.min(maxNeed, prod?.warehouseAvailable ?? maxNeed),
        actualLoaded: 0,
        removedExpired: 0,
        closingCount: slot.filledCount,
        unitPriceSnapshot: slot.price,
        warehouseBatchRef: `WH-${visitDate.replace(/-/g, '').slice(2)}`,
        note: '',
      },
    ]);
  };

  const handleCreate = () => {
    const rt = routeMap.get(routeId);
    if (!rt) {
      setFormError('Select a refill route.');
      return;
    }
    const res = createVisit({
      routeId,
      assignedWorker: rt.assignedWorker,
      visitDate,
      scheduledTime,
      machineSequence: [...new Set(pickItems.map((i) => i.machineId))],
      items: pickItems,
      notes,
      status: 'planned',
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to create visit.');
      toastError('Pick-list validation failed', res.error);
      return;
    }
    toastSuccess('Refill visit scheduled', `${pickItems.length} slot item(s) added.`);
    setModalOpen(false);
    setPickItems([]);
    if (res.id) navigate(`/visits/${res.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Refill Visits & Pick Lists"
        subtitle="Plan refill runs, prevent loading above slot capacity, and update warehouse & slot ledgers atomically."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[#C2D2D2] bg-white p-0.5 dark:border-[#235458] dark:bg-[#0E2D30]">
              <button
                type="button"
                onClick={() => setView('table')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'table' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
              <button
                type="button"
                onClick={() => setView('kanban')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'kanban' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <Columns3 className="h-3.5 w-3.5" /> Kanban
              </button>
            </div>
            {canExecute && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setFormError('');
                  setModalOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> New Refill Visit
              </Button>
            )}
          </>
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#657E7F]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search visit ref, route, worker..."
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="ALL">All Statuses</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>{slugStatus(st)}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-5 w-5" />}
          title="No refill visits found"
          description="Create a new refill visit or clear your current filters."
        />
      ) : view === 'table' ? (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref No</th>
                  <th className="px-3.5 py-2.5">Route</th>
                  <th className="px-3.5 py-2.5">Assigned Worker</th>
                  <th className="px-3.5 py-2.5">Visit Date</th>
                  <th className="px-3.5 py-2.5">Machines</th>
                  <th className="px-3.5 py-2.5 text-right">Planned Units</th>
                  <th className="px-3.5 py-2.5 text-right">Actual Loaded</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((v) => {
                  const rt = routeMap.get(v.routeId);
                  const plannedSum = v.items.reduce((s, i) => s + i.plannedUnits, 0);
                  const loadedSum = v.items.reduce((s, i) => s + i.actualLoaded, 0);
                  return (
                    <tr
                      key={v.id}
                      onClick={() => navigate(`/visits/${v.id}`)}
                      className="cursor-pointer hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]"
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{v.refNo}</td>
                      <td className="px-3.5 py-2.5 font-medium">{rt?.name ?? '—'}</td>
                      <td className="px-3.5 py-2.5">{v.assignedWorker}</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[#657E7F]">{formatDate(v.visitDate)} • {v.scheduledTime}</td>
                      <td className="px-3.5 py-2.5 text-[#415C5D] dark:text-[#B4CCCC]">
                        {v.machineSequence.map((mid) => machMap.get(mid)?.machineId ?? mid).join(', ')}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold">{plannedSum}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold text-[#65A30D] dark:text-[#BEF264]">{loadedSum}</td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={v.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-5">
          {STAGES.map((stage) => {
            const list = filtered.filter((v) => v.status === stage);
            return (
              <div key={stage} className="rounded-xl border border-[#DBE5E5] bg-[#F7FAFA] p-2.5 dark:border-[#183E41] dark:bg-[#091F21]">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#415C5D] dark:text-[#B4CCCC]">
                    {slugStatus(stage)}
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-[#0B4345] dark:bg-[#0E2D30] dark:text-[#A3E635]">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {list.map((v) => (
                    <Card key={v.id} className="p-2.5" onClick={() => navigate(`/visits/${v.id}`)}>
                      <div className="font-mono text-xs font-bold text-[#0B4345] dark:text-[#A3E635]">{v.refNo}</div>
                      <div className="text-xs font-semibold">{v.assignedWorker}</div>
                      <div className="mt-1 text-[11px] text-[#657E7F]">
                        {formatDate(v.visitDate)} • {v.items.length} slots
                      </div>
                    </Card>
                  ))}
                  {list.length === 0 && (
                    <div className="py-6 text-center text-[11px] text-[#657E7F]">Empty</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title="Build Refill Visit & Pick List"
        subtitle="Planned units are validated against each slot's remaining capacity."
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Schedule Visit</Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Refill Route" required>
              <Select value={routeId} onChange={(e) => setRouteId(e.target.value)}>
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>{r.name} ({r.assignedWorker})</option>
                ))}
              </Select>
            </Field>
            <Field label="Visit Date" required>
              <Input type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
            </Field>
            <Field label="Scheduled Time">
              <Input type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} />
            </Field>
          </div>

          <div className="rounded-xl border border-[#DBE5E5] bg-[#F7FAFA] p-3 dark:border-[#183E41] dark:bg-[#091F21]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#0B2425] dark:text-[#EEF7F7]">Add Slots to Pick List</span>
              <Select value={selectedMachineId} onChange={(e) => setSelectedMachineId(e.target.value)} className="w-56 h-8 text-xs">
                {machines.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>{m.machineId}</option>
                ))}
              </Select>
            </div>
            <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
              {machineSlotsForPick.map((slot) => {
                const need = slot.capacity - slot.filledCount;
                const added = pickItems.some((i) => i.slotId === slot.id);
                return (
                  <button
                    key={slot.id}
                    type="button"
                    disabled={added || need === 0}
                    onClick={() => addSlotToPickList(slot.id)}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-45 ${
                      added
                        ? 'border-[#84CC16] bg-[#ECFCCB] text-[#3F6212]'
                        : need > 0
                          ? 'border-[#C2D2D2] bg-white hover:border-[#0B4345] dark:border-[#235458] dark:bg-[#0E2D30]'
                          : 'border-dashed border-slate-300 text-slate-400'
                    }`}
                  >
                    {slot.slotCode} ({slot.filledCount}/{slot.capacity})
                  </button>
                );
              })}
            </div>
          </div>

          {pickItems.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-[#DBE5E5] dark:border-[#183E41]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7FAFA] text-[10px] font-semibold uppercase text-[#415C5D] dark:bg-[#091F21]">
                  <tr>
                    <th className="px-2.5 py-2">Slot</th>
                    <th className="px-2.5 py-2">Product</th>
                    <th className="px-2.5 py-2">Opening</th>
                    <th className="px-2.5 py-2">Planned Units</th>
                    <th className="px-2.5 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                  {pickItems.map((item) => {
                    const slot = machineSlots.find((s) => s.id === item.slotId);
                    const prod = prodMap.get(item.productId);
                    const maxLoad = (slot?.capacity ?? 0) - item.openingCount;
                    return (
                      <tr key={item.id}>
                        <td className="px-2.5 py-2 font-mono font-bold">{machMap.get(item.machineId)?.machineId}:{item.slotCode}</td>
                        <td className="px-2.5 py-2">{prod?.name ?? '—'} (WH: {prod?.warehouseAvailable ?? 0})</td>
                        <td className="px-2.5 py-2 tabular-nums">{item.openingCount}/{slot?.capacity ?? 0}</td>
                        <td className="px-2.5 py-2 w-28">
                          <Input
                            type="number"
                            min={0}
                            max={maxLoad}
                            className="h-7 text-xs"
                            value={item.plannedUnits}
                            onChange={(e) =>
                              setPickItems((prev) =>
                                prev.map((x) => (x.id === item.id ? { ...x, plannedUnits: Number(e.target.value) } : x)),
                              )
                            }
                          />
                        </td>
                        <td className="px-2.5 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => setPickItems((prev) => prev.filter((x) => x.id !== item.id))}
                            className="text-rose-600 hover:underline text-[11px] cursor-pointer"
                          >
                            Remove
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <Field label="Visit Notes">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
