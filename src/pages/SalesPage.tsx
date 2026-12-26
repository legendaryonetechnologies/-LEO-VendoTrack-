import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calculator, CheckCircle2, Plus, RotateCcw, Search, XCircle } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { calcExpectedClosing, calcGrossSales, calcVariance } from '../domain/rules';
import { formatCurrency, formatDate } from '../domain/formatters';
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

export const SalesPage: React.FC = () => {
  const [params] = useSearchParams();
  const { activeRole, machines, machineSlots, products, sales, settings, recordSale, approveSale, rejectSale, reverseSale } = useVendoStore();
  const canRecord = hasPermission(activeRole, 'sales.record');
  const canReview = hasPermission(activeRole, 'sales.review');

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(params.get('status') ?? 'ALL');
  const [modalOpen, setModalOpen] = useState(params.get('new') === '1');
  const [actionTarget, setActionTarget] = useState<{ id: string; refNo: string; mode: 'reject' | 'reverse' } | null>(null);
  const [actionNote, setActionNote] = useState('');

  const initMachineId = params.get('machine') ?? machines[0]?.id ?? '';
  const initSlots = machineSlots.filter((s) => s.machineId === initMachineId && s.productId);

  const [form, setForm] = useState({
    machineId: initMachineId,
    slotId: initSlots[0]?.id ?? '',
    date: new Date().toISOString().slice(0, 10),
    openingStock: initSlots[0]?.filledCount ?? 10,
    filledUnits: 0,
    removedUnits: 0,
    recordedSalesUnits: 4,
    sellingRate: initSlots[0]?.price ?? 30,
    actualClosing: Math.max(0, (initSlots[0]?.filledCount ?? 10) - 4),
    notes: '',
    submitImmediately: true,
  });
  const [formError, setFormError] = useState('');

  const machMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);
  const prodMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const machineSlotsList = useMemo(
    () => machineSlots.filter((s) => s.machineId === form.machineId && s.productId),
    [machineSlots, form.machineId],
  );

  const previewExpected = calcExpectedClosing(
    form.openingStock,
    form.filledUnits,
    form.removedUnits,
    form.recordedSalesUnits,
  );
  const previewVariance = calcVariance(form.actualClosing, previewExpected);
  const previewGross = calcGrossSales(form.recordedSalesUnits, form.sellingRate);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      const m = machMap.get(s.machineId);
      const p = prodMap.get(s.productId);
      if (q && !`${s.refNo} ${m?.machineId ?? ''} ${s.slotCode} ${p?.name ?? ''} ${s.date}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sales, statusFilter, query, machMap, prodMap]);

  const handleMachineChange = (mid: string) => {
    const sl = machineSlots.filter((s) => s.machineId === mid && s.productId);
    const first = sl[0];
    setForm((f) => ({
      ...f,
      machineId: mid,
      slotId: first?.id ?? '',
      openingStock: first?.filledCount ?? 0,
      sellingRate: first?.price ?? 0,
      actualClosing: Math.max(0, (first?.filledCount ?? 0) - f.recordedSalesUnits),
    }));
  };

  const handleSlotChange = (sid: string) => {
    const sl = machineSlots.find((s) => s.id === sid);
    setForm((f) => ({
      ...f,
      slotId: sid,
      openingStock: sl?.filledCount ?? 0,
      sellingRate: sl?.price ?? 0,
      actualClosing: Math.max(0, (sl?.filledCount ?? 0) - f.recordedSalesUnits),
    }));
  };

  const handleSubmit = () => {
    const res = recordSale(form);
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to record sales.');
      return;
    }
    toastSuccess(
      'Sales counter recorded',
      previewVariance !== 0 && settings.requireVarianceApproval && form.submitImmediately
        ? 'Flagged for variance review.'
        : 'Saved to reconciliation ledger.',
    );
    setModalOpen(false);
    setFormError('');
  };

  const handleConfirmAction = () => {
    if (!actionTarget || !actionNote.trim()) return;
    const res =
      actionTarget.mode === 'reject'
        ? rejectSale(actionTarget.id, actionNote.trim())
        : reverseSale(actionTarget.id, actionNote.trim());
    if (!res.ok) toastError('Action failed', res.error);
    else toastSuccess(actionTarget.mode === 'reject' ? 'Record rejected' : 'Record reversed', actionTarget.refNo);
    setActionTarget(null);
    setActionNote('');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sales & Reconciliation"
        subtitle="Manually recorded counter sales and stock variance reconciliation (no live cash telemetry or payment gateway)."
        actions={
          canRecord && (
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Record Sales Counter
            </Button>
          )
        }
      />

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#657E7F]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search sales ref, machine ID, slot, product..."
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-44">
            <option value="ALL">All Statuses</option>
            <option value="posted">Posted</option>
            <option value="pending_review">Pending Review</option>
            <option value="draft">Draft</option>
            <option value="rejected">Rejected</option>
            <option value="reversed">Reversed</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Calculator className="h-5 w-5" />}
          title="No reconciliation records"
          description="Record a manual sales counter event or clear current filters."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref No</th>
                  <th className="px-3.5 py-2.5">Machine / Slot</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Product</th>
                  <th className="px-3.5 py-2.5 text-right">Open / Fill / Rem</th>
                  <th className="px-3.5 py-2.5 text-right">Sold</th>
                  <th className="px-3.5 py-2.5 text-right">Exp / Act</th>
                  <th className="px-3.5 py-2.5 text-right">Var</th>
                  <th className="px-3.5 py-2.5 text-right">Gross Amount</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{s.refNo}</td>
                    <td className="px-3.5 py-2.5 font-mono font-semibold">
                      {machMap.get(s.machineId)?.machineId ?? s.machineId} : {s.slotCode}
                    </td>
                    <td className="px-3.5 py-2.5 whitespace-nowrap text-[#657E7F]">{formatDate(s.date)}</td>
                    <td className="px-3.5 py-2.5">{prodMap.get(s.productId)?.name ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-[#657E7F]">
                      {s.openingStock} / +{s.filledUnits} / −{s.removedUnits}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{s.recordedSalesUnits}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{s.expectedClosing} / {s.actualClosing}</td>
                    <td className={`px-3.5 py-2.5 text-right tabular-nums font-bold ${s.variance !== 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[#65A30D]'}`}>
                      {s.variance > 0 ? `+${s.variance}` : s.variance}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-semibold">
                      {formatCurrency(s.grossAmount, settings.currencySymbol)}
                    </td>
                    <td className="px-3.5 py-2.5"><StatusBadge status={s.status} /></td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canReview && (s.status === 'pending_review' || s.status === 'draft') && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Approve & Post"
                              onClick={() => {
                                const res = approveSale(s.id, 'Approved in reconciliation queue');
                                if (!res.ok) toastError('Error', res.error);
                                else toastSuccess('Sales record posted', s.refNo);
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#65A30D]" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reject"
                              onClick={() => setActionTarget({ id: s.id, refNo: s.refNo, mode: 'reject' })}
                            >
                              <XCircle className="h-3.5 w-3.5 text-rose-500" />
                            </Button>
                          </>
                        )}
                        {canReview && s.status === 'posted' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Reverse posted record"
                            onClick={() => setActionTarget({ id: s.id, refNo: s.refNo, mode: 'reverse' })}
                          >
                            <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        title="Record Manual Sales Counter & Reconcile"
        subtitle="Manual demonstration entry only — no live payment gateway or machine telemetry."
        size="lg"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>Save Counter Entry</Button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Machine" required>
              <Select value={form.machineId} onChange={(e) => handleMachineChange(e.target.value)}>
                {machines.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>{m.machineId}</option>
                ))}
              </Select>
            </Field>
            <Field label="Slot / Product" required>
              <Select value={form.slotId} onChange={(e) => handleSlotChange(e.target.value)}>
                {machineSlotsList.map((sl) => (
                  <option key={sl.id} value={sl.id}>
                    {sl.slotCode} — {prodMap.get(sl.productId!)?.name ?? ''} (Cur: {sl.filledCount})
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Date" required>
              <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Field label="Opening Stock">
              <Input type="number" min={0} value={form.openingStock} onChange={(e) => setForm({ ...form, openingStock: Number(e.target.value) })} />
            </Field>
            <Field label="Filled Units">
              <Input type="number" min={0} value={form.filledUnits} onChange={(e) => setForm({ ...form, filledUnits: Number(e.target.value) })} />
            </Field>
            <Field label="Removed Units">
              <Input type="number" min={0} value={form.removedUnits} onChange={(e) => setForm({ ...form, removedUnits: Number(e.target.value) })} />
            </Field>
            <Field label="Recorded Sales Units" required>
              <Input type="number" min={0} value={form.recordedSalesUnits} onChange={(e) => setForm({ ...form, recordedSalesUnits: Number(e.target.value) })} />
            </Field>
            <Field label={`Selling Rate (${settings.currencySymbol})`}>
              <Input type="number" min={0} value={form.sellingRate} onChange={(e) => setForm({ ...form, sellingRate: Number(e.target.value) })} />
            </Field>
            <Field label="Actual Closing Count" required>
              <Input type="number" min={0} value={form.actualClosing} onChange={(e) => setForm({ ...form, actualClosing: Number(e.target.value) })} />
            </Field>
          </div>

          {/* Live Calculation Preview */}
          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#DBE5E5] bg-[#F7FAFA] p-3 text-center text-xs dark:border-[#183E41] dark:bg-[#091F21]">
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#657E7F]">Expected Closing</div>
              <div className="text-lg font-bold tabular-nums">{previewExpected}</div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#657E7F]">Variance</div>
              <div className={`text-lg font-bold tabular-nums ${previewVariance !== 0 ? 'text-rose-600' : 'text-[#65A30D]'}`}>
                {previewVariance > 0 ? `+${previewVariance}` : previewVariance}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold uppercase text-[#657E7F]">Gross Sales</div>
              <div className="text-lg font-bold tabular-nums text-[#0B4345] dark:text-[#A3E635]">
                {formatCurrency(previewGross, settings.currencySymbol)}
              </div>
            </div>
          </div>

          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.submitImmediately}
              onChange={(e) => setForm({ ...form, submitImmediately: e.target.checked })}
              className="h-4 w-4 accent-[#0B4345]"
            />
            Submit immediately (variance ≠ 0 routes to Pending Review if approval rule is enabled)
          </label>
        </div>
      </Modal>

      <Modal
        open={Boolean(actionTarget)}
        title={actionTarget?.mode === 'reject' ? `Reject ${actionTarget.refNo}` : `Reverse ${actionTarget?.refNo}`}
        size="sm"
        onClose={() => setActionTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setActionTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleConfirmAction}>Confirm</Button>
          </>
        }
      >
        <Input
          value={actionNote}
          onChange={(e) => setActionNote(e.target.value)}
          placeholder="Enter reason (required)..."
        />
      </Modal>
    </div>
  );
};
