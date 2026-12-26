import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Edit3, Plus, Route } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { slugStatus } from '../domain/formatters';
import type { RefillRoute, RouteCadence } from '../domain/types';
import { toastSuccess } from '../store/useToastStore';
import {
  Button,
  Card,
  Field,
  Input,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

export const RoutesPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeRole, routes, machines, sites, settings, createRoute, updateRoute } = useVendoStore();
  const canManage = hasPermission(activeRole, 'routes.manage');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RefillRoute | null>(null);
  const [form, setForm] = useState({
    name: '',
    assignedWorker: settings.dictionaries.workers[0] ?? 'Muthuvel Rajendran',
    workerPhone: '+91 90000 00201',
    cadence: 'daily' as RouteCadence,
    machineIds: [] as string[],
    active: true,
    notes: '',
  });

  const openCreate = () => {
    setEditing(null);
    setForm({
      name: '',
      assignedWorker: settings.dictionaries.workers[0] ?? 'Muthuvel Rajendran',
      workerPhone: '+91 90000 00205',
      cadence: 'daily',
      machineIds: [],
      active: true,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (r: RefillRoute) => {
    setEditing(r);
    setForm({
      name: r.name,
      assignedWorker: r.assignedWorker,
      workerPhone: r.workerPhone,
      cadence: r.cadence,
      machineIds: [...r.machineIds],
      active: r.active,
      notes: r.notes,
    });
    setModalOpen(true);
  };

  const toggleMachine = (mid: string) => {
    setForm((f) => ({
      ...f,
      machineIds: f.machineIds.includes(mid) ? f.machineIds.filter((x) => x !== mid) : [...f.machineIds, mid],
    }));
  };

  const handleSave = () => {
    if (!form.name.trim()) return;
    if (editing) {
      updateRoute(editing.id, form);
      toastSuccess('Route updated', form.name);
    } else {
      createRoute(form);
      toastSuccess('Route created', form.name);
    }
    setModalOpen(false);
  };

  const machMap = new Map(machines.map((m) => [m.id, m]));
  const siteMap = new Map(sites.map((s) => [s.id, s]));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Refill Routes"
        subtitle="Define ordered machine sequences, refill cadence and assigned field workers."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> New Route
            </Button>
          )
        }
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {routes.map((r) => (
          <Card key={r.id} className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0B4345] text-[#A3E635]">
                  <Route className="h-4 w-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#0B4345] dark:text-[#A3E635]">{r.code}</span>
                    <span className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">{r.name}</span>
                  </div>
                  <div className="text-xs text-[#657E7F]">
                    {r.assignedWorker} • {slugStatus(r.cadence)} • {r.machineIds.length} stops
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <StatusBadge status={r.active ? 'active' : 'inactive'} />
                {canManage && (
                  <Button variant="ghost" size="icon" onClick={() => openEdit(r)} title="Edit route">
                    <Edit3 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5">
              {r.machineIds.map((mid, idx) => {
                const m = machMap.get(mid);
                const s = m ? siteMap.get(m.siteId) : null;
                return (
                  <button
                    key={mid}
                    type="button"
                    onClick={() => navigate(`/machines/${mid}`)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#DBE5E5] bg-[#F7FAFA] px-2 py-1 text-[11px] font-medium hover:border-[#167377] cursor-pointer dark:border-[#183E41] dark:bg-[#0E2D30]"
                  >
                    <span className="font-bold text-[#0B4345] dark:text-[#A3E635]">{idx + 1}.</span>
                    <span className="font-mono">{m?.machineId ?? mid}</span>
                    <span className="text-[#657E7F]">({s?.alias ?? '—'})</span>
                  </button>
                );
              })}
            </div>
            {r.notes && <p className="mt-2.5 text-[11px] text-[#657E7F]">{r.notes}</p>}
          </Card>
        ))}
      </div>

      <Modal
        open={modalOpen}
        title={editing ? `Edit Route — ${editing.code}` : 'Create Refill Route'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSave}>{editing ? 'Save Changes' : 'Create Route'}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Route Name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Assigned Worker">
              <Select value={form.assignedWorker} onChange={(e) => setForm({ ...form, assignedWorker: e.target.value })}>
                {settings.dictionaries.workers.map((w) => (
                  <option key={w} value={w}>{w}</option>
                ))}
              </Select>
            </Field>
            <Field label="Worker Phone">
              <Input value={form.workerPhone} onChange={(e) => setForm({ ...form, workerPhone: e.target.value })} />
            </Field>
            <Field label="Cadence">
              <Select value={form.cadence} onChange={(e) => setForm({ ...form, cadence: e.target.value as RouteCadence })}>
                <option value="daily">Daily</option>
                <option value="alternate">Alternate Days</option>
                <option value="twice_weekly">Twice Weekly</option>
                <option value="weekly">Weekly</option>
              </Select>
            </Field>
          </div>
          <Field label="Machine Sequence (click to toggle)">
            <div className="flex flex-wrap gap-1.5 pt-1">
              {machines.filter((m) => m.status !== 'archived').map((m) => {
                const selected = form.machineIds.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMachine(m.id)}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-semibold cursor-pointer ${
                      selected
                        ? 'border-[#0B4345] bg-[#0B4345] text-[#A3E635]'
                        : 'border-[#C2D2D2] bg-white text-[#415C5D] dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#B4CCCC]'
                    }`}
                  >
                    {m.machineId}
                  </button>
                );
              })}
            </div>
          </Field>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
