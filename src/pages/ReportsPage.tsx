import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useVendoStore } from '../store/useVendoStore';
import { exportToCsv, exportToExcel, printCurrentView } from '../domain/export';
import { formatCurrency } from '../domain/formatters';
import { getMachineFillSummary, roundCurrency } from '../domain/rules';
import { hasPermission } from '../domain/permissions';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button, Card, Input, PageHeader, Select } from '../components/ui/Primitives';

type ReportTab = 'sales' | 'refill' | 'variance' | 'maintenance' | 'commission';

export const ReportsPage: React.FC = () => {
  const {
    activeRole,
    sites,
    machines,
    machineSlots,
    visits,
    sales,
    tickets,
    commissions,
    settings,
  } = useVendoStore();

  const canExport = hasPermission(activeRole, 'reports.export');
  const [tab, setTab] = useState<ReportTab>('sales');
  const [siteFilter, setSiteFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('2026-11-01');
  const [dateTo, setDateTo] = useState('2026-12-31');

  const siteMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const machMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);
  const sym = settings.currencySymbol;

  const siteSalesRows = useMemo(() => {
    const bySite = new Map<string, { site: string; units: number; revenue: number; variances: number; commission: number }>();
    sites.forEach((s) => {
      if (siteFilter !== 'ALL' && s.id !== siteFilter) return;
      bySite.set(s.id, { site: s.alias, units: 0, revenue: 0, variances: 0, commission: 0 });
    });
    sales
      .filter((r) => r.status === 'posted' && r.date >= dateFrom && r.date <= dateTo)
      .forEach((r) => {
        const m = machMap.get(r.machineId);
        if (!m) return;
        const row = bySite.get(m.siteId);
        if (!row) return;
        row.units += r.recordedSalesUnits;
        row.revenue = roundCurrency(row.revenue + r.grossAmount);
        row.variances += Math.abs(r.variance);
      });
    commissions
      .filter((c) => c.status !== 'reversed')
      .forEach((c) => {
        const row = bySite.get(c.siteId);
        if (!row) return;
        row.commission = roundCurrency(row.commission + c.commissionPayable);
      });
    return [...bySite.values()];
  }, [sites, sales, commissions, machMap, siteFilter, dateFrom, dateTo]);

  const refillRows = useMemo(() => {
    return visits
      .filter((v) => v.visitDate >= dateFrom && v.visitDate <= dateTo)
      .map((v) => ({
        refNo: v.refNo,
        date: v.visitDate,
        worker: v.assignedWorker,
        status: v.status,
        planned: v.items.reduce((s, i) => s + i.plannedUnits, 0),
        loaded: v.items.reduce((s, i) => s + i.actualLoaded, 0),
        expired: v.items.reduce((s, i) => s + i.removedExpired, 0),
      }));
  }, [visits, dateFrom, dateTo]);

  const varianceRows = useMemo(() => {
    return sales
      .filter((s) => s.date >= dateFrom && s.date <= dateTo)
      .filter((s) => {
        if (siteFilter === 'ALL') return true;
        return machMap.get(s.machineId)?.siteId === siteFilter;
      })
      .map((s) => ({
        refNo: s.refNo,
        date: s.date,
        machine: machMap.get(s.machineId)?.machineId ?? s.machineId,
        slot: s.slotCode,
        expected: s.expectedClosing,
        actual: s.actualClosing,
        variance: s.variance,
        status: s.status,
      }));
  }, [sales, machMap, siteFilter, dateFrom, dateTo]);

  const maintenanceRows = useMemo(() => {
    return tickets
      .filter((t) => {
        if (siteFilter === 'ALL') return true;
        return machMap.get(t.machineId)?.siteId === siteFilter;
      })
      .map((t) => ({
        ticketNo: t.ticketNo,
        machine: machMap.get(t.machineId)?.machineId ?? t.machineId,
        fault: t.faultLabel,
        stage: t.stage,
        technician: t.technician,
        downtimeHours: t.downtimeHours,
        partsCost: t.partsCost,
      }));
  }, [tickets, machMap, siteFilter]);

  const commissionRows = useMemo(() => {
    return commissions
      .filter((c) => siteFilter === 'ALL' || c.siteId === siteFilter)
      .map((c) => ({
        refNo: c.refNo,
        site: siteMap.get(c.siteId)?.alias ?? c.siteId,
        period: c.period,
        salesAmount: c.salesAmount,
        rule: c.agreementRuleLabel,
        payable: c.commissionPayable,
        paid: c.paidAmount,
        balance: c.netBalance,
        status: c.status,
      }));
  }, [commissions, siteMap, siteFilter]);

  const stockTotals = useMemo(() => {
    const scopeMachines = machines.filter((m) => m.status !== 'archived' && (siteFilter === 'ALL' || m.siteId === siteFilter));
    const ids = new Set(scopeMachines.map((m) => m.id));
    return getMachineFillSummary(machineSlots.filter((s) => ids.has(s.machineId)));
  }, [machines, machineSlots, siteFilter]);

  const handleExportCsv = () => {
    if (tab === 'sales') exportToCsv('vendotrack-site-sales.csv', siteSalesRows);
    else if (tab === 'refill') exportToCsv('vendotrack-refill-efficiency.csv', refillRows);
    else if (tab === 'variance') exportToCsv('vendotrack-variance-audit.csv', varianceRows);
    else if (tab === 'maintenance') exportToCsv('vendotrack-maintenance.csv', maintenanceRows);
    else exportToCsv('vendotrack-site-commissions.csv', commissionRows);
  };

  const handleExportExcel = () => {
    if (tab === 'sales') exportToExcel('vendotrack-site-sales.xlsx', 'Site Sales', siteSalesRows);
    else if (tab === 'refill') exportToExcel('vendotrack-refill-efficiency.xlsx', 'Refill Visits', refillRows);
    else if (tab === 'variance') exportToExcel('vendotrack-variance-audit.xlsx', 'Variance Audit', varianceRows);
    else if (tab === 'maintenance') exportToExcel('vendotrack-maintenance.xlsx', 'Maintenance', maintenanceRows);
    else exportToExcel('vendotrack-site-commissions.xlsx', 'Commissions', commissionRows);
  };

  return (
    <div className="space-y-4">
      <div className="hidden print-only mb-4 border-b border-[#DBE5E5] pb-3">
        <BrandLogo />
        <p className="mt-1 text-xs text-[#657E7F]">
          {settings.businessName} • Report Period: {dateFrom} to {dateTo} • {settings.printFooterNote}
        </p>
      </div>

      <PageHeader
        title="Reports Centre"
        subtitle="Filtered analytics, exports (CSV / Excel) and printable views computed directly from persisted records."
        actions={
          <div className="flex flex-wrap items-center gap-2 no-print">
            {canExport && (
              <>
                <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                  <Download className="h-3.5 w-3.5" /> CSV
                </Button>
                <Button variant="secondary" size="sm" onClick={handleExportExcel}>
                  <FileSpreadsheet className="h-3.5 w-3.5" /> Excel (.xlsx)
                </Button>
              </>
            )}
            <Button variant="primary" size="sm" onClick={printCurrentView}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
          </div>
        }
      />

      {/* Filters */}
      <Card className="p-3 no-print">
        <div className="flex flex-wrap items-center gap-2">
          <Select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className="w-52">
            <option value="ALL">All Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.alias}</option>
            ))}
          </Select>
          <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="w-40" />
          <span className="text-xs text-[#657E7F]">to</span>
          <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="w-40" />
          <div className="ml-auto text-xs text-[#657E7F] tabular-nums">
            Fleet fill: <strong>{stockTotals.fillPct}%</strong> ({stockTotals.totalFilled}/{stockTotals.totalCapacity})
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 no-print">
        {(
          [
            ['sales', 'Site Performance'],
            ['refill', 'Refill Efficiency'],
            ['variance', 'Stock Variance Audit'],
            ['maintenance', 'Maintenance Downtime'],
            ['commission', 'Site Commissions'],
          ] as [ReportTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
              tab === key
                ? 'bg-[#0B4345] text-[#A3E635]'
                : 'bg-white border border-[#DBE5E5] text-[#415C5D] hover:border-[#167377] dark:bg-[#0B2426] dark:border-[#183E41] dark:text-[#B4CCCC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'sales' && (
        <div className="space-y-4">
          <Card className="p-4 print-card">
            <h3 className="mb-3 text-sm font-bold">Posted Sales Revenue by Site ({sym})</h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={siteSalesRows}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe5e5" />
                  <XAxis dataKey="site" tick={{ fontSize: 10, fill: '#657E7F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#657E7F' }} />
                  <Tooltip formatter={(v: unknown) => [formatCurrency(Number(v), sym), 'Revenue']} />
                  <Bar dataKey="revenue" fill="#0B4345" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="overflow-hidden print-card">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21]">
                  <tr>
                    <th className="px-3.5 py-2.5">Site</th>
                    <th className="px-3.5 py-2.5 text-right">Posted Units</th>
                    <th className="px-3.5 py-2.5 text-right">Posted Revenue</th>
                    <th className="px-3.5 py-2.5 text-right">Abs Variance</th>
                    <th className="px-3.5 py-2.5 text-right">Commission Payable</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                  {siteSalesRows.map((r) => (
                    <tr key={r.site}>
                      <td className="px-3.5 py-2.5 font-semibold">{r.site}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{r.units}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{formatCurrency(r.revenue, sym)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{r.variances}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(r.commission, sym)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'refill' && (
        <Card className="overflow-hidden print-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref No</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Worker</th>
                  <th className="px-3.5 py-2.5 text-right">Planned</th>
                  <th className="px-3.5 py-2.5 text-right">Loaded</th>
                  <th className="px-3.5 py-2.5 text-right">Expired Rem.</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {refillRows.map((r) => (
                  <tr key={r.refNo}>
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{r.refNo}</td>
                    <td className="px-3.5 py-2.5">{r.date}</td>
                    <td className="px-3.5 py-2.5">{r.worker}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{r.planned}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{r.loaded}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{r.expired}</td>
                    <td className="px-3.5 py-2.5">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'variance' && (
        <Card className="overflow-hidden print-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Machine / Slot</th>
                  <th className="px-3.5 py-2.5 text-right">Expected</th>
                  <th className="px-3.5 py-2.5 text-right">Actual</th>
                  <th className="px-3.5 py-2.5 text-right">Variance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {varianceRows.map((r) => (
                  <tr key={r.refNo}>
                    <td className="px-3.5 py-2.5 font-mono font-bold">{r.refNo}</td>
                    <td className="px-3.5 py-2.5">{r.date}</td>
                    <td className="px-3.5 py-2.5 font-mono">{r.machine}:{r.slot}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{r.expected}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{r.actual}</td>
                    <td className={`px-3.5 py-2.5 text-right tabular-nums font-bold ${r.variance !== 0 ? 'text-rose-600' : 'text-[#65A30D]'}`}>
                      {r.variance > 0 ? `+${r.variance}` : r.variance}
                    </td>
                    <td className="px-3.5 py-2.5">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'maintenance' && (
        <Card className="overflow-hidden print-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21]">
                <tr>
                  <th className="px-3.5 py-2.5">Ticket</th>
                  <th className="px-3.5 py-2.5">Machine</th>
                  <th className="px-3.5 py-2.5">Fault</th>
                  <th className="px-3.5 py-2.5">Technician</th>
                  <th className="px-3.5 py-2.5 text-right">Downtime (h)</th>
                  <th className="px-3.5 py-2.5 text-right">Parts Cost</th>
                  <th className="px-3.5 py-2.5">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {maintenanceRows.map((r) => (
                  <tr key={r.ticketNo}>
                    <td className="px-3.5 py-2.5 font-mono font-bold">{r.ticketNo}</td>
                    <td className="px-3.5 py-2.5 font-mono">{r.machine}</td>
                    <td className="px-3.5 py-2.5">{r.fault}</td>
                    <td className="px-3.5 py-2.5">{r.technician}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{r.downtimeHours}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(r.partsCost, sym)}</td>
                    <td className="px-3.5 py-2.5">{r.stage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'commission' && (
        <Card className="overflow-hidden print-card">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref</th>
                  <th className="px-3.5 py-2.5">Site</th>
                  <th className="px-3.5 py-2.5">Period</th>
                  <th className="px-3.5 py-2.5 text-right">Sales</th>
                  <th className="px-3.5 py-2.5 text-right">Payable</th>
                  <th className="px-3.5 py-2.5 text-right">Paid</th>
                  <th className="px-3.5 py-2.5 text-right">Balance</th>
                  <th className="px-3.5 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {commissionRows.map((r) => (
                  <tr key={r.refNo}>
                    <td className="px-3.5 py-2.5 font-mono font-bold">{r.refNo}</td>
                    <td className="px-3.5 py-2.5 font-semibold">{r.site}</td>
                    <td className="px-3.5 py-2.5 font-mono">{r.period}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(r.salesAmount, sym)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{formatCurrency(r.payable, sym)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums">{formatCurrency(r.paid, sym)}</td>
                    <td className="px-3.5 py-2.5 text-right tabular-nums font-bold">{formatCurrency(r.balance, sym)}</td>
                    <td className="px-3.5 py-2.5">{r.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
