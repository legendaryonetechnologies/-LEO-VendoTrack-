import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowDownUp, Edit3, Package, Plus, Search } from 'lucide-react';
import { useVendoStore } from '../store/useVendoStore';
import { hasPermission } from '../domain/permissions';
import { formatCurrency } from '../domain/formatters';
import type { Product } from '../domain/types';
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

export const CatalogPage: React.FC = () => {
  const [params] = useSearchParams();
  const { activeRole, products, machineSlots, settings, createProduct, updateProduct, adjustWarehouseStock } = useVendoStore();
  const canManage = hasPermission(activeRole, 'catalog.manage');

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [catFilter, setCatFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [adjustProd, setAdjustProd] = useState<Product | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    movementType: 'purchase_in' as 'purchase_in' | 'damaged_writeoff' | 'adjustment',
    qty: 20,
    note: '',
  });
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    sku: '',
    name: '',
    category: settings.dictionaries.productCategories[0] ?? 'Cold Beverages',
    unit: 'Bottle',
    shelfLifeDays: 180,
    costPrice: 18,
    defaultPrice: 35,
    reorderThreshold: 20,
    warehouseAvailable: 50,
    active: true,
    notes: '',
  });

  const slotStockByProduct = useMemo(() => {
    const map = new Map<string, number>();
    machineSlots.forEach((s) => {
      if (s.productId) {
        map.set(s.productId, (map.get(s.productId) ?? 0) + s.filledCount);
      }
    });
    return map;
  }, [machineSlots]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'ALL' && p.category !== catFilter) return false;
      if (q && !`${p.sku} ${p.name} ${p.category}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, query, catFilter]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      sku: `VT-NW-${String(products.length + 101)}`,
      name: '',
      category: settings.dictionaries.productCategories[0] ?? 'Cold Beverages',
      unit: 'Pack',
      shelfLifeDays: 180,
      costPrice: 15,
      defaultPrice: 30,
      reorderThreshold: 20,
      warehouseAvailable: 60,
      active: true,
      notes: '',
    });
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      sku: p.sku,
      name: p.name,
      category: p.category,
      unit: p.unit,
      shelfLifeDays: p.shelfLifeDays,
      costPrice: p.costPrice,
      defaultPrice: p.defaultPrice,
      reorderThreshold: p.reorderThreshold,
      warehouseAvailable: p.warehouseAvailable,
      active: p.active,
      notes: p.notes,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editing
      ? updateProduct(editing.id, {
          name: form.name,
          category: form.category,
          unit: form.unit,
          shelfLifeDays: form.shelfLifeDays,
          costPrice: form.costPrice,
          defaultPrice: form.defaultPrice,
          reorderThreshold: form.reorderThreshold,
          active: form.active,
          notes: form.notes,
        })
      : createProduct({
          ...form,
          warehouseReserved: 0,
          warehouseDispatched: 0,
          warehouseReturned: 0,
          warehouseDamaged: 0,
        });
    if (!res.ok) {
      setFormError(res.error ?? 'Failed to save product.');
      return;
    }
    toastSuccess(editing ? 'Product updated' : 'SKU created', form.name);
    setModalOpen(false);
  };

  const handleAdjust = () => {
    if (!adjustProd) return;
    const delta = adjustForm.movementType === 'damaged_writeoff' ? -Math.abs(adjustForm.qty) : adjustForm.qty;
    const res = adjustWarehouseStock(adjustProd.id, delta, adjustForm.movementType, adjustForm.note);
    if (!res.ok) {
      toastError('Adjustment failed', res.error);
      return;
    }
    toastSuccess('Warehouse stock updated', `${adjustProd.sku}: ${delta >= 0 ? '+' : ''}${delta}`);
    setAdjustProd(null);
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Product Catalog & Warehouse Stock"
        subtitle="Track warehouse available, reserved, dispatched, returned and damaged stock separately from live slot stock."
        actions={
          canManage && (
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-3.5 w-3.5" /> Add SKU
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
              placeholder="Search SKU, product name, category..."
              className="pl-8"
            />
          </div>
          <Select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="w-52">
            <option value="ALL">All Categories</option>
            {settings.dictionaries.productCategories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" />}
          title="No matching products"
          description="Try another search query or add a new SKU to the catalog."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#DBE5E5] bg-[#F7FAFA] text-[11px] font-semibold uppercase tracking-wide text-[#415C5D] dark:border-[#183E41] dark:bg-[#091F21] dark:text-[#B4CCCC]">
                <tr>
                  <th className="px-3.5 py-2.5">SKU</th>
                  <th className="px-3.5 py-2.5">Product</th>
                  <th className="px-3.5 py-2.5">Shelf Life</th>
                  <th className="px-3.5 py-2.5 text-right">Price</th>
                  <th className="px-3.5 py-2.5 text-right">WH Avail</th>
                  <th className="px-3.5 py-2.5 text-right">Reserved / Disp.</th>
                  <th className="px-3.5 py-2.5 text-right">Ret. / Dmg.</th>
                  <th className="px-3.5 py-2.5 text-right">In Slots</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DBE5E5] dark:divide-[#183E41]">
                {filtered.map((p) => {
                  const inSlots = slotStockByProduct.get(p.id) ?? 0;
                  const lowWh = p.warehouseAvailable <= p.reorderThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-[#F7FAFA] dark:hover:bg-[#0E2D30]">
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0B4345] dark:text-[#A3E635]">{p.sku}</td>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-[#0B2425] dark:text-[#EEF7F7]">{p.name}</div>
                        <div className="text-[11px] text-[#657E7F]">{p.category} • {p.unit}</div>
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-[#657E7F]">{p.shelfLifeDays}d</td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums">
                        {formatCurrency(p.defaultPrice, settings.currencySymbol)}
                      </td>
                      <td className={`px-3.5 py-2.5 text-right font-bold tabular-nums ${lowWh ? 'text-amber-600 dark:text-amber-300' : 'text-[#0B2425] dark:text-[#EEF7F7]'}`}>
                        {p.warehouseAvailable}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-[#657E7F]">
                        {p.warehouseReserved} / {p.warehouseDispatched}
                      </td>
                      <td className="px-3.5 py-2.5 text-right tabular-nums text-[#657E7F]">
                        {p.warehouseReturned} / {p.warehouseDamaged}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold tabular-nums text-[#167377] dark:text-[#BEF264]">
                        {inSlots}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <StatusBadge status={p.active ? (lowWh ? 'low_stock' : 'active') : 'inactive'} />
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Adjust warehouse stock"
                              onClick={() => {
                                setAdjustProd(p);
                                setAdjustForm({ movementType: 'purchase_in', qty: 24, note: '' });
                              }}
                            >
                              <ArrowDownUp className="h-3.5 w-3.5 text-[#0B4345] dark:text-[#A3E635]" />
                            </Button>
                            <Button variant="ghost" size="icon" title="Edit SKU" onClick={() => openEdit(p)}>
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        )}
                      </td>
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
        title={editing ? `Edit SKU — ${editing.sku}` : 'Add New Catalog SKU'}
        onClose={() => setModalOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={handleSave}>{editing ? 'Save Changes' : 'Create SKU'}</Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="SKU" required>
              <Input disabled={Boolean(editing)} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
            </Field>
            <Field label="Product Name" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
            <Field label="Category">
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {settings.dictionaries.productCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Unit">
              <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </Field>
            <Field label={`Cost Price (${settings.currencySymbol})`}>
              <Input type="number" min={0} value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })} />
            </Field>
            <Field label={`Default Selling Price (${settings.currencySymbol})`}>
              <Input type="number" min={0} value={form.defaultPrice} onChange={(e) => setForm({ ...form, defaultPrice: Number(e.target.value) })} />
            </Field>
            <Field label="Shelf Life (days)">
              <Input type="number" min={1} value={form.shelfLifeDays} onChange={(e) => setForm({ ...form, shelfLifeDays: Number(e.target.value) })} />
            </Field>
            <Field label="Reorder Threshold">
              <Input type="number" min={0} value={form.reorderThreshold} onChange={(e) => setForm({ ...form, reorderThreshold: Number(e.target.value) })} />
            </Field>
            {!editing && (
              <Field label="Opening Warehouse Stock">
                <Input type="number" min={0} value={form.warehouseAvailable} onChange={(e) => setForm({ ...form, warehouseAvailable: Number(e.target.value) })} />
              </Field>
            )}
          </div>
          <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => setForm({ ...form, active: e.target.checked })}
              className="h-4 w-4 accent-[#0B4345]"
            />
            Active (eligible for slot configuration)
          </label>
        </form>
      </Modal>

      <Modal
        open={Boolean(adjustProd)}
        title={`Adjust Warehouse Stock — ${adjustProd?.sku ?? ''}`}
        subtitle={`Current available: ${adjustProd?.warehouseAvailable ?? 0} units. Recorded to immutable stock ledger.`}
        onClose={() => setAdjustProd(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdjustProd(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleAdjust}>Post Adjustment</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Movement Type">
            <Select
              value={adjustForm.movementType}
              onChange={(e) => setAdjustForm({ ...adjustForm, movementType: e.target.value as 'purchase_in' | 'damaged_writeoff' | 'adjustment' })}
            >
              <option value="purchase_in">Purchase / Stock In (+)</option>
              <option value="damaged_writeoff">Damaged Write-Off (−)</option>
              <option value="adjustment">Manual Signed Adjustment (+/-)</option>
            </Select>
          </Field>
          <Field label="Quantity">
            <Input
              type="number"
              value={adjustForm.qty}
              onChange={(e) => setAdjustForm({ ...adjustForm, qty: Number(e.target.value) })}
            />
          </Field>
          <Field label="Reference / Note">
            <Input
              value={adjustForm.note}
              onChange={(e) => setAdjustForm({ ...adjustForm, note: e.target.value })}
              placeholder="e.g. Supplier delivery batch WH-2612"
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
};
