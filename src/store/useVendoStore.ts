import { create } from 'zustand';
import { createSeedDatabase } from '../data/seed';
import { loadDatabase, saveDatabase } from '../data/storage';
import { createId, createNextRef, hoursBetween } from '../domain/formatters';
import { ROLE_CATALOG } from '../domain/permissions';
import {
  buildCommissionRuleLabel,
  calcCommissionPayable,
  calcExpectedClosing,
  calcGrossSales,
  calcNetCommissionBalance,
  calcVariance,
  deriveMachineOperationalStatus,
  roundCurrency,
  validateSlotLoad,
} from '../domain/rules';
import type {
  ActivityLogEntry,
  AppSettings,
  CommissionStatus,
  LocalPaymentEntry,
  Machine,
  MachineSlot,
  MaintenanceTicket,
  Product,
  RefillRoute,
  RefillVisit,
  RefillVisitItem,
  RoleId,
  SalesReconciliation,
  Site,
  SiteCommissionStatement,
  SlotTemplate,
  StockLedgerEntry,
  TicketPartUsed,
  TicketStage,
  VendoTrackDatabase,
} from '../domain/types';

export interface OpResult {
  ok: boolean;
  error?: string;
  id?: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function appendActivity(
  db: VendoTrackDatabase,
  module: string,
  action: string,
  entityType: string,
  entityId: string,
  entityRef: string,
  summary: string,
): ActivityLogEntry[] {
  const meta = ROLE_CATALOG[db.activeRole];
  const entry: ActivityLogEntry = {
    id: createId('act'),
    timestamp: nowIso(),
    actorRole: db.activeRole,
    actorName: meta.demoUserName,
    module,
    action,
    entityType,
    entityId,
    entityRef,
    summary,
  };
  return [entry, ...db.activities].slice(0, 200);
}

function makeLedgerEntry(
  existing: StockLedgerEntry[],
  params: Omit<StockLedgerEntry, 'id' | 'refNo' | 'timestamp'>,
): StockLedgerEntry {
  return {
    ...params,
    id: createId('led'),
    refNo: createNextRef('SL', existing.map((e) => e.refNo)),
    timestamp: nowIso(),
  };
}

function syncMachineStatuses(
  machines: Machine[],
  slots: MachineSlot[],
  tickets: MaintenanceTicket[],
  lowStockThresholdPct: number,
): Machine[] {
  return machines.map((m) => ({
    ...m,
    status: deriveMachineOperationalStatus(m, slots, tickets, lowStockThresholdPct),
  }));
}

interface VendoStoreState extends VendoTrackDatabase {
  // Core meta actions
  setActiveRole: (role: RoleId) => void;
  toggleTheme: () => void;
  updateSettings: (patch: Partial<AppSettings>) => OpResult;
  restoreDatabase: (db: VendoTrackDatabase) => OpResult;
  resetDemoData: () => void;

  // Sites
  createSite: (input: Omit<Site, 'id' | 'code' | 'createdAt' | 'updatedAt'> & { code?: string }) => OpResult;
  updateSite: (id: string, patch: Partial<Site>) => OpResult;
  archiveSite: (id: string) => OpResult;
  restoreSite: (id: string) => OpResult;

  // Slot Templates
  createSlotTemplate: (input: Omit<SlotTemplate, 'id' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateSlotTemplate: (id: string, patch: Partial<SlotTemplate>) => OpResult;

  // Machines
  createMachine: (
    input: Omit<Machine, 'id' | 'createdAt' | 'updatedAt' | 'rows' | 'cols' | 'slotCount' | 'templateRevision'>,
  ) => OpResult;
  updateMachine: (id: string, patch: Partial<Machine>) => OpResult;
  archiveMachine: (id: string) => OpResult;
  restoreMachine: (id: string) => OpResult;

  // Products
  createProduct: (input: Omit<Product, 'id' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateProduct: (id: string, patch: Partial<Product>) => OpResult;
  adjustWarehouseStock: (
    productId: string,
    deltaAvailable: number,
    movementType: 'purchase_in' | 'damaged_writeoff' | 'adjustment',
    note: string,
  ) => OpResult;

  // Machine Slots
  updateSlot: (slotId: string, patch: Partial<MachineSlot>) => OpResult;

  // Routes
  createRoute: (input: Omit<RefillRoute, 'id' | 'code' | 'createdAt' | 'updatedAt'>) => OpResult;
  updateRoute: (id: string, patch: Partial<RefillRoute>) => OpResult;

  // Refill Visits
  createVisit: (input: {
    routeId: string;
    assignedWorker: string;
    visitDate: string;
    scheduledTime: string;
    machineSequence: string[];
    items: RefillVisitItem[];
    notes: string;
    status?: 'draft' | 'planned';
  }) => OpResult;
  updateVisit: (id: string, patch: Partial<RefillVisit>) => OpResult;
  startVisit: (id: string) => OpResult;
  completeVisit: (id: string) => OpResult;
  reverseVisit: (id: string, reason: string) => OpResult;

  // Sales & Reconciliation
  recordSale: (input: {
    machineId: string;
    slotId: string;
    date: string;
    recordedSalesUnits: number;
    sellingRate: number;
    openingStock: number;
    filledUnits: number;
    removedUnits: number;
    actualClosing: number;
    notes: string;
    submitImmediately?: boolean;
  }) => OpResult;
  approveSale: (id: string, reviewNote?: string) => OpResult;
  rejectSale: (id: string, reviewNote: string) => OpResult;
  reverseSale: (id: string, reason: string) => OpResult;

  // Maintenance Tickets
  createTicket: (input: {
    machineId: string;
    faultLabel: string;
    severity: MaintenanceTicket['severity'];
    markOutOfService: boolean;
    technician: string;
    scheduledTime?: string;
    completionNote?: string;
  }) => OpResult;
  updateTicket: (
    id: string,
    patch: {
      stage?: TicketStage;
      technician?: string;
      scheduledTime?: string;
      completionNote?: string;
      partsUsed?: TicketPartUsed[];
      markOutOfService?: boolean;
      downtimeHours?: number;
    },
  ) => OpResult;
  reopenTicket: (id: string, note: string) => OpResult;

  // Site Commission Statements
  generateCommissionStatement: (input: {
    siteId: string;
    machineId: string | 'ALL';
    period: string;
    expenseAmount?: number;
    notes?: string;
  }) => OpResult;
  updateCommissionStatus: (id: string, status: CommissionStatus) => OpResult;
  recordCommissionPayment: (
    id: string,
    payment: Omit<LocalPaymentEntry, 'id'>,
  ) => OpResult;
}

const initialDb = loadDatabase();

export const useVendoStore = create<VendoStoreState>((set, get) => {
  const commit = (next: VendoTrackDatabase) => {
    const stamped = { ...next, lastSavedAt: nowIso() };
    saveDatabase(stamped);
    set(stamped);
  };

  const snapshot = (): VendoTrackDatabase => {
    const s = get();
    return {
      schemaVersion: s.schemaVersion,
      seededAt: s.seededAt,
      lastSavedAt: s.lastSavedAt,
      activeRole: s.activeRole,
      sites: s.sites,
      slotTemplates: s.slotTemplates,
      machines: s.machines,
      products: s.products,
      machineSlots: s.machineSlots,
      routes: s.routes,
      visits: s.visits,
      stockLedger: s.stockLedger,
      sales: s.sales,
      tickets: s.tickets,
      commissions: s.commissions,
      activities: s.activities,
      settings: s.settings,
    };
  };

  return {
    ...initialDb,

    setActiveRole: (role) => {
      const db = snapshot();
      const next = {
        ...db,
        activeRole: role,
      };
      next.activities = appendActivity(
        next,
        'Session',
        'role_switch',
        'role',
        role,
        ROLE_CATALOG[role].shortLabel,
        `Switched demo session role to ${ROLE_CATALOG[role].label}.`,
      );
      commit(next);
    },

    toggleTheme: () => {
      const db = snapshot();
      const theme = db.settings.theme === 'dark' ? 'light' : 'dark';
      commit({ ...db, settings: { ...db.settings, theme } });
    },

    updateSettings: (patch) => {
      const db = snapshot();
      const nextSettings: AppSettings = {
        ...db.settings,
        ...patch,
        numbering: { ...db.settings.numbering, ...(patch.numbering ?? {}) },
        dictionaries: { ...db.settings.dictionaries, ...(patch.dictionaries ?? {}) },
        notifications: { ...db.settings.notifications, ...(patch.notifications ?? {}) },
      };
      const machines = syncMachineStatuses(
        db.machines,
        db.machineSlots,
        db.tickets,
        nextSettings.lowStockThresholdPct,
      );
      commit({
        ...db,
        settings: nextSettings,
        machines,
        activities: appendActivity(
          db,
          'Settings',
          'update',
          'settings',
          'app',
          'Settings',
          'Updated application configuration and business preferences.',
        ),
      });
      return { ok: true };
    },

    restoreDatabase: (incoming) => {
      commit({
        ...incoming,
        activities: appendActivity(
          incoming,
          'Data',
          'restore',
          'backup',
          'json',
          'Backup Restore',
          `Restored validated backup snapshot (${incoming.machines.length} machines, ${incoming.sales.length} sales records).`,
        ),
      });
      return { ok: true };
    },

    resetDemoData: () => {
      const fresh = createSeedDatabase();
      commit(fresh);
    },

    // --- Sites ---
    createSite: (input) => {
      const db = snapshot();
      const alias = input.alias.trim();
      if (!alias) return { ok: false, error: 'Site alias is required.' };
      if (db.sites.some((s) => s.alias.toLowerCase() === alias.toLowerCase())) {
        return { ok: false, error: `Site alias "${alias}" already exists.` };
      }
      const code = input.code?.trim() || createNextRef(db.settings.numbering.sitePrefix, db.sites.map((s) => s.code));
      if (db.sites.some((s) => s.code.toLowerCase() === code.toLowerCase())) {
        return { ok: false, error: `Site code "${code}" already exists.` };
      }
      const id = createId('site');
      const now = nowIso();
      const site: Site = { ...input, id, code, alias, createdAt: now, updatedAt: now };
      commit({
        ...db,
        sites: [site, ...db.sites],
        activities: appendActivity(db, 'Sites', 'create', 'site', id, code, `Created site "${alias}" (${input.city}).`),
      });
      return { ok: true, id };
    },

    updateSite: (id, patch) => {
      const db = snapshot();
      const target = db.sites.find((s) => s.id === id);
      if (!target) return { ok: false, error: 'Site not found.' };
      const updated: Site = { ...target, ...patch, updatedAt: nowIso() };
      commit({
        ...db,
        sites: db.sites.map((s) => (s.id === id ? updated : s)),
        activities: appendActivity(db, 'Sites', 'update', 'site', id, target.code, `Updated site "${updated.alias}".`),
      });
      return { ok: true, id };
    },

    archiveSite: (id) => {
      const db = snapshot();
      const target = db.sites.find((s) => s.id === id);
      if (!target) return { ok: false, error: 'Site not found.' };
      const hasActiveMachine = db.machines.some((m) => m.siteId === id && m.status !== 'archived' && m.status !== 'inactive');
      if (hasActiveMachine) {
        return { ok: false, error: 'Deactivate or archive active machines at this site first.' };
      }
      commit({
        ...db,
        sites: db.sites.map((s) => (s.id === id ? { ...s, status: 'archived', updatedAt: nowIso() } : s)),
        activities: appendActivity(db, 'Sites', 'archive', 'site', id, target.code, `Archived site "${target.alias}".`),
      });
      return { ok: true, id };
    },

    restoreSite: (id) => {
      const db = snapshot();
      const target = db.sites.find((s) => s.id === id);
      if (!target) return { ok: false, error: 'Site not found.' };
      commit({
        ...db,
        sites: db.sites.map((s) => (s.id === id ? { ...s, status: 'active', updatedAt: nowIso() } : s)),
        activities: appendActivity(db, 'Sites', 'restore', 'site', id, target.code, `Restored site "${target.alias}".`),
      });
      return { ok: true, id };
    },

    // --- Slot Templates ---
    createSlotTemplate: (input) => {
      const db = snapshot();
      if (!input.name.trim()) return { ok: false, error: 'Template name is required.' };
      const id = createId('tpl');
      const now = nowIso();
      const tpl: SlotTemplate = { ...input, id, createdAt: now, updatedAt: now };
      commit({
        ...db,
        slotTemplates: [...db.slotTemplates, tpl],
        activities: appendActivity(db, 'Machines', 'create_template', 'template', id, tpl.code, `Created slot template "${tpl.name}" (Rev ${tpl.revision}).`),
      });
      return { ok: true, id };
    },

    updateSlotTemplate: (id, patch) => {
      const db = snapshot();
      const target = db.slotTemplates.find((t) => t.id === id);
      if (!target) return { ok: false, error: 'Template not found.' };
      const nextRev = patch.slots ? target.revision + 1 : (patch.revision ?? target.revision);
      const updated: SlotTemplate = { ...target, ...patch, revision: nextRev, updatedAt: nowIso() };
      commit({
        ...db,
        slotTemplates: db.slotTemplates.map((t) => (t.id === id ? updated : t)),
        activities: appendActivity(db, 'Machines', 'update_template', 'template', id, target.code, `Updated template "${updated.name}" to Revision ${nextRev}.`),
      });
      return { ok: true, id };
    },

    // --- Machines ---
    createMachine: (input) => {
      const db = snapshot();
      const mid = input.machineId.trim().toUpperCase();
      if (!mid) return { ok: false, error: 'Machine ID is required.' };
      if (db.machines.some((m) => m.machineId.toUpperCase() === mid)) {
        return { ok: false, error: `Machine ID "${mid}" already exists.` };
      }
      const site = db.sites.find((s) => s.id === input.siteId);
      if (!site) return { ok: false, error: 'Selected site does not exist.' };
      const tpl = db.slotTemplates.find((t) => t.id === input.slotTemplateId);
      if (!tpl) return { ok: false, error: 'Selected slot template does not exist.' };

      const id = createId('mac');
      const now = nowIso();
      const machine: Machine = {
        ...input,
        id,
        machineId: mid,
        rows: tpl.rows,
        cols: tpl.cols,
        slotCount: tpl.slots.length,
        templateRevision: tpl.revision,
        createdAt: now,
        updatedAt: now,
      };
      const newSlots: MachineSlot[] = tpl.slots.map((ts) => ({
        id: createId('slot'),
        machineId: id,
        slotCode: ts.slotCode,
        row: ts.row,
        col: ts.col,
        productId: null,
        capacity: ts.defaultCapacity,
        filledCount: 0,
        price: 0,
        reorderThreshold: ts.defaultReorderThreshold,
        active: true,
        updatedAt: now,
      }));
      commit({
        ...db,
        machines: [machine, ...db.machines],
        machineSlots: [...db.machineSlots, ...newSlots],
        activities: appendActivity(
          db,
          'Machines',
          'create',
          'machine',
          id,
          mid,
          `Registered machine ${mid} at ${site.alias} with ${tpl.slots.length} slots (${tpl.name} Rev ${tpl.revision}).`,
        ),
      });
      return { ok: true, id };
    },

    updateMachine: (id, patch) => {
      const db = snapshot();
      const target = db.machines.find((m) => m.id === id);
      if (!target) return { ok: false, error: 'Machine not found.' };
      const updatedMachines = db.machines.map((m) =>
        m.id === id ? { ...m, ...patch, updatedAt: nowIso() } : m,
      );
      const synced = patch.status === 'inactive' || patch.status === 'archived'
        ? updatedMachines
        : syncMachineStatuses(updatedMachines, db.machineSlots, db.tickets, db.settings.lowStockThresholdPct);
      commit({
        ...db,
        machines: synced,
        activities: appendActivity(db, 'Machines', 'update', 'machine', id, target.machineId, `Updated machine profile ${target.machineId}.`),
      });
      return { ok: true, id };
    },

    archiveMachine: (id) => {
      const db = snapshot();
      const target = db.machines.find((m) => m.id === id);
      if (!target) return { ok: false, error: 'Machine not found.' };
      commit({
        ...db,
        machines: db.machines.map((m) => (m.id === id ? { ...m, status: 'archived', updatedAt: nowIso() } : m)),
        activities: appendActivity(db, 'Machines', 'archive', 'machine', id, target.machineId, `Archived machine ${target.machineId}.`),
      });
      return { ok: true, id };
    },

    restoreMachine: (id) => {
      const db = snapshot();
      const target = db.machines.find((m) => m.id === id);
      if (!target) return { ok: false, error: 'Machine not found.' };
      const machines = syncMachineStatuses(
        db.machines.map((m) => (m.id === id ? { ...m, status: 'active', updatedAt: nowIso() } : m)),
        db.machineSlots,
        db.tickets,
        db.settings.lowStockThresholdPct,
      );
      commit({
        ...db,
        machines,
        activities: appendActivity(db, 'Machines', 'restore', 'machine', id, target.machineId, `Restored machine ${target.machineId}.`),
      });
      return { ok: true, id };
    },

    // --- Products ---
    createProduct: (input) => {
      const db = snapshot();
      const sku = input.sku.trim().toUpperCase();
      if (!sku) return { ok: false, error: 'SKU is required.' };
      if (!input.name.trim()) return { ok: false, error: 'Product name is required.' };
      if (db.products.some((p) => p.sku.toUpperCase() === sku)) {
        return { ok: false, error: `SKU "${sku}" already exists.` };
      }
      if (input.defaultPrice < 0 || input.costPrice < 0 || input.warehouseAvailable < 0) {
        return { ok: false, error: 'Prices and stock counts cannot be negative.' };
      }
      const id = createId('prd');
      const now = nowIso();
      const product: Product = { ...input, id, sku, createdAt: now, updatedAt: now };
      const ledger = input.warehouseAvailable > 0
        ? [
            makeLedgerEntry(db.stockLedger, {
              scope: 'warehouse',
              productId: id,
              movementType: 'purchase_in',
              qtyDelta: input.warehouseAvailable,
              balanceAfter: input.warehouseAvailable,
              sourceRefType: 'product',
              sourceRefId: id,
              actorRole: db.activeRole,
              note: 'Opening warehouse balance on SKU creation.',
            }),
            ...db.stockLedger,
          ]
        : db.stockLedger;
      commit({
        ...db,
        products: [product, ...db.products],
        stockLedger: ledger,
        activities: appendActivity(db, 'Catalog', 'create', 'product', id, sku, `Added SKU ${sku} — ${product.name}.`),
      });
      return { ok: true, id };
    },

    updateProduct: (id, patch) => {
      const db = snapshot();
      const target = db.products.find((p) => p.id === id);
      if (!target) return { ok: false, error: 'Product not found.' };
      if (patch.defaultPrice !== undefined && patch.defaultPrice < 0) {
        return { ok: false, error: 'Selling price cannot be negative.' };
      }
      commit({
        ...db,
        products: db.products.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: nowIso() } : p)),
        activities: appendActivity(db, 'Catalog', 'update', 'product', id, target.sku, `Updated product ${target.sku}.`),
      });
      return { ok: true, id };
    },

    adjustWarehouseStock: (productId, deltaAvailable, movementType, note) => {
      const db = snapshot();
      const prod = db.products.find((p) => p.id === productId);
      if (!prod) return { ok: false, error: 'Product not found.' };
      const nextAvail = prod.warehouseAvailable + deltaAvailable;
      if (nextAvail < 0) {
        return { ok: false, error: `Insufficient warehouse stock (available: ${prod.warehouseAvailable}).` };
      }
      const nextDamaged = movementType === 'damaged_writeoff' && deltaAvailable < 0
        ? prod.warehouseDamaged + Math.abs(deltaAvailable)
        : prod.warehouseDamaged;
      const ledgerEntry = makeLedgerEntry(db.stockLedger, {
        scope: 'warehouse',
        productId,
        movementType,
        qtyDelta: deltaAvailable,
        balanceAfter: nextAvail,
        sourceRefType: 'manual',
        sourceRefId: productId,
        actorRole: db.activeRole,
        note: note || `Manual warehouse ${movementType.replace('_', ' ')}.`,
      });
      commit({
        ...db,
        products: db.products.map((p) =>
          p.id === productId
            ? { ...p, warehouseAvailable: nextAvail, warehouseDamaged: nextDamaged, updatedAt: nowIso() }
            : p,
        ),
        stockLedger: [ledgerEntry, ...db.stockLedger],
        activities: appendActivity(
          db,
          'Catalog',
          movementType,
          'product',
          productId,
          prod.sku,
          `Adjusted ${prod.sku} warehouse stock by ${deltaAvailable >= 0 ? '+' : ''}${deltaAvailable} (${note || 'no note'}).`,
        ),
      });
      return { ok: true };
    },

    // --- Machine Slots ---
    updateSlot: (slotId, patch) => {
      const db = snapshot();
      const slot = db.machineSlots.find((s) => s.id === slotId);
      if (!slot) return { ok: false, error: 'Slot not found.' };
      const nextCapacity = patch.capacity ?? slot.capacity;
      const nextFilled = patch.filledCount ?? slot.filledCount;
      const nextPrice = patch.price ?? slot.price;
      const nextProductId = patch.productId !== undefined ? patch.productId : slot.productId;

      if (nextCapacity < 1 || nextCapacity > 40) {
        return { ok: false, error: 'Slot capacity must be between 1 and 40 units.' };
      }
      if (nextFilled < 0 || nextFilled > nextCapacity) {
        return { ok: false, error: `Filled count must be between 0 and capacity (${nextCapacity}).` };
      }
      if (nextPrice < 0) return { ok: false, error: 'Price cannot be negative.' };
      if (nextProductId) {
        const prod = db.products.find((p) => p.id === nextProductId);
        if (!prod || !prod.active) {
          return { ok: false, error: 'Only active catalog products can be mapped to a slot.' };
        }
      }
      const nextSlots = db.machineSlots.map((s) =>
        s.id === slotId
          ? {
              ...s,
              ...patch,
              productId: nextProductId,
              capacity: nextCapacity,
              filledCount: nextFilled,
              price: nextPrice,
              updatedAt: nowIso(),
            }
          : s,
      );
      const machines = syncMachineStatuses(db.machines, nextSlots, db.tickets, db.settings.lowStockThresholdPct);
      const machine = db.machines.find((m) => m.id === slot.machineId);
      commit({
        ...db,
        machineSlots: nextSlots,
        machines,
        activities: appendActivity(
          db,
          'Slots',
          'update',
          'slot',
          slotId,
          `${machine?.machineId ?? 'VM'}:${slot.slotCode}`,
          `Updated slot ${slot.slotCode} on ${machine?.machineId ?? 'machine'}.`,
        ),
      });
      return { ok: true, id: slotId };
    },

    // --- Routes ---
    createRoute: (input) => {
      const db = snapshot();
      if (!input.name.trim()) return { ok: false, error: 'Route name is required.' };
      const code = createNextRef(db.settings.numbering.routePrefix, db.routes.map((r) => r.code));
      const id = createId('rt');
      const now = nowIso();
      const route: RefillRoute = { ...input, id, code, createdAt: now, updatedAt: now };
      commit({
        ...db,
        routes: [route, ...db.routes],
        activities: appendActivity(db, 'Routes', 'create', 'route', id, code, `Created route "${route.name}" (${route.machineIds.length} machines).`),
      });
      return { ok: true, id };
    },

    updateRoute: (id, patch) => {
      const db = snapshot();
      const target = db.routes.find((r) => r.id === id);
      if (!target) return { ok: false, error: 'Route not found.' };
      commit({
        ...db,
        routes: db.routes.map((r) => (r.id === id ? { ...r, ...patch, updatedAt: nowIso() } : r)),
        activities: appendActivity(db, 'Routes', 'update', 'route', id, target.code, `Updated route "${target.name}".`),
      });
      return { ok: true, id };
    },

    // --- Refill Visits (ATOMIC LEDGER) ---
    createVisit: (input) => {
      const db = snapshot();
      if (input.items.length === 0) {
        return { ok: false, error: 'Add at least one slot line item to the pick list.' };
      }
      // Validate planned quantities do not exceed slot capacity
      for (const item of input.items) {
        const slot = db.machineSlots.find((s) => s.id === item.slotId);
        if (!slot) return { ok: false, error: `Slot ${item.slotCode} not found.` };
        if (item.plannedUnits < 0) return { ok: false, error: 'Planned units cannot be negative.' };
        const maxLoad = slot.capacity - (item.openingCount - item.removedExpired);
        if (item.plannedUnits > maxLoad) {
          return {
            ok: false,
            error: `Slot ${slot.slotCode} planned units (${item.plannedUnits}) exceeds remaining capacity (${maxLoad}).`,
          };
        }
      }
      const refNo = createNextRef(db.settings.numbering.visitPrefix, db.visits.map((v) => v.refNo));
      const id = createId('vis');
      const now = nowIso();
      const visit: RefillVisit = {
        id,
        refNo,
        routeId: input.routeId,
        assignedWorker: input.assignedWorker,
        visitDate: input.visitDate,
        scheduledTime: input.scheduledTime,
        machineSequence: input.machineSequence,
        status: input.status ?? 'planned',
        items: input.items,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };
      commit({
        ...db,
        visits: [visit, ...db.visits],
        activities: appendActivity(
          db,
          'Refill Visits',
          'create',
          'visit',
          id,
          refNo,
          `Created refill visit ${refNo} with ${input.items.length} pick-list item(s).`,
        ),
      });
      return { ok: true, id };
    },

    updateVisit: (id, patch) => {
      const db = snapshot();
      const target = db.visits.find((v) => v.id === id);
      if (!target) return { ok: false, error: 'Visit not found.' };
      if (target.status === 'completed' || target.status === 'reversed') {
        return { ok: false, error: 'Completed or reversed visits cannot be edited directly.' };
      }
      commit({
        ...db,
        visits: db.visits.map((v) => (v.id === id ? { ...v, ...patch, updatedAt: nowIso() } : v)),
        activities: appendActivity(db, 'Refill Visits', 'update', 'visit', id, target.refNo, `Updated visit ${target.refNo}.`),
      });
      return { ok: true, id };
    },

    startVisit: (id) => {
      const db = snapshot();
      const target = db.visits.find((v) => v.id === id);
      if (!target) return { ok: false, error: 'Visit not found.' };
      if (target.status !== 'draft' && target.status !== 'planned') {
        return { ok: false, error: `Cannot start visit from "${target.status}" state.` };
      }
      commit({
        ...db,
        visits: db.visits.map((v) => (v.id === id ? { ...v, status: 'in_progress', updatedAt: nowIso() } : v)),
        activities: appendActivity(db, 'Refill Visits', 'start', 'visit', id, target.refNo, `Started refill visit ${target.refNo}.`),
      });
      return { ok: true, id };
    },

    completeVisit: (id) => {
      const db = snapshot();
      const visit = db.visits.find((v) => v.id === id);
      if (!visit) return { ok: false, error: 'Visit not found.' };
      if (visit.status === 'completed') return { ok: false, error: 'Visit is already completed.' };
      if (visit.status === 'reversed') return { ok: false, error: 'Reversed visit cannot be completed.' };

      // Work on cloned maps for atomic validation before committing
      const prodStock = new Map(db.products.map((p) => [p.id, { ...p }]));
      const slotMap = new Map(db.machineSlots.map((s) => [s.id, { ...s }]));
      const newLedger: StockLedgerEntry[] = [...db.stockLedger];
      const updatedItems: RefillVisitItem[] = [];
      const touchedMachineIds = new Set<string>();

      for (const item of visit.items) {
        const slot = slotMap.get(item.slotId);
        const prod = prodStock.get(item.productId);
        if (!slot) return { ok: false, error: `Slot ${item.slotCode} no longer exists.` };
        if (!prod) return { ok: false, error: `Product for slot ${item.slotCode} no longer exists.` };
        const loadQty = item.actualLoaded > 0 ? item.actualLoaded : item.plannedUnits;
        const opening = slot.filledCount;
        const check = validateSlotLoad({
          openingCount: opening,
          removedExpired: item.removedExpired,
          actualLoaded: loadQty,
          capacity: slot.capacity,
          warehouseAvailable: prod.warehouseAvailable,
        });
        if (!check.valid) {
          return { ok: false, error: `${slot.slotCode}: ${check.error}` };
        }
        // Apply atomically to temp copies
        prod.warehouseAvailable -= loadQty;
        prod.warehouseDispatched += loadQty;
        prod.updatedAt = nowIso();
        slot.filledCount = check.closingCount;
        slot.lastRestockedAt = nowIso();
        slot.updatedAt = nowIso();
        touchedMachineIds.add(slot.machineId);

        if (loadQty > 0) {
          newLedger.unshift(
            makeLedgerEntry(newLedger, {
              scope: 'warehouse',
              productId: prod.id,
              machineId: slot.machineId,
              slotCode: slot.slotCode,
              movementType: 'refill_dispatch',
              qtyDelta: -loadQty,
              balanceAfter: prod.warehouseAvailable,
              sourceRefType: 'visit',
              sourceRefId: visit.id,
              actorRole: db.activeRole,
              note: `Dispatched for ${visit.refNo} (${slot.slotCode})`,
            }),
          );
          newLedger.unshift(
            makeLedgerEntry(newLedger, {
              scope: 'slot',
              productId: prod.id,
              machineId: slot.machineId,
              slotCode: slot.slotCode,
              movementType: 'refill_load',
              qtyDelta: loadQty,
              balanceAfter: check.closingCount,
              sourceRefType: 'visit',
              sourceRefId: visit.id,
              actorRole: db.activeRole,
              note: `Loaded during ${visit.refNo}`,
            }),
          );
        }
        if (item.removedExpired > 0) {
          newLedger.unshift(
            makeLedgerEntry(newLedger, {
              scope: 'slot',
              productId: prod.id,
              machineId: slot.machineId,
              slotCode: slot.slotCode,
              movementType: 'expired_remove',
              qtyDelta: -item.removedExpired,
              balanceAfter: opening - item.removedExpired,
              sourceRefType: 'visit',
              sourceRefId: visit.id,
              actorRole: db.activeRole,
              note: `Expired units removed during ${visit.refNo}`,
            }),
          );
        }

        updatedItems.push({
          ...item,
          openingCount: opening,
          actualLoaded: loadQty,
          closingCount: check.closingCount,
        });
      }

      const now = nowIso();
      const today = now.slice(0, 10);
      const nextProducts = db.products.map((p) => prodStock.get(p.id) ?? p);
      const nextSlots = db.machineSlots.map((s) => slotMap.get(s.id) ?? s);
      const nextMachines = syncMachineStatuses(
        db.machines.map((m) => (touchedMachineIds.has(m.id) ? { ...m, lastRefillDate: today, updatedAt: now } : m)),
        nextSlots,
        db.tickets,
        db.settings.lowStockThresholdPct,
      );
      const totalLoaded = updatedItems.reduce((s, i) => s + i.actualLoaded, 0);
      const totalRemoved = updatedItems.reduce((s, i) => s + i.removedExpired, 0);

      commit({
        ...db,
        products: nextProducts,
        machineSlots: nextSlots,
        machines: nextMachines,
        stockLedger: newLedger,
        visits: db.visits.map((v) =>
          v.id === id
            ? {
                ...v,
                status: 'completed',
                items: updatedItems,
                completedTime: new Date().toTimeString().slice(0, 5),
                completedAt: now,
                approvedBy: ROLE_CATALOG[db.activeRole].demoUserName,
                updatedAt: now,
              }
            : v,
        ),
        activities: appendActivity(
          db,
          'Refill Visits',
          'complete',
          'visit',
          id,
          visit.refNo,
          `Completed ${visit.refNo}: loaded ${totalLoaded} unit(s), removed ${totalRemoved} expired. Warehouse & slot ledgers updated.`,
        ),
      });
      return { ok: true, id };
    },

    reverseVisit: (id, reason) => {
      const db = snapshot();
      const visit = db.visits.find((v) => v.id === id);
      if (!visit) return { ok: false, error: 'Visit not found.' };
      if (visit.status !== 'completed') return { ok: false, error: 'Only completed visits can be reversed.' };
      const prodStock = new Map(db.products.map((p) => [p.id, { ...p }]));
      const slotMap = new Map(db.machineSlots.map((s) => [s.id, { ...s }]));
      const newLedger: StockLedgerEntry[] = [...db.stockLedger];
      const now = nowIso();

      for (const item of visit.items) {
        const prod = prodStock.get(item.productId);
        const slot = slotMap.get(item.slotId);
        if (!prod || !slot) continue;
        prod.warehouseAvailable += item.actualLoaded;
        prod.warehouseDispatched = Math.max(0, prod.warehouseDispatched - item.actualLoaded);
        prod.updatedAt = now;
        slot.filledCount = Math.max(0, Math.min(slot.capacity, slot.filledCount - item.actualLoaded + item.removedExpired));
        slot.updatedAt = now;

        newLedger.unshift(
          makeLedgerEntry(newLedger, {
            scope: 'warehouse',
            productId: prod.id,
            machineId: slot.machineId,
            slotCode: slot.slotCode,
            movementType: 'reversal',
            qtyDelta: item.actualLoaded,
            balanceAfter: prod.warehouseAvailable,
            sourceRefType: 'reversal',
            sourceRefId: visit.id,
            actorRole: db.activeRole,
            note: `Reversed ${visit.refNo}: ${reason}`,
          }),
        );
      }
      const nextSlots = db.machineSlots.map((s) => slotMap.get(s.id) ?? s);
      const nextMachines = syncMachineStatuses(db.machines, nextSlots, db.tickets, db.settings.lowStockThresholdPct);

      commit({
        ...db,
        products: db.products.map((p) => prodStock.get(p.id) ?? p),
        machineSlots: nextSlots,
        machines: nextMachines,
        stockLedger: newLedger,
        visits: db.visits.map((v) =>
          v.id === id
            ? { ...v, status: 'reversed', reversedAt: now, reversalReason: reason, updatedAt: now }
            : v,
        ),
        activities: appendActivity(db, 'Refill Visits', 'reverse', 'visit', id, visit.refNo, `Reversed visit ${visit.refNo}. Reason: ${reason}`),
      });
      return { ok: true, id };
    },

    // --- Sales & Reconciliation ---
    recordSale: (input) => {
      const db = snapshot();
      const slot = db.machineSlots.find((s) => s.id === input.slotId);
      if (!slot || !slot.productId) return { ok: false, error: 'Select a valid configured slot.' };
      if (input.recordedSalesUnits < 0 || input.sellingRate < 0 || input.openingStock < 0 || input.actualClosing < 0) {
        return { ok: false, error: 'Quantities and rates cannot be negative.' };
      }
      const expectedClosing = calcExpectedClosing(
        input.openingStock,
        input.filledUnits,
        input.removedUnits,
        input.recordedSalesUnits,
      );
      if (expectedClosing < 0) {
        return { ok: false, error: 'Recorded sales + removed units exceed opening + filled stock.' };
      }
      const variance = calcVariance(input.actualClosing, expectedClosing);
      const grossAmount = calcGrossSales(input.recordedSalesUnits, input.sellingRate);
      const needsReview = variance !== 0 && db.settings.requireVarianceApproval;
      const status: SalesReconciliation['status'] = input.submitImmediately
        ? needsReview
          ? 'pending_review'
          : 'posted'
        : 'draft';

      const refNo = createNextRef(db.settings.numbering.salePrefix, db.sales.map((s) => s.refNo));
      const id = createId('sal');
      const now = nowIso();
      const record: SalesReconciliation = {
        id,
        refNo,
        machineId: input.machineId,
        slotId: slot.id,
        slotCode: slot.slotCode,
        productId: slot.productId,
        date: input.date,
        recordedSalesUnits: input.recordedSalesUnits,
        sellingRate: input.sellingRate,
        openingStock: input.openingStock,
        filledUnits: input.filledUnits,
        removedUnits: input.removedUnits,
        expectedClosing,
        actualClosing: input.actualClosing,
        variance,
        grossAmount,
        status,
        entrySource: 'manual_counter_entry',
        reviewedBy: status === 'posted' ? ROLE_CATALOG[db.activeRole].demoUserName : undefined,
        postedAt: status === 'posted' ? now : undefined,
        notes: input.notes,
        createdAt: now,
        updatedAt: now,
      };

      let nextSlots = db.machineSlots;
      let nextLedger = db.stockLedger;
      if (status === 'posted') {
        nextSlots = db.machineSlots.map((s) =>
          s.id === slot.id ? { ...s, filledCount: Math.min(s.capacity, Math.max(0, input.actualClosing)), updatedAt: now } : s,
        );
        nextLedger = [
          makeLedgerEntry(db.stockLedger, {
            scope: 'slot',
            productId: slot.productId,
            machineId: input.machineId,
            slotCode: slot.slotCode,
            movementType: 'sale_record',
            qtyDelta: -input.recordedSalesUnits,
            balanceAfter: Math.min(slot.capacity, Math.max(0, input.actualClosing)),
            sourceRefType: 'sale',
            sourceRefId: id,
            actorRole: db.activeRole,
            note: `Posted manual sales counter ${refNo} (${input.recordedSalesUnits} units)`,
          }),
          ...db.stockLedger,
        ];
      }
      const nextMachines = syncMachineStatuses(db.machines, nextSlots, db.tickets, db.settings.lowStockThresholdPct);

      commit({
        ...db,
        sales: [record, ...db.sales],
        machineSlots: nextSlots,
        machines: nextMachines,
        stockLedger: nextLedger,
        activities: appendActivity(
          db,
          'Sales & Reconciliation',
          status === 'posted' ? 'post' : status === 'pending_review' ? 'flag_review' : 'draft',
          'sale',
          id,
          refNo,
          `Recorded ${input.recordedSalesUnits} units on ${slot.slotCode} (${db.settings.currencySymbol}${grossAmount}) — ${status.replace('_', ' ')}.`,
        ),
      });
      return { ok: true, id };
    },

    approveSale: (id, reviewNote) => {
      const db = snapshot();
      const sale = db.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Sales record not found.' };
      if (sale.status === 'posted' || sale.status === 'reversed') {
        return { ok: false, error: `Cannot approve record in "${sale.status}" state.` };
      }
      const now = nowIso();
      const nextSlots = db.machineSlots.map((s) =>
        s.id === sale.slotId ? { ...s, filledCount: Math.min(s.capacity, Math.max(0, sale.actualClosing)), updatedAt: now } : s,
      );
      const nextLedger = [
        makeLedgerEntry(db.stockLedger, {
          scope: 'slot',
          productId: sale.productId,
          machineId: sale.machineId,
          slotCode: sale.slotCode,
          movementType: 'sale_record',
          qtyDelta: -sale.recordedSalesUnits,
          balanceAfter: Math.max(0, sale.actualClosing),
          sourceRefType: 'sale',
          sourceRefId: sale.id,
          actorRole: db.activeRole,
          note: `Approved & posted ${sale.refNo}`,
        }),
        ...db.stockLedger,
      ];
      const nextMachines = syncMachineStatuses(db.machines, nextSlots, db.tickets, db.settings.lowStockThresholdPct);
      commit({
        ...db,
        sales: db.sales.map((s) =>
          s.id === id
            ? {
                ...s,
                status: 'posted',
                reviewedBy: ROLE_CATALOG[db.activeRole].demoUserName,
                reviewNote: reviewNote ?? s.reviewNote,
                postedAt: now,
                updatedAt: now,
              }
            : s,
        ),
        machineSlots: nextSlots,
        machines: nextMachines,
        stockLedger: nextLedger,
        activities: appendActivity(db, 'Sales & Reconciliation', 'approve', 'sale', id, sale.refNo, `Approved and posted sales record ${sale.refNo}.`),
      });
      return { ok: true, id };
    },

    rejectSale: (id, reviewNote) => {
      const db = snapshot();
      const sale = db.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Sales record not found.' };
      if (sale.status === 'posted' || sale.status === 'reversed') {
        return { ok: false, error: 'Posted records must be reversed instead of rejected.' };
      }
      commit({
        ...db,
        sales: db.sales.map((s) =>
          s.id === id
            ? {
                ...s,
                status: 'rejected',
                reviewedBy: ROLE_CATALOG[db.activeRole].demoUserName,
                reviewNote,
                updatedAt: nowIso(),
              }
            : s,
        ),
        activities: appendActivity(db, 'Sales & Reconciliation', 'reject', 'sale', id, sale.refNo, `Rejected sales record ${sale.refNo}: ${reviewNote}`),
      });
      return { ok: true, id };
    },

    reverseSale: (id, reason) => {
      const db = snapshot();
      const sale = db.sales.find((s) => s.id === id);
      if (!sale) return { ok: false, error: 'Sales record not found.' };
      if (sale.status !== 'posted') return { ok: false, error: 'Only posted sales records can be reversed.' };
      const now = nowIso();
      commit({
        ...db,
        sales: db.sales.map((s) =>
          s.id === id ? { ...s, status: 'reversed', reviewNote: `Reversed: ${reason}`, updatedAt: now } : s,
        ),
        stockLedger: [
          makeLedgerEntry(db.stockLedger, {
            scope: 'slot',
            productId: sale.productId,
            machineId: sale.machineId,
            slotCode: sale.slotCode,
            movementType: 'reversal',
            qtyDelta: sale.recordedSalesUnits,
            balanceAfter: sale.openingStock,
            sourceRefType: 'reversal',
            sourceRefId: sale.id,
            actorRole: db.activeRole,
            note: `Reversed posted sale ${sale.refNo}: ${reason}`,
          }),
          ...db.stockLedger,
        ],
        activities: appendActivity(db, 'Sales & Reconciliation', 'reverse', 'sale', id, sale.refNo, `Reversed posted sales record ${sale.refNo}: ${reason}`),
      });
      return { ok: true, id };
    },

    // --- Maintenance Tickets ---
    createTicket: (input) => {
      const db = snapshot();
      const machine = db.machines.find((m) => m.id === input.machineId);
      if (!machine) return { ok: false, error: 'Select a valid machine.' };
      const ticketNo = createNextRef(db.settings.numbering.ticketPrefix, db.tickets.map((t) => t.ticketNo));
      const id = createId('tkt');
      const now = nowIso();
      const ticket: MaintenanceTicket = {
        id,
        ticketNo,
        machineId: input.machineId,
        faultLabel: input.faultLabel,
        severity: input.severity,
        markOutOfService: input.markOutOfService,
        reportedTime: now,
        scheduledTime: input.scheduledTime,
        downtimeHours: 0,
        technician: input.technician,
        partsUsed: [],
        partsCost: 0,
        stage: input.scheduledTime ? 'scheduled' : 'reported',
        completionNote: input.completionNote ?? '',
        reopenedCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      const nextTickets = [ticket, ...db.tickets];
      const nextMachines = syncMachineStatuses(db.machines, db.machineSlots, nextTickets, db.settings.lowStockThresholdPct);
      commit({
        ...db,
        tickets: nextTickets,
        machines: nextMachines,
        activities: appendActivity(
          db,
          'Maintenance',
          'create',
          'ticket',
          id,
          ticketNo,
          `Opened ${ticketNo} on ${machine.machineId} (${input.faultLabel})${input.markOutOfService ? ' — marked out of service' : ''}.`,
        ),
      });
      return { ok: true, id };
    },

    updateTicket: (id, patch) => {
      const db = snapshot();
      const target = db.tickets.find((t) => t.id === id);
      if (!target) return { ok: false, error: 'Ticket not found.' };
      const now = nowIso();
      const nextParts = patch.partsUsed ?? target.partsUsed;
      const partsCost = roundCurrency(nextParts.reduce((s, p) => s + p.qty * p.unitCost, 0));
      const nextStage = patch.stage ?? target.stage;
      const closing = (nextStage === 'resolved' || nextStage === 'closed') && !target.resolvedTime;
      const resolvedTime = closing ? now : target.resolvedTime;
      const downtimeHours = patch.downtimeHours !== undefined
        ? patch.downtimeHours
        : closing
          ? hoursBetween(target.reportedTime, now)
          : target.downtimeHours;

      const updated: MaintenanceTicket = {
        ...target,
        ...patch,
        partsUsed: nextParts,
        partsCost,
        stage: nextStage,
        resolvedTime,
        downtimeHours,
        updatedAt: now,
      };
      const nextTickets = db.tickets.map((t) => (t.id === id ? updated : t));
      const nextMachines = syncMachineStatuses(
        db.machines.map((m) => (m.id === target.machineId && closing ? { ...m, lastServiceDate: now.slice(0, 10) } : m)),
        db.machineSlots,
        nextTickets,
        db.settings.lowStockThresholdPct,
      );
      commit({
        ...db,
        tickets: nextTickets,
        machines: nextMachines,
        activities: appendActivity(
          db,
          'Maintenance',
          nextStage,
          'ticket',
          id,
          target.ticketNo,
          `Updated ${target.ticketNo} to stage "${nextStage.replace('_', ' ')}".`,
        ),
      });
      return { ok: true, id };
    },

    reopenTicket: (id, note) => {
      const db = snapshot();
      const target = db.tickets.find((t) => t.id === id);
      if (!target) return { ok: false, error: 'Ticket not found.' };
      const now = nowIso();
      const nextTickets = db.tickets.map((t) =>
        t.id === id
          ? {
              ...t,
              stage: 'reported' as TicketStage,
              resolvedTime: undefined,
              reopenedCount: t.reopenedCount + 1,
              completionNote: note ? `${t.completionNote}\n[Reopened] ${note}` : t.completionNote,
              updatedAt: now,
            }
          : t,
      );
      const nextMachines = syncMachineStatuses(db.machines, db.machineSlots, nextTickets, db.settings.lowStockThresholdPct);
      commit({
        ...db,
        tickets: nextTickets,
        machines: nextMachines,
        activities: appendActivity(db, 'Maintenance', 'reopen', 'ticket', id, target.ticketNo, `Reopened ticket ${target.ticketNo}.`),
      });
      return { ok: true, id };
    },

    // --- Site Commission Statements ---
    generateCommissionStatement: (input) => {
      const db = snapshot();
      const site = db.sites.find((s) => s.id === input.siteId);
      if (!site) return { ok: false, error: 'Selected site not found.' };
      if (!/^\d{4}-\d{2}$/.test(input.period)) {
        return { ok: false, error: 'Period must be YYYY-MM format.' };
      }
      const dup = db.commissions.find(
        (c) =>
          c.siteId === input.siteId &&
          c.machineId === input.machineId &&
          c.period === input.period &&
          c.status !== 'reversed',
      );
      if (dup) {
        return { ok: false, error: `A statement (${dup.refNo}) already exists for this site and period.` };
      }
      const eligibleMachineIds = new Set(
        input.machineId === 'ALL'
          ? db.machines.filter((m) => m.siteId === site.id).map((m) => m.id)
          : [input.machineId],
      );
      const salesAmount = roundCurrency(
        db.sales
          .filter(
            (s) =>
              s.status === 'posted' &&
              eligibleMachineIds.has(s.machineId) &&
              s.date.startsWith(input.period),
          )
          .reduce((sum, s) => sum + s.grossAmount, 0),
      );
      const expenseAmount = roundCurrency(Math.max(0, input.expenseAmount ?? 0));
      const commissionPayable = calcCommissionPayable(
        site.commissionRuleType,
        salesAmount,
        site.commissionRatePct,
        site.fixedMonthlyRent,
      );
      const netBalance = calcNetCommissionBalance(commissionPayable, expenseAmount, 0);
      const [y, m] = input.period.split('-').map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const refNo = createNextRef(db.settings.numbering.commissionPrefix, db.commissions.map((c) => c.refNo));
      const id = createId('com');
      const now = nowIso();
      const stmt: SiteCommissionStatement = {
        id,
        refNo,
        siteId: site.id,
        machineId: input.machineId,
        period: input.period,
        periodStart: `${input.period}-01`,
        periodEnd: `${input.period}-${String(lastDay).padStart(2, '0')}`,
        salesAmount,
        agreementRuleType: site.commissionRuleType,
        agreementRuleLabel: buildCommissionRuleLabel(
          site.commissionRuleType,
          site.commissionRatePct,
          site.fixedMonthlyRent,
          db.settings.currencySymbol,
        ),
        commissionRatePct: site.commissionRatePct,
        fixedRentSnapshot: site.fixedMonthlyRent,
        commissionPayable,
        paidAmount: 0,
        expenseAmount,
        netBalance,
        status: 'draft',
        paymentHistory: [],
        notes: input.notes ?? `Generated from posted ${input.period} sales.`,
        createdAt: now,
        updatedAt: now,
      };
      commit({
        ...db,
        commissions: [stmt, ...db.commissions],
        activities: appendActivity(
          db,
          'Site Accounts',
          'generate',
          'commission',
          id,
          refNo,
          `Generated commission statement ${refNo} for ${site.alias} (${input.period}): ${db.settings.currencySymbol}${commissionPayable}.`,
        ),
      });
      return { ok: true, id };
    },

    updateCommissionStatus: (id, status) => {
      const db = snapshot();
      const target = db.commissions.find((c) => c.id === id);
      if (!target) return { ok: false, error: 'Commission statement not found.' };
      commit({
        ...db,
        commissions: db.commissions.map((c) => (c.id === id ? { ...c, status, updatedAt: nowIso() } : c)),
        activities: appendActivity(db, 'Site Accounts', status, 'commission', id, target.refNo, `Moved ${target.refNo} to "${status}".`),
      });
      return { ok: true, id };
    },

    recordCommissionPayment: (id, payment) => {
      const db = snapshot();
      const target = db.commissions.find((c) => c.id === id);
      if (!target) return { ok: false, error: 'Commission statement not found.' };
      if (payment.amount <= 0) return { ok: false, error: 'Payment amount must be greater than zero.' };
      if (target.status === 'reversed') return { ok: false, error: 'Cannot pay a reversed statement.' };
      const entry: LocalPaymentEntry = { ...payment, id: createId('pay') };
      const paidAmount = roundCurrency(target.paidAmount + payment.amount);
      const netBalance = calcNetCommissionBalance(target.commissionPayable, target.expenseAmount, paidAmount);
      const status: CommissionStatus = netBalance <= 0 ? 'settled' : 'posted';
      commit({
        ...db,
        commissions: db.commissions.map((c) =>
          c.id === id
            ? {
                ...c,
                paidAmount,
                netBalance,
                status,
                paymentHistory: [...c.paymentHistory, entry],
                updatedAt: nowIso(),
              }
            : c,
        ),
        activities: appendActivity(
          db,
          'Site Accounts',
          'payment_demo',
          'commission',
          id,
          target.refNo,
          `Recorded local demo payment of ${db.settings.currencySymbol}${payment.amount} against ${target.refNo}.`,
        ),
      });
      return { ok: true, id };
    },
  };
});
