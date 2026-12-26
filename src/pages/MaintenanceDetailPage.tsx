import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { formatCurrency, formatDateTime, slugStatus } from '../domain/formatters';
import type { TicketPartUsed, TicketStage } from '../domain/types';
import { toastError, toastSuccess } from '../store/useToastStore';
import {
  Button,
  Card,
  Field,
  Input,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from '../components/ui/Primitives';

const STAGES: TicketStage[] = ['reported', 'diagnosed', 'scheduled', 'in_progress', 'resolved', 'closed'];

export const MaintenanceDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { activeRole, tickets, machines, sites, settings, updateTicket, reopenTicket } = useVendoStore();
  const canManage = hasPermission(activeRole, 'tickets.manage');

  const ticket = tickets.find((t) => t.id === id);
  const [stage, setStage] = useState<TicketStage>(ticket?.stage ?? 'reported');
  const [technician, setTechnician] = useState(ticket?.technician ?? '');
  const [markOos, setMarkOos] = useState(ticket?.markOutOfService ?? false);
  const [note, setNote] = useState(ticket?.completionNote ?? '');
  const [downtime, setDowntime] = useState(ticket?.downtimeHours ?? 0);
  const [parts, setParts] = useState<TicketPartUsed[]>(ticket?.partsUsed ?? []);
  const [newPart, setNewPart] = useState({ partName: '', qty: 1, unitCost: 250 });

  if (!ticket) {
    return (
      <div className="space-y-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/maintenance')}>
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Maintenance
        </Button>
        <Card className="p-8 text-center text-sm text-[#657E7F]">Ticket not found.</Card>
      </div>
    );
  }

  const machine = machines.find((m) => m.id === ticket.machineId);
  const site = sites.find((s) => s.id === machine?.siteId);

  const handleSave = () => {
    const res = updateTicket(ticket.id, {
      stage,
      technician,
      markOutOfService: markOos,
      completionNote: note,
      downtimeHours: downtime,
      partsUsed: parts,
    });
    if (!res.ok) toastError('Update failed', res.error);
    else toastSuccess('Ticket updated', `${ticket.ticketNo} → ${slugStatus(stage)}`);
  };

  const handleAddPart = () => {
    if (!newPart.partName.trim()) return;
    setParts((prev) => [...prev, { ...newPart, partName: newPart.partName.trim() }]);
    setNewPart({ partName: '', qty: 1, unitCost: 250 });
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={() => navigate('/maintenance')}>
        <ArrowLeft className="h-3.5 w-3.5" /> Maintenance Tickets
      </Button>

      <PageHeader
        title={`${ticket.ticketNo} — ${ticket.faultLabel}`}
        subtitle={`${machine?.machineId ?? ticket.machineId} • ${site?.alias ?? ''} • Reported ${formatDateTime(ticket.reportedTime)}`}
        badge={<StatusBadge status={ticket.stage} />}
        actions={
          canManage && (
            <>
              {(ticket.stage === 'resolved' || ticket.stage === 'closed') && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    reopenTicket(ticket.id, 'Reopened from detail screen');
                    setStage('reported');
                    toastSuccess('Ticket reopened', ticket.ticketNo);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reopen
                </Button>
              )}
              <Button variant="primary" size="sm" onClick={handleSave}>
                <Save className="h-3.5 w-3.5" /> Save Changes
              </Button>
            </>
          )
        }
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-2 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Service Stage">
              <Select disabled={!canManage} value={stage} onChange={(e) => setStage(e.target.value as TicketStage)}>
                {STAGES.map((st) => (
                  <option key={st} value={st}>{slugStatus(st)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Technician">
              <Select disabled={!canManage} value={technician} onChange={(e) => setTechnician(e.target.value)}>
                {settings.dictionaries.technicians.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </Select>
            </Field>
            <Field label="Downtime (hours)">
              <Input
                disabled={!canManage}
                type="number"
                min={0}
                step={0.5}
                value={downtime}
                onChange={(e) => setDowntime(Number(e.target.value))}
              />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300 cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={markOos}
              onChange={(e) => setMarkOos(e.target.checked)}
              className="h-4 w-4 accent-rose-600"
            />
            Machine Out of Service while ticket is open
          </label>
          <Field label="Diagnosis / Completion Note">
            <Textarea disabled={!canManage} rows={4} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </Card>

        <Card className="p-4 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-[#415C5D] dark:text-[#B4CCCC]">
            Parts Used
          </h3>
          <div className="divide-y divide-[#DBE5E5] text-xs dark:divide-[#183E41]">
            {parts.length === 0 ? (
              <p className="py-2 text-[#657E7F]">No spare parts logged.</p>
            ) : (
              parts.map((p, idx) => (
                <div key={idx} className="flex items-center justify-between py-2 gap-2">
                  <div>
                    <div className="font-semibold">{p.partName}</div>
                    <div className="text-[11px] text-[#657E7F]">
                      {p.qty} × {formatCurrency(p.unitCost, settings.currencySymbol)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold tabular-nums">
                      {formatCurrency(p.qty * p.unitCost, settings.currencySymbol)}
                    </span>
                    {canManage && (
                      <button
                        type="button"
                        onClick={() => setParts((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-500 cursor-pointer"
                        aria-label="Remove part"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          {canManage && (
            <div className="space-y-2 border-t border-[#DBE5E5] pt-3 dark:border-[#183E41]">
              <Input
                placeholder="Part name"
                value={newPart.partName}
                onChange={(e) => setNewPart({ ...newPart, partName: e.target.value })}
              />
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={1}
                  placeholder="Qty"
                  value={newPart.qty}
                  onChange={(e) => setNewPart({ ...newPart, qty: Number(e.target.value) })}
                />
                <Input
                  type="number"
                  min={0}
                  placeholder="Unit cost"
                  value={newPart.unitCost}
                  onChange={(e) => setNewPart({ ...newPart, unitCost: Number(e.target.value) })}
                />
              </div>
              <Button variant="secondary" size="sm" className="w-full" onClick={handleAddPart}>
                <Plus className="h-3.5 w-3.5" /> Add Part
              </Button>
            </div>
          )}
          <div className="flex justify-between border-t border-[#DBE5E5] pt-2 text-xs font-bold dark:border-[#183E41]">
            <span>Total Parts Cost</span>
            <span className="tabular-nums">
              {formatCurrency(
                parts.reduce((s, p) => s + p.qty * p.unitCost, 0),
                settings.currencySymbol,
              )}
            </span>
          </div>
        </Card>
      </div>
    </div>
  );
};
