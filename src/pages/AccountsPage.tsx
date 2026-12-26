import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Banknote, CheckCircle2, FileSpreadsheet, Plus, Search } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { formatCurrency } from '../domain/formatters';
import { roundCurrency } from '../domain/rules';
import type { SiteCommissionStatement } from '../domain/types';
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
} from '../components/ui/Primitives';

export const AccountsPage: React.FC = () => {
  const [params] = useSearchParams();
  const {
    activeRole,
    sites,
    commissions,
    settings,
    generateCommissionStatement,
    updateCommissionStatus,
    recordCommissionPayment,
  } = useVendoStore();

  const canManage = hasPermission(activeRole, 'accounts.manage');
  const canSettle = hasPermission(activeRole, 'accounts.settle');

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [periodFilter, setPeriodFilter] = useState('ALL');
  const [genOpen, setGenOpen] = useState(false);
  const [genForm, setGenForm] = useState({
    siteId: sites[0]?.id ?? '',
    period: '2026-12',
    expenseAmount: 0,
    notes: '',
  });
  const [payTarget, setPayTarget] = useState<SiteCommissionStatement | null>(null);
  const [payForm, setPayForm] = useState({
    amount: 0,
    method: 'bank_transfer_demo' as 'bank_transfer_demo' | 'upi_demo' | 'cheque_demo' | 'cash_demo',
    reference: 'DEMO-UTR-0001',
    note: 'Local demonstration settlement entry',
  });

  const siteMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const periods = useMemo(() => [...new Set(commissions.map((c) => c.period))].sort().reverse(), [commissions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return commissions.filter((c) => {
      if (periodFilter !== 'ALL' && c.period !== periodFilter) return false;
      const s = siteMap.get(c.siteId);
      if (q && !`${c.refNo} ${c.period} ${s?.alias ?? ''} ${c.agreementRuleLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [commissions, periodFilter, query, siteMap]);

  const totals = useMemo(() => {
    const active = filtered.filter((c) => c.status !== 'reversed');
    return {
      sales: roundCurrency(active.reduce((s, c) => s + c.salesAmount, 0)),
      payable: roundCurrency(active.reduce((s, c) => s + c.commissionPayable, 0)),
      paid: roundCurrency(active.reduce((s, c) => s + c.paidAmount, 0)),
      balance: roundCurrency(active.reduce((s, c) => s + Math.max(0, c.netBalance), 0)),
    };
  }, [filtered]);

  const handleGenerate = () => {
    const res = generateCommissionStatement({
      siteId: genForm.siteId,
      machineId: 'ALL',
      period: genForm.period,
      expenseAmount: genForm.expenseAmount,
      notes: genForm.notes,
    });
    if (!res.ok) {
      toastError('Cannot generate statement', res.error);
      return;
    }
    toastSuccess('Commission statement generated', `Derived from posted ${genForm.period} sales.`);
    setGenOpen(false);
  };

  const handlePay = () => {
    if (!payTarget) return;
    const res = recordCommissionPayment(payTarget.id, {
      date: new Date().toISOString().slice(0, 10),
      amount: payForm.amount,
      method: payForm.method,
      reference: payForm.reference,
      note: payForm.note,
    });
    if (!res.ok) {
      toastError('Payment entry failed', res.error);
      return;
    }
    toastSuccess('Demo payment recorded', `${settings.currencySymbol}${payForm.amount} applied to ${payTarget.refNo}`);
    setPayTarget(null);
  };

  const sym = settings.currencySymbol;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Site Accounts & Commissions"
        subtitle="Commission estimates calculated from posted sales using site agreement snapshots. Settlements are local demo entries only."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={() => setGenOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Generate Statement
            </Button>
          )
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Posted Sales Base</div>
          <div className="mt-1 text-lg font-bold tabular-nums">{formatCurrency(totals.sales, sym)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Commission Payable</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-[#0B4345] dark:text-[#A3E635]">{formatCurrency(totals.payable, sym)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Paid (Demo)</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-[#65A30D]">{formatCurrency(totals.paid, sym)}</div>
        </Card>
        <Card className="p-3">
          <div className="text-[11px] font-semibold text-[#657E7F]">Outstanding Balance</div>
          <div className="mt-1 text-lg font-bold tabular-nums text-amber-700 dark:text-amber-300">{formatCurrency(totals.balance, sym)}</div>
        </Card>
      </div>

      <Card className="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#657E7F]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search statement ref, site alias, period..."
              className="pl-8"
            />
          </div>
          <Select value={periodFilter} onChange={(e) => setPeriodFilter(e.target.value)} className="w-40">
            <option value="ALL">All Periods</option>
            {periods.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-5 w-5" />}
          title="No statements found"
          description="Generate a monthly statement from posted sales for any site."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref No</th>
                  <th className="px-3.5 py-2.5">Site</th>
                  <th className="px-3.5 py-2.5">Period</th>
                  <th className="px-3.5 py-2.5 text-right">Sales Amount</th>
                  <th className="px-3.5 py-2.5">Agreement Rule</th>
                  <th className="px-3.5 py-2.5 text-right">Payable</th>
                  <th className="px-3.5 py-2.5 text-right">Exp / Paid</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]">
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{c.refNo}</td>
                    <td className="px-3.5 py-2.5 font-semibold">{siteMap.get(c.siteId)?.alias ?? '—'}</td>
                    <td className="px-3.5 py-2.5 font-mono">{c.period}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(c.salesAmount, sym)}</td>
                    <td className="px-3.5 py-2.5 text-[#415C5D] dark:text-[#B4CCCC]">{c.agreementRuleLabel}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{formatCurrency(c.commissionPayable, sym)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums text-[#657E7F]">
                      {formatCurrency(c.expenseAmount, sym)} / {formatCurrency(c.paidAmount, sym)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{formatCurrency(c.netBalance, sym)}</td>
                    <td className="px-3.5 py-2.5"><StatusBadge status={c.status} /></td>
                    <td className="px-3.5 py-2.5 text-right">
                      <div className="inline-flex items-center gap-1">
                        {canManage && c.status === 'draft' && (
                          <Button variant="ghost" size="sm" onClick={() => { updateCommissionStatus(c.id, 'reviewed'); toastSuccess('Marked reviewed', c.refNo); }}>
                            Review
                          </Button>
                        )}
                        {canManage && c.status === 'reviewed' && (
                          <Button variant="ghost" size="icon" title="Post statement" onClick={() => { updateCommissionStatus(c.id, 'posted'); toastSuccess('Statement posted', c.refNo); }}>
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#65A30D]" />
                          </Button>
                        )}
                        {canSettle && (c.status === 'posted' || c.status === 'reviewed') && c.netBalance > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            title="Record local demo payment"
                            onClick={() => {
                              setPayTarget(c);
                              setPayForm({ ...payForm, amount: c.netBalance });
                            }}
                          >
                            <Banknote className="h-3.5 w-3.5 text-[#0B4345] dark:text-[#A3E635]" />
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
        open={genOpen}
        title="Generate Commission Statement"
        subtitle="Automatically pulls posted sales totals for the chosen site and month."
        size="sm"
        onClose={() => setGenOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setGenOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleGenerate}>Generate</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Site" required>
            <Select value={genForm.siteId} onChange={(e) => setGenForm({ ...genForm, siteId: e.target.value })}>
              {sites.filter((s) => s.status !== 'archived').map((s) => (
                <option key={s.id} value={s.id}>{s.alias}</option>
              ))}
            </Select>
          </Field>
          <Field label="Period (YYYY-MM)" required>
            <Input value={genForm.period} onChange={(e) => setGenForm({ ...genForm, period: e.target.value })} placeholder="2026-12" />
          </Field>
          <Field label={`Site Expense Deduction (${sym})`}>
            <Input type="number" min={0} value={genForm.expenseAmount} onChange={(e) => setGenForm({ ...genForm, expenseAmount: Number(e.target.value) })} />
          </Field>
          <Field label="Notes">
            <Input value={genForm.notes} onChange={(e) => setGenForm({ ...genForm, notes: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(payTarget)}
        title={`Record Demo Settlement — ${payTarget?.refNo ?? ''}`}
        subtitle="Simulated local ledger entry only. No real bank transfer or UPI payment is executed."
        size="sm"
        onClose={() => setPayTarget(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button variant="accent" onClick={handlePay}>Post Demo Payment</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={`Amount (${sym})`} required>
            <Input type="number" min={1} value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
          </Field>
          <Field label="Method (Simulated)">
            <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value as typeof payForm.method })}>
              <option value="bank_transfer_demo">Bank Transfer (Demo)</option>
              <option value="upi_demo">UPI (Demo)</option>
              <option value="cheque_demo">Cheque (Demo)</option>
              <option value="cash_demo">Cash Voucher (Demo)</option>
            </Select>
          </Field>
          <Field label="Reference No">
            <Input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
