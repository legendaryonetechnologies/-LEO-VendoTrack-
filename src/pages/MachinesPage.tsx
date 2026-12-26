import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Grid3X3, List, Plus, Search, Server } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { getMachineFillSummary } from '../domain/rules';
import { createNextRef, formatDate } from '../domain/formatters';
import { toastSuccess } from '../store/useToastStore';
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

export const MachinesPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { activeRole, sites, machines, slotTemplates, machineSlots, settings, createMachine } = useVendoStore();
  const canManage = hasPermission(activeRole, 'machines.manage');

  const [view, setView] = useState<'tiles' | 'table'>('tiles');
  const [query, setQuery] = useState('');
  const [siteFilter, setSiteFilter] = useState(params.get('site') ?? 'ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    machineId: createNextRef('VM-CHN', machines.map((m) => m.machineId)),
    siteId: sites[0]?.id ?? '',
    modelLabel: settings.dictionaries.modelLabels[0] ?? 'VT-Combo 4x5 DualZone',
    serialNo: `SN-VT26-${Math.floor(1100 + Math.random() * 800)}`,
    slotTemplateId: slotTemplates[0]?.id ?? '',
    installDate: new Date().toISOString().slice(0, 10),
    commissionTerms: '',
    notes: '',
  });
  const [formError, setFormError] = useState('');

  const siteMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return machines.filter((m) => {
      if (siteFilter !== 'ALL' && m.siteId !== siteFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      const site = siteMap.get(m.siteId);
      if (q && !`${m.machineId} ${m.modelLabel} ${m.serialNo} ${site?.alias ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [machines, siteFilter, statusFilter, query, siteMap]);

  const openCreate = () => {
    setForm({
      machineId: createNextRef('VM-CHN', machines.map((m) => m.machineId)),
      siteId: sites.find((s) => s.status === 'active')?.id ?? sites[0]?.id ?? '',
      modelLabel: settings.dictionaries.modelLabels[0] ?? 'VT-Combo 4x5 DualZone',
      serialNo: `SN-VT26-${Math.floor(1100 + Math.random() * 800)}`,
      slotTemplateId: slotTemplates[0]?.id ?? '',
      installDate: new Date().toISOString().slice(0, 10),
      commissionTerms: '',
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createMachine({
      machineId: form.machineId,
      siteId: form.siteId,
      modelLabel: form.modelLabel,
      serialNo: form.serialNo,
      slotTemplateId: form.slotTemplateId,
      installDate: form.installDate,
      status: 'active',
      commissionTerms: form.commissionTerms || siteMap.get(form.siteId)?.commissionTerms || '',
      notes: form.notes,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to register machine.');
      return;
    }
    toastSuccess('Machine registered', `${form.machineId} created with template slots.`);
    setModalOpen(false);
    if (res.id) navigate(`/machines/${res.id}`);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Machine Registry"
        subtitle="Machine profiles by site with slot template revisions (demonstration data — no live IoT connection)."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-[#C2D2D2] bg-white p-0.5 dark:border-[#235458] dark:bg-[#0E2D30]">
              <button
                type="button"
                onClick={() => setView('tiles')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'tiles' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <Grid3X3 className="h-3.5 w-3.5" /> Tiles
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium cursor-pointer ${view === 'table' ? 'bg-[#0B4345] text-[#A3E635]' : 'text-[#415C5D] dark:text-[#B4CCCC]'}`}
              >
                <List className="h-3.5 w-3.5" /> Table
              </button>
            </div>
            {canManage && (
              <Button variant="primary" size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> Register Machine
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
              placeholder="Search machine ID, serial, model or site..."
              className="pl-8"
            />
          </div>
          <Select value={siteFilter} onChange={(e) => setSiteFilter(e.target.value)} className="w-48">
            <option value="ALL">All Sites</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.alias}</option>
            ))}
          </Select>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="ALL">All Statuses</option>
            <option value="active">Active</option>
            <option value="low_stock">Low Stock</option>
            <option value="maintenance">Maintenance</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Server className="h-5 w-5" />}
          title="No machines found"
          description="Adjust your filters or register a new machine at a placement site."
        />
      ) : view === 'tiles' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((m) => {
            const site = siteMap.get(m.siteId);
            const sum = getMachineFillSummary(machineSlots.filter((s) => s.machineId === m.id));
            return (
              <Card key={m.id} className="p-4" onClick={() => navigate(`/machines/${m.id}`)}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-sm font-extrabold text-[#0B4345] dark:text-[#A3E635]">
                      {m.machineId}
                    </div>
                    <div className="text-xs font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                      {site?.alias ?? 'Unassigned'}
                    </div>
                    <div className="text-[11px] text-[#657E7F]">{m.modelLabel}</div>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] font-semibold tabular-nums mb-1">
                    <span className="text-[#657E7F]">Fill {sum.totalFilled}/{sum.totalCapacity}</span>
                    <span>{sum.fillPct}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-[#DBE5E5] overflow-hidden dark:bg-[#183E41]">
                    <div
                      className="h-full rounded-full bg-[#0B4345] dark:bg-[#A3E635]"
                      style={{ width: `${sum.fillPct}%` }}
                    />
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-[11px] text-[#657E7F]">
                  <span>{m.slotCount} slots (Rev {m.templateRevision})</span>
                  <span>Installed {formatDate(m.installDate, 'MMM yyyy')}</span>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Machine ID</th>
                  <th className="px-3.5 py-2.5">Site Alias</th>
                  <th className="px-3.5 py-2.5">Model Label</th>
                  <th className="px-3.5 py-2.5">Slots</th>
                  <th className="px-3.5 py-2.5">Fill Ratio</th>
                  <th className="px-3.5 py-2.5">Install Date</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Last Refill</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((m) => {
                  const site = siteMap.get(m.siteId);
                  const sum = getMachineFillSummary(machineSlots.filter((s) => s.machineId === m.id));
                  return (
                    <tr
                      key={m.id}
                      onClick={() => navigate(`/machines/${m.id}`)}
                      className="cursor-pointer hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]"
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{m.machineId}</td>
                      <td className="px-3.5 py-2.5 font-medium">{site?.alias ?? '—'}</td>
                      <td className="px-3.5 py-2.5 text-[#415C5D] dark:text-[#B4CCCC]">{m.modelLabel}</td>
                      <td className="px-3.5 py-2.5 tabular-nums">{m.slotCount} (Rev {m.templateRevision})</td>
                      <td className="px-3.5 py-2.5 tabular-nums font-semibold">{sum.fillPct}% ({sum.totalFilled}/{sum.totalCapacity})</td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[#657E7F]">{formatDate(m.installDate)}</td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={m.status} /></td>
                      <td className="px-3.5 py-2.5 whitespace-nowrap text-[#657E7F]">{formatDate(m.lastRefillDate)}</td>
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
        title="Register New Vending Machine"
        subtitle="Automatically creates slot matrix records from the selected slot template."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>Register Machine</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Machine ID" required>
              <Input value={form.machineId} onChange={(e) => setForm({ ...form, machineId: e.target.value })} />
            </Field>
            <Field label="Placement Site" required>
              <Select value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
                {sites.filter((s) => s.status !== 'archived').map((s) => (
                  <option key={s.id} value={s.id}>{s.alias} ({s.city})</option>
                ))}
              </Select>
            </Field>
            <Field label="Model Label" required>
              <Select value={form.modelLabel} onChange={(e) => setForm({ ...form, modelLabel: e.target.value })}>
                {settings.dictionaries.modelLabels.map((lbl) => (
                  <option key={lbl} value={lbl}>{lbl}</option>
                ))}
              </Select>
            </Field>
            <Field label="Slot Template" required>
              <Select value={form.slotTemplateId} onChange={(e) => setForm({ ...form, slotTemplateId: e.target.value })}>
                {slotTemplates.map((t) => (
                  <option key={t.id} value={t.id}>{t.name} ({t.slots.length} slots • Rev {t.revision})</option>
                ))}
              </Select>
            </Field>
            <Field label="Serial No">
              <Input value={form.serialNo} onChange={(e) => setForm({ ...form, serialNo: e.target.value })} />
            </Field>
            <Field label="Install Date" required>
              <Input type="date" value={form.installDate} onChange={(e) => setForm({ ...form, installDate: e.target.value })} />
            </Field>
          </div>
          <Field label="Commission Terms Override (optional)">
            <Input value={form.commissionTerms} onChange={(e) => setForm({ ...form, commissionTerms: e.target.value })} placeholder="Defaults to site agreement terms" />
          </Field>
          <Field label="Placement Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Floor, power outlet, access hours..." />
          </Field>
        </form>
      </Modal>
    </div>
  );
};
