import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Columns3, List, Plus, Search, Wrench } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { formatDateTime, slugStatus } from '../domain/formatters';
import type { TicketSeverity, TicketStage } from '../domain/types';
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

const STAGES: TicketStage[] = ['reported', 'diagnosed', 'scheduled', 'in_progress', 'resolved', 'closed'];

export const MaintenancePage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { activeRole, tickets, machines, sites, settings, createTicket } = useVendoStore();
  const canCreate = hasPermission(activeRole, 'tickets.create');

  const [view, setView] = useState<'table' | 'kanban'>('kanban');
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(params.get('new') === '1');

  const [form, setForm] = useState({
    machineId: params.get('machine') ?? machines[0]?.id ?? '',
    faultLabel: settings.dictionaries.faultLabels[0] ?? 'Coil Jam / Stuck Spiral',
    severity: 'high' as TicketSeverity,
    markOutOfService: true,
    technician: settings.dictionaries.technicians[0] ?? 'Senthil Nathan P.',
    scheduledTime: '',
    completionNote: '',
  });

  const machMap = useMemo(() => new Map(machines.map((m) => [m.id, m])), [machines]);
  const siteMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (stageFilter !== 'ALL' && t.stage !== stageFilter) return false;
      const m = machMap.get(t.machineId);
      if (q && !`${t.ticketNo} ${t.faultLabel} ${t.technician} ${m?.machineId ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [tickets, stageFilter, query, machMap]);

  const handleCreate = () => {
    const res = createTicket({
      machineId: form.machineId,
      faultLabel: form.faultLabel,
      severity: form.severity,
      markOutOfService: form.markOutOfService,
      technician: form.technician,
      scheduledTime: form.scheduledTime || undefined,
      completionNote: form.completionNote,
    });
    if (!res.ok) {
      toastError('Could not create ticket', res.error);
      return;
    }
    toastSuccess(
      'Maintenance ticket opened',
      form.markOutOfService ? 'Machine marked out of service (maintenance).' : 'Ticket queued.',
    );
    setModalOpen(false);
    if (res.id) navigate(`/maintenance/${res.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Maintenance Tickets"
        subtitle="Mark machines out of service, schedule repairs, track parts & downtime, and reopen resolved faults."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[#C2D2D2] bg-white p-0.5 dark:border-[#235458] dark:bg-[#0E2D30]">
              <button
                type="button"
                onClick={() => setView('kanban')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'kanban' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <Columns3 className="h-3.5 w-3.5" /> Kanban
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'table' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            {canCreate && (
              <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Log Fault Ticket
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
              placeholder="Search ticket no, machine ID, fault, technician..."
              className="pl-8"
            />
          </div>
          <Select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} className="w-40">
            <option value="ALL">All Stages</option>
            {STAGES.map((st) => (
              <option key={st} value={st}>{slugStatus(st)}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Wrench className="h-5 w-5" />}
          title="No tickets match"
          description="Clear filters or log a new fault ticket."
        />
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {STAGES.map((stage) => {
            const list = filtered.filter((t) => t.stage === stage);
            return (
              <div key={stage} className="rounded-xl border border-[#DBE5E5] bg-[#F7FAFA] p-2 dark:border-[#183E41] dark:bg-[#091F21]">
                <div className="mb-2 flex items-center justify-between px-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#415C5D] dark:text-[#B4CCCC]">
                    {slugStatus(stage)}
                  </span>
                  <span className="rounded-full bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#0B4345] dark:bg-[#0E2D30] dark:text-[#A3E635]">
                    {list.length}
                  </span>
                </div>
                <div className="space-y-2">
                  {list.map((t) => {
                    const m = machMap.get(t.machineId);
                    return (
                      <Card key={t.id} className="p-2.5" onClick={() => navigate(`/maintenance/${t.id}`)}>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-bold text-[#0B4345] dark:text-[#A3E635]">{t.ticketNo}</span>
                          <StatusBadge status={t.severity} className="px-1.5 py-0 text-[9px]" />
                        </div>
                        <div className="mt-1 text-xs font-semibold">{t.faultLabel}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#657E7F]">{m?.machineId}</div>
                        <div className="mt-1 flex items-center justify-between text-[10px] text-[#657E7F]">
                          <span className="truncate">{t.technician}</span>
                          {t.markOutOfService && <span className="font-bold text-rose-600">OOS</span>}
                        </div>
                      </Card>
                    );
                  })}
                  {list.length === 0 && <div className="py-5 text-center text-[11px] text-[#657E7F]">—</div>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Ticket No</th>
                  <th className="px-3.5 py-2.5">Machine / Site</th>
                  <th className="px-3.5 py-2.5">Fault Label</th>
                  <th className="px-3.5 py-2.5">Reported Time</th>
                  <th className="px-3.5 py-2.5 text-right">Downtime</th>
                  <th className="px-3.5 py-2.5">Technician</th>
                  <th className="px-3.5 py-2.5">Parts Used</th>
                  <th className="px-3.5 py-2.5">Stage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((t) => {
                  const m = machMap.get(t.machineId);
                  const s = m ? siteMap.get(m.siteId) : null;
                  return (
                    <tr
                      key={t.id}
                      onClick={() => navigate(`/maintenance/${t.id}`)}
                      className="cursor-pointer hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]"
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{t.ticketNo}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-mono font-semibold">{m?.machineId ?? t.machineId}</div>
                        <div className="text-[11px] text-[#657E7F]">{s?.alias ?? '—'}</div>
                      </td>
                      <td className="px-3.5 py-2.5">
                        {t.faultLabel}
                        {t.markOutOfService && (
                          <span className="ml-1.5 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">OOS</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[#657E7F]">{formatDateTime(t.reportedTime)}</td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums">{t.downtimeHours}h</td>
                      <td className="px-3.5 py-2.5">{t.technician}</td>
                      <td className="px-3.5 py-2.5 text-[#657E7F]">{t.partsUsed.length} item(s)</td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={t.stage} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        title="Log Maintenance Fault Ticket"
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleCreate}>Create Ticket</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Machine" required>
              <Select value={form.machineId} onChange={(e) => setForm({ ...form, machineId: e.target.value })}>
                {machines.filter((m) => m.status !== 'archived').map((m) => (
                  <option key={m.id} value={m.id}>{m.machineId} ({siteMap.get(m.siteId)?.alias ?? ''})</option>
                ))}
              </Select>
            </Field>
            <Field label="Fault Label" required>
              <Select value={form.faultLabel} onChange={(e) => setForm({ ...form, faultLabel: e.target.value })}>
                {settings.dictionaries.faultLabels.map((fl) => (
                  <option key={fl} value={fl}>{fl}</option>
                ))}
              </Select>
            </Field>
            <Field label="Severity">
              <Select value={form.severity} onChange={(e) => setForm({ ...form, severity: e.target.value as TicketSeverity })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </Select>
            </Field>
            <Field label="Assigned Technician">
              <Select value={form.technician} onChange={(e) => setForm({ ...form, technician: e.target.value })}>
                {settings.dictionaries.technicians.map((tech) => (
                  <option key={tech} value={tech}>{tech}</option>
                ))}
              </Select>
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
            <input
              type="checkbox"
              checked={form.markOutOfService}
              onChange={(e) => setForm({ ...form, markOutOfService: e.target.checked })}
              className="h-4 w-4 accent-rose-600"
            />
            Mark machine Out of Service (switches machine status to Maintenance automatically)
          </label>
          <Field label="Initial Notes / Symptoms">
            <Textarea rows={2} value={form.completionNote} onChange={(e) => setForm({ ...form, completionNote: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
