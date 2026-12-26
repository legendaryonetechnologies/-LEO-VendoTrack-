import React, { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, Building2, Edit3, Plus, RotateCcw, Search } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { buildCommissionRuleLabel } from '../domain/rules';
import { formatDate } from '../domain/formatters';
import type { CommissionRuleType, Site } from '../domain/types';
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

export const SitesPage: React.FC = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { activeRole, sites, machines, settings, createSite, updateSite, archiveSite, restoreSite } = useVendoStore();
  const canManage = hasPermission(activeRole, 'sites.manage');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(params.get('selected'));

  const [form, setForm] = useState({
    alias: '',
    addressLabel: settings.dictionaries.addressLabels[0] ?? 'IT Park Lobby',
    fullAddress: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    locationContact: '',
    contactPhone: '',
    contactEmail: '',
    commissionRuleType: 'percentage' as CommissionRuleType,
    commissionRatePct: settings.defaultCommissionPct,
    fixedMonthlyRent: 0,
    commissionTerms: '',
  });
  const [formError, setFormError] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sites.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (q && !`${s.code} ${s.alias} ${s.addressLabel} ${s.city} ${s.locationContact}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [sites, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      alias: '',
      addressLabel: settings.dictionaries.addressLabels[0] ?? 'IT Park Lobby',
      fullAddress: '',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: '',
      contactPhone: '+91 90000 ',
      contactEmail: '',
      commissionRuleType: 'percentage',
      commissionRatePct: settings.defaultCommissionPct,
      fixedMonthlyRent: 0,
      commissionTerms: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (site: Site) => {
    setEditing(site);
    setForm({
      alias: site.alias,
      addressLabel: site.addressLabel,
      fullAddress: site.fullAddress,
      city: site.city,
      state: site.state,
      locationContact: site.locationContact,
      contactPhone: site.contactPhone,
      contactEmail: site.contactEmail,
      commissionRuleType: site.commissionRuleType,
      commissionRatePct: site.commissionRatePct,
      fixedMonthlyRent: site.fixedMonthlyRent,
      commissionTerms: site.commissionTerms,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.alias.trim() || !form.locationContact.trim()) {
      setFormError('Site alias and location contact are required.');
      return;
    }
    if (form.commissionRatePct < 0 || form.commissionRatePct > 60) {
      setFormError('Commission rate must be between 0% and 60%.');
      return;
    }
    const res = editing
      ? updateSite(editing.id, form)
      : createSite({ ...form, status: 'active' });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save site.');
      return;
    }
    toastSuccess(editing ? 'Site updated' : 'Site created', form.alias);
    setModalOpen(false);
  };

  const selectedSite = sites.find((s) => s.id === selectedId) ?? null;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Sites Registry"
        subtitle="Manage placement sites, host contacts, address labels and commission agreement terms."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Add Site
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
              placeholder="Search site alias, code, city, contact..."
              className="pl-8"
            />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="w-40">
            <option value="ALL">All Statuses</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="archived">Archived</option>
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No sites found"
          description="Try clearing filters or create a new placement site."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">Ref ID</th>
                  <th className="px-3.5 py-2.5">Site Alias</th>
                  <th className="px-3.5 py-2.5">Address Label</th>
                  <th className="px-3.5 py-2.5">Location Contact</th>
                  <th className="px-3.5 py-2.5">Machines</th>
                  <th className="px-3.5 py-2.5">Commission Rule</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5">Updated</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((s) => {
                  const mCount = machines.filter((m) => m.siteId === s.id && m.status !== 'archived').length;
                  return (
                    <tr
                      key={s.id}
                      onClick={() => setSelectedId(s.id)}
                      className="cursor-pointer hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]"
                    >
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{s.code}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-[#0B2425] dark:text-[#EEF7F7]">{s.alias}</div>
                        <div className="text-[11px] text-[#657E7F]">{s.city}, {s.state}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-[#415C5D] dark:text-[#B4CCCC]">{s.addressLabel}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-medium text-[#0B2425] dark:text-[#EEF7F7]">{s.locationContact}</div>
                        <div className="text-[11px] text-[#657E7F]">{s.contactPhone}</div>
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold tabular-nums">{mCount}</td>
                      <td className="px-3.5 py-2.5 text-[#415C5D] dark:text-[#B4CCCC]">
                        {buildCommissionRuleLabel(s.commissionRuleType, s.commissionRatePct, s.fixedMonthlyRent, settings.currencySymbol)}
                      </td>
                      <td className="px-3.5 py-2.5"><StatusBadge status={s.status} /></td>
                      <td className="px-3.5 py-2.5 text-[#657E7F] whitespace-nowrap">{formatDate(s.updatedAt)}</td>
                      <td className="px-3.5 py-2.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          {canManage && (
                            <>
                              <Button variant="ghost" size="icon" onClick={() => openEdit(s)} title="Edit site">
                                <Edit3 className="h-3.5 w-3.5" />
                              </Button>
                              {s.status !== 'archived' ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Archive site"
                                  onClick={() => {
                                    const res = archiveSite(s.id);
                                    if (!res.ok) toastError('Cannot archive site', res.error);
                                    else toastSuccess('Site archived', s.alias);
                                  }}
                                >
                                  <Archive className="h-3.5 w-3.5 text-amber-600" />
                                </Button>
                              ) : (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Restore site"
                                  onClick={() => {
                                    restoreSite(s.id);
                                    toastSuccess('Site restored', s.alias);
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5 text-[#65A30D]" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Selected Site Detail Panel */}
      {selectedSite && (
        <Card className="p-4 border-[#167377]/40">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#DBE5E5] pb-3 dark:border-[#183E41]">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold text-[#0B4345] dark:text-[#A3E635]">{selectedSite.code}</span>
                <h3 className="text-sm font-bold text-[#0B2425] dark:text-[#EEF7F7]">{selectedSite.alias}</h3>
                <StatusBadge status={selectedSite.status} />
              </div>
              <p className="mt-0.5 text-xs text-[#657E7F]">{selectedSite.fullAddress}, {selectedSite.city}, {selectedSite.state}</p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => navigate(`/machines?site=${selectedSite.id}`)}>
                View Machines
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setSelectedId(null)}>
                Close
              </Button>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div>
              <div className="text-[11px] font-semibold text-[#657E7F]">Commission Terms</div>
              <div className="mt-0.5 font-medium">{selectedSite.commissionTerms || buildCommissionRuleLabel(selectedSite.commissionRuleType, selectedSite.commissionRatePct, selectedSite.fixedMonthlyRent, settings.currencySymbol)}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-[#657E7F]">Contact</div>
              <div className="mt-0.5 font-medium">{selectedSite.locationContact} • {selectedSite.contactPhone}</div>
              <div className="text-[11px] text-[#657E7F]">{selectedSite.contactEmail || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-[#657E7F]">Linked Machines</div>
              <div className="mt-1 flex flex-wrap gap-1">
                {machines.filter((m) => m.siteId === selectedSite.id).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => navigate(`/machines/${m.id}`)}
                    className="rounded-md bg-[#EEF7F7] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0B4345] hover:bg-[#A3E635] cursor-pointer dark:bg-[#167377]/25 dark:text-[#A3E635]"
                  >
                    {m.machineId}
                  </button>
                ))}
                {machines.filter((m) => m.siteId === selectedSite.id).length === 0 && (
                  <span className="text-[#657E7F]">No machines placed yet.</span>
                )}
              </div>
            </div>
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        title={editing ? `Edit Site — ${editing.code}` : 'Register New Placement Site'}
        subtitle="Fictional demo site details stored locally in browser storage."
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSubmit}>{editing ? 'Save Changes' : 'Create Site'}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Site Alias" required>
              <Input value={form.alias} onChange={(e) => setForm({ ...form, alias: e.target.value })} placeholder="e.g. Siruseri Tech Annex" />
            </Field>
            <Field label="Address Label" required>
              <Select value={form.addressLabel} onChange={(e) => setForm({ ...form, addressLabel: e.target.value })}>
                {settings.dictionaries.addressLabels.map((lbl) => (
                  <option key={lbl} value={lbl}>{lbl}</option>
                ))}
              </Select>
            </Field>
            <Field label="City" required>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </Field>
            <Field label="State" required>
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
            </Field>
            <Field label="Location Contact" required>
              <Input value={form.locationContact} onChange={(e) => setForm({ ...form, locationContact: e.target.value })} placeholder="Host contact person" />
            </Field>
            <Field label="Contact Phone">
              <Input value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} placeholder="+91 90000 00199" />
            </Field>
          </div>
          <Field label="Street / Campus Address">
            <Input value={form.fullAddress} onChange={(e) => setForm({ ...form, fullAddress: e.target.value })} />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Commission Rule">
              <Select
                value={form.commissionRuleType}
                onChange={(e) => setForm({ ...form, commissionRuleType: e.target.value as CommissionRuleType })}
              >
                <option value="percentage">% of Posted Sales</option>
                <option value="fixed_rent">Fixed Monthly Rent</option>
                <option value="hybrid">Hybrid (Rent + %)</option>
              </Select>
            </Field>
            <Field label="Rate (%)">
              <Input
                type="number"
                min={0}
                max={60}
                step={0.5}
                value={form.commissionRatePct}
                onChange={(e) => setForm({ ...form, commissionRatePct: Number(e.target.value) })}
              />
            </Field>
            <Field label={`Fixed Rent (${settings.currencySymbol}/mo)`}>
              <Input
                type="number"
                min={0}
                value={form.fixedMonthlyRent}
                onChange={(e) => setForm({ ...form, fixedMonthlyRent: Number(e.target.value) })}
              />
            </Field>
          </div>
          <Field label="Commission Terms">
            <Textarea
              rows={2}
              value={form.commissionTerms}
              onChange={(e) => setForm({ ...form, commissionTerms: e.target.value })}
              placeholder="Settlement cadence, electricity clause, space agreement..."
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
};
