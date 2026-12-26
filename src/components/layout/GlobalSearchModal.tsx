import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Calculator,
  Grid3X3,
  Package,
  Route,
  Search,
  Server,
  Wrench,
  FileSpreadsheet,
  X,
} from 'lucide-react';
import { useVendoStore } from '../../store/useVendoStore';

interface SearchResult {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  to: string;
  icon: React.ReactNode;
}

export const GlobalSearchModal: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const { sites, machines, products, routes, visits, sales, tickets, commissions } = useVendoStore();

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<SearchResult[]>(() => {
    const q = query.trim().toLowerCase();
    const list: SearchResult[] = [];
    const siteMap = new Map(sites.map((s) => [s.id, s]));
    const machMap = new Map(machines.map((m) => [m.id, m]));

    for (const s of sites) {
      if (!q || `${s.code} ${s.alias} ${s.city} ${s.locationContact} ${s.addressLabel}`.toLowerCase().includes(q)) {
        list.push({
          id: s.id,
          group: 'Sites',
          title: `${s.alias} (${s.code})`,
          subtitle: `${s.addressLabel} • ${s.city}`,
          to: `/sites?selected=${s.id}`,
          icon: <Building2 className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const m of machines) {
      const site = siteMap.get(m.siteId);
      if (!q || `${m.machineId} ${m.modelLabel} ${m.serialNo} ${site?.alias ?? ''}`.toLowerCase().includes(q)) {
        list.push({
          id: m.id,
          group: 'Machines',
          title: m.machineId,
          subtitle: `${site?.alias ?? 'Unassigned'} • ${m.modelLabel} • ${m.status.replace('_', ' ')}`,
          to: `/machines/${m.id}`,
          icon: <Server className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const p of products) {
      if (!q || `${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q)) {
        list.push({
          id: p.id,
          group: 'Products',
          title: `${p.name} (${p.sku})`,
          subtitle: `${p.category} • WH Available: ${p.warehouseAvailable}`,
          to: `/catalog?q=${encodeURIComponent(p.sku)}`,
          icon: <Package className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const r of routes) {
      if (!q || `${r.code} ${r.name} ${r.assignedWorker}`.toLowerCase().includes(q)) {
        list.push({
          id: r.id,
          group: 'Routes',
          title: `${r.name} (${r.code})`,
          subtitle: `Worker: ${r.assignedWorker} • ${r.machineIds.length} machines`,
          to: `/routes`,
          icon: <Route className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const v of visits) {
      if (!q || `${v.refNo} ${v.assignedWorker} ${v.visitDate} ${v.status}`.toLowerCase().includes(q)) {
        list.push({
          id: v.id,
          group: 'Refill Visits',
          title: `${v.refNo} — ${v.assignedWorker}`,
          subtitle: `${v.visitDate} • ${v.status.replace('_', ' ')} • ${v.items.length} slots`,
          to: `/visits/${v.id}`,
          icon: <Grid3X3 className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const sa of sales) {
      const m = machMap.get(sa.machineId);
      if (!q || `${sa.refNo} ${m?.machineId ?? ''} ${sa.slotCode} ${sa.date}`.toLowerCase().includes(q)) {
        list.push({
          id: sa.id,
          group: 'Sales & Reconciliation',
          title: `${sa.refNo} — ${m?.machineId ?? ''} Slot ${sa.slotCode}`,
          subtitle: `${sa.date} • ${sa.recordedSalesUnits} units • ${sa.status.replace('_', ' ')}`,
          to: `/sales?q=${encodeURIComponent(sa.refNo)}`,
          icon: <Calculator className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const t of tickets) {
      const m = machMap.get(t.machineId);
      if (!q || `${t.ticketNo} ${t.faultLabel} ${t.technician} ${m?.machineId ?? ''}`.toLowerCase().includes(q)) {
        list.push({
          id: t.id,
          group: 'Maintenance Tickets',
          title: `${t.ticketNo} — ${t.faultLabel}`,
          subtitle: `${m?.machineId ?? ''} • ${t.technician} • ${t.stage.replace('_', ' ')}`,
          to: `/maintenance/${t.id}`,
          icon: <Wrench className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }
    for (const c of commissions) {
      const s = siteMap.get(c.siteId);
      if (!q || `${c.refNo} ${c.period} ${s?.alias ?? ''}`.toLowerCase().includes(q)) {
        list.push({
          id: c.id,
          group: 'Site Commissions',
          title: `${c.refNo} — ${s?.alias ?? ''} (${c.period})`,
          subtitle: `${c.agreementRuleLabel} • ${c.status}`,
          to: `/accounts?q=${encodeURIComponent(c.refNo)}`,
          icon: <FileSpreadsheet className="h-4 w-4 text-[#0B4345] dark:text-[#A3E635]" />,
        });
      }
    }

    return list.slice(0, q ? 24 : 12);
  }, [query, sites, machines, products, routes, visits, sales, tickets, commissions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#052224]/55 px-3 pt-16 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#C2D2D2] bg-white shadow-2xl dark:border-[#235458] dark:bg-[#0B2426]">
        <div className="flex items-center gap-2.5 border-b border-[#DBE5E5] px-4 py-3 dark:border-[#183E41]">
          <Search className="h-4 w-4 text-[#657E7F]" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search machines, sites, SKUs, routes, visits, sales refs, tickets..."
            className="flex-1 bg-transparent text-sm text-[#0B2425] placeholder:text-[#657E7F] focus:outline-none dark:text-[#EEF7F7]"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-[#657E7F] hover:bg-[#EEF7F7] cursor-pointer dark:hover:bg-[#143D41]"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#657E7F]">
              No matching records found for “{query}”.
            </div>
          ) : (
            <div className="space-y-1">
              {results.map((r) => (
                <button
                  key={`${r.group}_${r.id}`}
                  type="button"
                  onClick={() => {
                    navigate(r.to);
                    onClose();
                  }}
                  className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-[#EEF7F7] dark:hover:bg-[#143D41] cursor-pointer"
                >
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F3F6F6] dark:bg-[#0E2D30]">
                    {r.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                      {r.title}
                    </div>
                    <div className="truncate text-[11px] text-[#657E7F] dark:text-[#7FA0A1]">
                      {r.subtitle}
                    </div>
                  </div>
                  <span className="shrink-0 rounded-md bg-[#F3F6F6] px-2 py-0.5 text-[10px] font-semibold text-[#415C5D] dark:bg-[#183E41] dark:text-[#B4CCCC]">
                    {r.group}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-[#DBE5E5] bg-[#F7FAFA] px-4 py-2 text-[11px] text-[#657E7F] dark:border-[#183E41] dark:bg-[#091F21]">
          <span>Click any result to jump straight to the record</span>
          <span className="font-mono">ESC to close</span>
        </div>
      </div>
    </div>
  );
};
