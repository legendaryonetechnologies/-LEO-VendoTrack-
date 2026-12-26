import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  FileSpreadsheet,
  Grid3X3,
  Plus,
  Server,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
} from 'recharts';
import { useVendoStore } from '../store/useVendoStore';
import {
  buildSalesMetrics,
  getMachineFillSummary,
  isSlotLowStock,
  roundCurrency,
} from '../domain/rules';
import { formatCurrency, formatDate } from '../domain/formatters';
import { hasPermission } from '../domain/permissions';
import { Button, Card, PageHeader, Select, StatusBadge } from '../components/ui/Primitives';
import { cn } from '../lib/utils';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    activeRole,
    sites,
    machines,
    machineSlots,
    visits,
    sales,
    tickets,
    commissions,
    activities,
    settings,
  } = useVendoStore();

  const [siteFilter, setSiteFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const siteMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  const activeFleet = useMemo(
    () => machines.filter((m) => m.status !== 'archived'),
    [machines],
  );

  const filteredMachines = useMemo(() => {
    return activeFleet.filter((m) => {
      if (siteFilter !== 'ALL' && m.siteId !== siteFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      return true;
    });
  }, [activeFleet, siteFilter, statusFilter]);

  const filteredMachineIds = useMemo(
    () => new Set(filteredMachines.map((m) => m.id)),
    [filteredMachines],
  );

  const kpis = useMemo(() => {
    const scopeMachines = siteFilter === 'ALL' ? activeFleet : activeFleet.filter((m) => m.siteId === siteFilter);
    const scopeIds = new Set(scopeMachines.map((m) => m.id));
    const operational = scopeMachines.filter((m) => m.status === 'active' || m.status === 'low_stock').length;
    const availPct = scopeMachines.length > 0 ? Math.round((operational / scopeMachines.length) * 100) : 0;

    const scopeSlots = machineSlots.filter((sl) => scopeIds.has(sl.machineId));
    const lowSlots = scopeSlots.filter((sl) => isSlotLowStock(sl, settings.lowStockThresholdPct)).length;
    const emptySlots = scopeSlots.filter((sl) => sl.active && sl.productId && sl.filledCount === 0).length;

    const openVisits = visits.filter((v) => v.status === 'planned' || v.status === 'in_progress').length;
    const doneVisits = visits.filter((v) => v.status === 'completed').length;

    const scopeSales = sales.filter((s) => scopeIds.has(s.machineId));
    const salesMetrics = buildSalesMetrics(scopeSales);

    const openTickets = tickets.filter(
      (t) => scopeIds.has(t.machineId) && t.stage !== 'resolved' && t.stage !== 'closed',
    );
    const oosTickets = openTickets.filter((t) => t.markOutOfService).length;

    const scopeComm = commissions.filter(
      (c) => (siteFilter === 'ALL' || c.siteId === siteFilter) && c.status !== 'reversed',
    );
    const commPayable = roundCurrency(scopeComm.reduce((s, c) => s + c.commissionPayable, 0));
    const commBalance = roundCurrency(scopeComm.reduce((s, c) => s + Math.max(0, c.netBalance), 0));

    return {
      totalMachines: scopeMachines.length,
      operational,
      availPct,
      lowSlots,
      emptySlots,
      openVisits,
      doneVisits,
      salesMetrics,
      openTicketCount: openTickets.length,
      oosTickets,
      commPayable,
      commBalance,
    };
  }, [activeFleet, machineSlots, visits, sales, tickets, commissions, siteFilter, settings.lowStockThresholdPct]);

  const salesTrendData = useMemo(() => {
    const byDate = new Map<string, { date: string; revenue: number; units: number }>();
    sales
      .filter((s) => s.status === 'posted' && (siteFilter === 'ALL' || filteredMachineIds.has(s.machineId)))
      .forEach((s) => {
        const cur = byDate.get(s.date) ?? { date: s.date, revenue: 0, units: 0 };
        cur.revenue = roundCurrency(cur.revenue + s.grossAmount);
        cur.units += s.recordedSalesUnits;
        byDate.set(s.date, cur);
      });
    return [...byDate.values()]
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-12)
      .map((d) => ({ ...d, label: formatDate(d.date, 'dd MMM') }));
  }, [sales, siteFilter, filteredMachineIds]);

  const machineFillChart = useMemo(() => {
    return filteredMachines.slice(0, 10).map((m) => {
      const mSlots = machineSlots.filter((s) => s.machineId === m.id);
      const sum = getMachineFillSummary(mSlots);
      return {
        id: m.id,
        name: m.machineId.replace('VM-', ''),
        fillPct: sum.fillPct,
        status: m.status,
      };
    });
  }, [filteredMachines, machineSlots]);

  const upcomingVisits = useMemo(
    () =>
      visits
        .filter((v) => v.status === 'planned' || v.status === 'in_progress' || v.status === 'draft')
        .sort((a, b) => a.visitDate.localeCompare(b.visitDate))
        .slice(0, 5),
    [visits],
  );

  const sym = settings.currencySymbol;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Operations Command & Machine Map"
        subtitle="Live derived view of vending placement, slot fill health, refill routes, manual sales counters, service and site commissions."
        badge={
          <span className="inline-flex items-center gap-1 rounded-full bg-[#ECFCCB] border border-[#BEF264] px-2.5 py-0.5 text-[11px] font-semibold text-[#3F6212] dark:bg-[#A3E635]/15 dark:text-[#BEF264] dark:border-[#A3E635]/30">
            <span className="h-1.5 w-1.5 rounded-full bg-[#65A30D] dark:bg-[#A3E635]" />
            Demo Data (No Live IoT)
          </span>
        }
        actions={
          <>
            {hasPermission(activeRole, 'visits.execute') && (
              <Button variant="accent" size="sm" onClick={() => navigate('/visits?new=1')}>
                <Plus className="h-3.5 w-3.5" /> New Refill Visit
              </Button>
            )}
            {hasPermission(activeRole, 'sales.record') && (
              <Button variant="primary" size="sm" onClick={() => navigate('/sales?new=1')}>
                <Calculator className="h-3.5 w-3.5" /> Record Sales
              </Button>
            )}
            {hasPermission(activeRole, 'tickets.create') && (
              <Button variant="secondary" size="sm" onClick={() => navigate('/maintenance?new=1')}>
                <Wrench className="h-3.5 w-3.5" /> Log Fault
              </Button>
            )}
          </>
        }
      />

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Card className="p-3.5" onClick={() => navigate('/machines')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Availability</span>
            <Server className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {kpis.availPct}%
          </div>
          <div className="mt-0.5 text-[11px] text-[#415C5D] dark:text-[#B4CCCC]">
            {kpis.operational}/{kpis.totalMachines} operational
          </div>
        </Card>

        <Card className="p-3.5" onClick={() => navigate('/slots')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Low-Stock Slots</span>
            <AlertTriangle className={cn('h-4 w-4', kpis.lowSlots > 0 ? 'text-amber-500' : 'text-[#65A30D]')} />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {kpis.lowSlots}
          </div>
          <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-300">
            {kpis.emptySlots} empty slot{kpis.emptySlots === 1 ? '' : 's'}
          </div>
        </Card>

        <Card className="p-3.5" onClick={() => navigate('/visits')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Refill Visits</span>
            <Truck className="h-4 w-4 text-[#167377] dark:text-[#A3E635]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {kpis.openVisits}
          </div>
          <div className="mt-0.5 text-[11px] text-[#415C5D] dark:text-[#B4CCCC]">
            open • {kpis.doneVisits} completed
          </div>
        </Card>

        <Card className="p-3.5" onClick={() => navigate('/sales')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Recorded Sales</span>
            <Calculator className="h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" />
          </div>
          <div className="mt-2 text-xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {formatCurrency(kpis.salesMetrics.totalRevenue, sym)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#415C5D] dark:text-[#B4CCCC]">
            {kpis.salesMetrics.totalUnits.toLocaleString('en-IN')} units • {kpis.salesMetrics.pendingReviewCount} review
          </div>
        </Card>

        <Card className="p-3.5" onClick={() => navigate('/maintenance')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Service Tickets</span>
            <Wrench className={cn('h-4 w-4', kpis.oosTickets > 0 ? 'text-rose-500' : 'text-[#167377]')} />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {kpis.openTicketCount}
          </div>
          <div className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-300">
            {kpis.oosTickets} out of service
          </div>
        </Card>

        <Card className="p-3.5" onClick={() => navigate('/accounts')}>
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#657E7F] dark:text-[#7FA0A1]">Site Commission</span>
            <FileSpreadsheet className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />
          </div>
          <div className="mt-2 text-xl font-bold tabular-nums text-[#0B2425] dark:text-[#EEF7F7]">
            {formatCurrency(kpis.commPayable, sym)}
          </div>
          <div className="mt-0.5 text-[11px] text-[#415C5D] dark:text-[#B4CCCC]">
            {formatCurrency(kpis.commBalance, sym)} balance due
          </div>
        </Card>
      </div>

      {/* Primary Section: Interactive Machine Tile Map */}
      <Card className="p-4">
        <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
              <Grid3X3 className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />
              Machine Tile Map ({filteredMachines.length})
            </h2>
            <p className="text-[11px] text-[#657E7F] dark:text-[#7FA0A1]">
              Click any machine tile to open its slot-level planner, refill history, sales ledger and service tickets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              value={siteFilter}
              onChange={(e) => setSiteFilter(e.target.value)}
              className="h-8 w-44 text-xs"
              aria-label="Filter by site"
            >
              <option value="ALL">All Sites ({sites.length})</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.alias}
                </option>
              ))}
            </Select>
            <Select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="Filter by machine status"
            >
              <option value="ALL">All Statuses</option>
              <option value="active">Active</option>
              <option value="low_stock">Low Stock</option>
              <option value="maintenance">Maintenance</option>
              <option value="inactive">Inactive</option>
            </Select>
          </div>
        </div>

        {filteredMachines.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#C2D2D2] py-10 text-center text-xs text-[#657E7F]">
            No machines match the selected site or status filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredMachines.map((m) => {
              const site = siteMap.get(m.siteId);
              const mSlots = machineSlots.filter((s) => s.machineId === m.id);
              const fill = getMachineFillSummary(mSlots);
              const lowCount = mSlots.filter((sl) => isSlotLowStock(sl, settings.lowStockThresholdPct)).length;
              const openTicket = tickets.find(
                (t) => t.machineId === m.id && t.stage !== 'resolved' && t.stage !== 'closed',
              );
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => navigate(`/machines/${m.id}`)}
                  className={cn(
                    'group flex flex-col justify-between rounded-xl border p-3 text-left transition-all cursor-pointer',
                    m.status === 'maintenance'
                      ? 'border-rose-300 bg-rose-50/50 hover:border-rose-500 dark:border-rose-500/40 dark:bg-rose-500/10'
                      : m.status === 'low_stock'
                        ? 'border-amber-300 bg-amber-50/40 hover:border-amber-500 dark:border-amber-500/40 dark:bg-amber-500/10'
                        : m.status === 'inactive'
                          ? 'border-slate-200 bg-slate-50 opacity-80 dark:border-slate-700 dark:bg-slate-800/40'
                          : 'border-[#DBE5E5] bg-[#F7FAFA] hover:border-[#0B4345] hover:bg-white dark:border-[#183E41] dark:bg-[#0E2D30] dark:hover:border-[#A3E635]/60',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-[#0B4345] dark:text-[#A3E635]">
                          {m.machineId}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                        {site?.alias ?? 'Unassigned Site'}
                      </div>
                      <div className="truncate text-[10px] text-[#657E7F] dark:text-[#7FA0A1]">
                        {m.modelLabel} • {m.slotCount} slots
                      </div>
                    </div>
                    <StatusBadge status={m.status} />
                  </div>

                  <div className="mt-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-semibold tabular-nums">
                      <span className="text-[#415C5D] dark:text-[#B4CCCC]">
                        Stock: {fill.totalFilled}/{fill.totalCapacity}
                      </span>
                      <span className="text-[#0B2425] dark:text-[#EEF7F7]">{fill.fillPct}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#DBE5E5] dark:bg-[#183E41]">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          m.status === 'maintenance'
                            ? 'bg-rose-500'
                            : fill.fillPct < 45
                              ? 'bg-amber-500'
                              : 'bg-[#0B4345] dark:bg-[#A3E635]',
                        )}
                        style={{ width: `${Math.min(100, fill.fillPct)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[10px] text-[#657E7F] dark:text-[#7FA0A1]">
                    <span>
                      {lowCount > 0 ? (
                        <strong className="text-amber-700 dark:text-amber-300">{lowCount} low slot{lowCount > 1 ? 's' : ''}</strong>
                      ) : (
                        <span className="text-[#65A30D] dark:text-[#BEF264] font-medium">Stock healthy</span>
                      )}
                    </span>
                    <span className="truncate max-w-[130px]">
                      {openTicket ? `Fault: ${openTicket.ticketNo}` : `Refill: ${formatDate(m.lastRefillDate, 'dd MMM')}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
                Posted Sales Revenue Trend
              </h3>
              <p className="text-[11px] text-[#657E7F]">Aggregated strictly from posted manual counter records</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/reports')}>
              Reports <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="h-56 w-full">
            {salesTrendData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-[#657E7F]">
                No posted sales for current filter.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={salesTrendData}>
                  <defs>
                    <linearGradient id="vtTealFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0B4345" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#A3E635" stopOpacity={0.05} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#dbe5e5" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#657E7F' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#657E7F' }} />
                  <Tooltip
                    formatter={(value: unknown) => [formatCurrency(Number(value), sym), 'Revenue']}
                    contentStyle={{ borderRadius: 10, borderColor: '#c2d2d2', fontSize: 12 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#0B4345"
                    strokeWidth={2.2}
                    fill="url(#vtTealFill)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
                Slot Fill Ratio by Machine (%)
              </h3>
              <p className="text-[11px] text-[#657E7F]">Click a bar to open that machine’s slot planner</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => navigate('/slots')}>
              Slot Planner <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={machineFillChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbe5e5" />
                <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#657E7F' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#657E7F' }} />
                <Tooltip
                  formatter={(value: unknown) => [`${value}%`, 'Fill Ratio']}
                  contentStyle={{ borderRadius: 10, borderColor: '#c2d2d2', fontSize: 12 }}
                />
                <Bar
                  dataKey="fillPct"
                  radius={[6, 6, 0, 0]}
                  cursor="pointer"
                  onClick={(data) => {
                    if (data && data.id) navigate(`/machines/${data.id}`);
                  }}
                >
                  {machineFillChart.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.status === 'maintenance'
                          ? '#e11d48'
                          : entry.fillPct < 45
                            ? '#f59e0b'
                            : '#0B4345'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Bottom Row: Upcoming Refills + Recent Activity */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
              <Truck className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />
              Refill Schedule & Active Runs
            </h3>
            <Button variant="ghost" size="sm" onClick={() => navigate('/visits')}>
              View All
            </Button>
          </div>
          {upcomingVisits.length === 0 ? (
            <div className="py-6 text-center text-xs text-[#657E7F]">
              <CheckCircle2 className="mx-auto mb-1 h-5 w-5 text-[#65A30D]" />
              All scheduled refills are completed.
            </div>
          ) : (
            <div className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
              {upcomingVisits.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => navigate(`/visits/${v.id}`)}
                  className="flex w-full items-center justify-between gap-2 py-2.5 text-left hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30] px-1.5 rounded-lg transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#0B4345] dark:text-[#A3E635]">
                        {v.refNo}
                      </span>
                      <span className="truncate text-xs font-medium text-[#0B2425] dark:text-[#EEF7F7]">
                        {v.assignedWorker}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#657E7F]">
                      {formatDate(v.visitDate)} at {v.scheduledTime} • {v.items.length} slot item{v.items.length > 1 ? 's' : ''}
                    </div>
                  </div>
                  <StatusBadge status={v.status} />
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">
              <Activity className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />
              Recent Activity Ledger
            </h3>
            <Button variant="ghost" size="sm" onClick={() => navigate('/settings?tab=activity')}>
              Audit Log
            </Button>
          </div>
          <div className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
            {activities.slice(0, 6).map((a) => (
              <div key={a.id} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                    {a.module}: <span className="font-mono text-[11px] text-[#0B4345] dark:text-[#A3E635]">{a.entityRef}</span>
                  </span>
                  <span className="text-[10px] text-[#657E7F] whitespace-nowrap">
                    {formatDate(a.timestamp, 'dd MMM, HH:mm')}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-[#415C5D] dark:text-[#B4CCCC]">{a.summary}</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
};
