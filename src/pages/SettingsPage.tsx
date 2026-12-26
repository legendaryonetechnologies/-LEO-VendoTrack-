import React, { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Download, RotateCcw, Save, Upload } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { ROLE_CATALOG, ROLE_PERMISSIONS, hasPermission } from '../domain/permissions';
import { ROLE_IDS } from '../domain/types';
import { validateBackupPayload, type ValidationResult } from '../data/storage';
import { downloadJson } from '../domain/export';
import { formatDateTime } from '../domain/formatters';
import { toastError, toastSuccess } from '../store/useToastStore';
import { Button, Card, Field, Input, Modal, PageHeader, Select } from '../components/ui/Primitives';

type SettingsTab = 'business' | 'roles' | 'rules' | 'activity' | 'data';

export const SettingsPage: React.FC = () => {
  const [params] = useSearchParams();
  const store = useVendoStore();
  const { activeRole, settings, activities, updateSettings, restoreDatabase, resetDemoData } = store;
  const canManage = hasPermission(activeRole, 'settings.manage');
  const canReset = hasPermission(activeRole, 'data.reset');

  const initialTab = (params.get('tab') as SettingsTab) || 'business';
  const [tab, setTab] = useState<SettingsTab>(
    ['business', 'roles', 'rules', 'activity', 'data'].includes(initialTab) ? initialTab : 'business',
  );

  const [bizForm, setBizForm] = useState({
    businessName: settings.businessName,
    legalName: settings.legalName,
    headquartersAddress: settings.headquartersAddress,
    city: settings.city,
    state: settings.state,
    contactPhone: settings.contactPhone,
    contactEmail: settings.contactEmail,
    workingHours: settings.workingHours,
    currencySymbol: settings.currencySymbol,
    printFooterNote: settings.printFooterNote,
  });

  const [ruleForm, setRuleForm] = useState({
    lowStockThresholdPct: settings.lowStockThresholdPct,
    defaultCommissionPct: settings.defaultCommissionPct,
    requireVarianceApproval: settings.requireVarianceApproval,
    theme: settings.theme,
  });

  const [resetOpen, setResetOpen] = useState(false);
  const [restorePreview, setRestorePreview] = useState<ValidationResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleSaveBusiness = () => {
    updateSettings(bizForm);
    toastSuccess('Business profile saved', 'Changes will reflect in headers and printable views.');
  };

  const handleSaveRules = () => {
    updateSettings(ruleForm);
    toastSuccess('Rules updated', 'Low-stock badges and machine statuses recomputed.');
  };

  const handleBackupDownload = () => {
    const payload = {
      schemaVersion: store.schemaVersion,
      seededAt: store.seededAt,
      lastSavedAt: store.lastSavedAt,
      activeRole: store.activeRole,
      sites: store.sites,
      slotTemplates: store.slotTemplates,
      machines: store.machines,
      products: store.products,
      machineSlots: store.machineSlots,
      routes: store.routes,
      visits: store.visits,
      stockLedger: store.stockLedger,
      sales: store.sales,
      tickets: store.tickets,
      commissions: store.commissions,
      activities: store.activities,
      settings: store.settings,
    };
    downloadJson(`leo-vendotrack-backup-${new Date().toISOString().slice(0, 10)}.json`, payload);
    toastSuccess('Backup exported', 'Saved validated JSON snapshot.');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        setRestorePreview(validateBackupPayload(parsed));
      } catch {
        setRestorePreview({ valid: false, errors: ['File is not valid JSON.'] });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmRestore = () => {
    if (!restorePreview?.valid || !restorePreview.data) return;
    restoreDatabase(restorePreview.data);
    setRestorePreview(null);
    toastSuccess('Backup restored', 'All local collections refreshed.');
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Settings & Administration"
        subtitle="Configure business profile, simulated role permissions, operational rules, audit history and browser backup/restore."
      />

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['business', 'Business Profile'],
            ['roles', 'Roles & Permissions'],
            ['rules', 'Rules & Appearance'],
            ['activity', 'Activity History'],
            ['data', 'Backup & Reset'],
          ] as [SettingsTab, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === k
                ? 'bg-[#0B4345] text-[#A3E635]'
                : 'bg-white border border-[#DBE5E5] text-[#415C5D] hover:border-[#167377] dark:bg-[#0B2426] dark:border-[#183E41] dark:text-[#B4CCCC]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'business' && (
        <Card className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Business Name">
              <Input disabled={!canManage} value={bizForm.businessName} onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })} />
            </Field>
            <Field label="Legal / Entity Name">
              <Input disabled={!canManage} value={bizForm.legalName} onChange={(e) => setBizForm({ ...bizForm, legalName: e.target.value })} />
            </Field>
            <Field label="Headquarters Address">
              <Input disabled={!canManage} value={bizForm.headquartersAddress} onChange={(e) => setBizForm({ ...bizForm, headquartersAddress: e.target.value })} />
            </Field>
            <Field label="Working Hours">
              <Input disabled={!canManage} value={bizForm.workingHours} onChange={(e) => setBizForm({ ...bizForm, workingHours: e.target.value })} />
            </Field>
            <Field label="Contact Phone">
              <Input disabled={!canManage} value={bizForm.contactPhone} onChange={(e) => setBizForm({ ...bizForm, contactPhone: e.target.value })} />
            </Field>
            <Field label="Contact Email">
              <Input disabled={!canManage} value={bizForm.contactEmail} onChange={(e) => setBizForm({ ...bizForm, contactEmail: e.target.value })} />
            </Field>
          </div>
          <Field label="Print Footer Note">
            <Input disabled={!canManage} value={bizForm.printFooterNote} onChange={(e) => setBizForm({ ...bizForm, printFooterNote: e.target.value })} />
          </Field>
          {canManage && (
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={handleSaveBusiness}>
                <Save className="h-3.5 w-3.5" /> Save Profile
              </Button>
            </div>
          )}
        </Card>
      )}

      {tab === 'roles' && (
        <Card className="overflow-hidden">
          <div className="border-b border-[#DBE5E5] bg-[#F7FAFA] px-4 py-2.5 text-xs text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
            <strong>Simulated Frontend Controls:</strong> Role permissions below alter UI visibility and actions inside this demo only. They are not production-grade authentication or security.
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] text-[11px] font-semibold uppercase text-[#415C5D] dark:border-[#183E41]">
                <tr>
                  <th className="px-3.5 py-2.5">Role</th>
                  <th className="px-3.5 py-2.5 text-center">Sites/Machines</th>
                  <th className="px-3.5 py-2.5 text-center">Catalog/Slots</th>
                  <th className="px-3.5 py-2.5 text-center">Refills</th>
                  <th className="px-3.5 py-2.5 text-center">Sales Review</th>
                  <th className="px-3.5 py-2.5 text-center">Maintenance</th>
                  <th className="px-3.5 py-2.5 text-center">Commissions</th>
                  <th className="px-3.5 py-2.5 text-center">Settings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {ROLE_IDS.map((rid) => {
                  const meta = ROLE_CATALOG[rid];
                  const perms = ROLE_PERMISSIONS[rid];
                  const mark = (ok: boolean) =>
                    ok ? <Check className="mx-auto h-4 w-4 text-[#65A30D] dark:text-[#A3E635]" /> : <span className="text-slate-300">—</span>;
                  return (
                    <tr key={rid} className={rid === activeRole ? 'bg-[#ECFCCB]/40 dark:bg-[#A3E635]/10' : ''}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold">{meta.label}</div>
                        <div className="text-[11px] text-[#657E7F]">{meta.demoUserName}</div>
                      </td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('machines.manage'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('slots.manage'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('visits.execute'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('sales.review'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('tickets.manage'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('accounts.settle'))}</td>
                      <td className="px-3.5 py-2.5 text-center">{mark(perms.includes('settings.manage'))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {tab === 'rules' && (
        <Card className="p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Low-Stock Threshold (%)">
              <Input
                disabled={!canManage}
                type="number"
                min={5}
                max={75}
                value={ruleForm.lowStockThresholdPct}
                onChange={(e) => setRuleForm({ ...ruleForm, lowStockThresholdPct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Default Commission Rate (%)">
              <Input
                disabled={!canManage}
                type="number"
                min={0}
                max={60}
                value={ruleForm.defaultCommissionPct}
                onChange={(e) => setRuleForm({ ...ruleForm, defaultCommissionPct: Number(e.target.value) })}
              />
            </Field>
            <Field label="Theme Appearance">
              <Select
                disabled={!canManage}
                value={ruleForm.theme}
                onChange={(e) => setRuleForm({ ...ruleForm, theme: e.target.value as 'light' | 'dark' })}
              >
                <option value="light">Light (Deep Teal + White)</option>
                <option value="dark">Dark (Deep Teal + Neon Lime)</option>
              </Select>
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              disabled={!canManage}
              checked={ruleForm.requireVarianceApproval}
              onChange={(e) => setRuleForm({ ...ruleForm, requireVarianceApproval: e.target.checked })}
              className="h-4 w-4 accent-[#0B4345]"
            />
            Require review approval whenever recorded sales closing count has non-zero variance
          </label>
          {canManage && (
            <div className="flex justify-end">
              <Button variant="primary" size="sm" onClick={handleSaveRules}>
                <Save className="h-3.5 w-3.5" /> Save Rules
              </Button>
            </div>
          )}
        </Card>
      )}

      {tab === 'activity' && (
        <Card className="p-4">
          <h3 className="mb-3 text-sm font-bold">Audit & Activity History ({activities.length})</h3>
          <div className="divide-y divide-[#DBE5E5] text-xs dark:divide-[#183E41]">
            {activities.slice(0, 50).map((a) => (
              <div key={a.id} className="py-2 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="font-semibold text-[#0B4345] dark:text-[#A3E635]">{a.module}</span>
                  <span className="mx-1.5 text-[#657E7F]">•</span>
                  <span className="font-mono text-[11px]">{a.entityRef}</span>
                  <p className="mt-0.5 text-[#415C5D] dark:text-[#B4CCCC]">{a.summary}</p>
                </div>
                <div className="text-right text-[11px] text-[#657E7F]">
                  <div>{a.actorName}</div>
                  <div>{formatDateTime(a.timestamp)}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Card className="p-4 space-y-3">
            <h3 className="text-sm font-bold">JSON Backup & Validated Restore</h3>
            <p className="text-xs text-[#657E7F]">
              All application records persist strictly in your browser’s LocalStorage. Export a validated JSON backup or restore an existing snapshot with integrity preview.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={handleBackupDownload}>
                <Download className="h-3.5 w-3.5" /> Export JSON Backup
              </Button>
              <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={handleFileChange} />
              <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                <Upload className="h-3.5 w-3.5" /> Import & Preview JSON
              </Button>
            </div>
            {restorePreview && (
              <div className={`rounded-xl border p-3 text-xs ${restorePreview.valid ? 'border-[#BEF264] bg-[#ECFCCB]/60 text-[#3F6212]' : 'border-rose-200 bg-rose-50 text-rose-700'}`}>
                {restorePreview.valid && restorePreview.summary ? (
                  <>
                    <div className="font-bold">Backup Validated — Ready to Restore</div>
                    <div className="mt-1">
                      Sites: {restorePreview.summary.sites}, Machines: {restorePreview.summary.machines}, Products: {restorePreview.summary.products}, Visits: {restorePreview.summary.visits}, Sales: {restorePreview.summary.sales}
                    </div>
                    <div className="mt-2 flex gap-2">
                      <Button variant="primary" size="sm" onClick={handleConfirmRestore}>Confirm Restore</Button>
                      <Button variant="ghost" size="sm" onClick={() => setRestorePreview(null)}>Cancel</Button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="font-bold">Invalid Backup Rejected (Existing Data Preserved)</div>
                    <ul className="mt-1 list-disc pl-4 space-y-0.5">
                      {restorePreview.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </Card>

          <Card className="p-4 space-y-3 border-rose-200 dark:border-rose-500/30">
            <h3 className="text-sm font-bold text-rose-700 dark:text-rose-300">Reset Demo Data</h3>
            <p className="text-xs text-[#657E7F]">
              Replaces all local records with the original seeded Tamil Nadu vending demonstration dataset. This cannot be undone unless you export a backup first.
            </p>
            <Button
              variant="danger"
              size="sm"
              disabled={!canReset}
              onClick={() => setResetOpen(true)}
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </Button>
            {!canReset && (
              <p className="text-[11px] text-[#657E7F]">Switch to Vending Business Owner role to reset demo data.</p>
            )}
          </Card>
        </div>
      )}

      <Modal
        open={resetOpen}
        title="Reset All Local Demo Data?"
        subtitle="All edited sites, machines, refills, sales records and tickets will be replaced with fresh seed fixtures."
        size="sm"
        onClose={() => setResetOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                try {
                  resetDemoData();
                  setResetOpen(false);
                  toastSuccess('Demo data reset', 'Fresh seed dataset loaded.');
                } catch {
                  toastError('Reset failed');
                }
              }}
            >
              Yes, Reset Everything
            </Button>
          </>
        }
      >
        <p className="text-xs text-[#415C5D] dark:text-[#B4CCCC]">
          Tip: export a JSON backup first if you want to keep your current edits.
        </p>
      </Modal>
    </div>
  );
};
