import { z } from 'zod';
import type { VendoTrackDatabase } from '../domain/types';
import { createSeedDatabase, SCHEMA_VERSION } from './seed';

export const STORAGE_KEY = 'leo_vendotrack_db_v1';

const backupSchema = z.object({
  schemaVersion: z.number().int().positive(),
  seededAt: z.string(),
  lastSavedAt: z.string(),
  activeRole: z.enum(['owner', 'refill_worker', 'service_technician', 'stock_clerk', 'site_manager']),
  sites: z.array(z.object({ id: z.string(), code: z.string(), alias: z.string() }).passthrough()),
  slotTemplates: z.array(z.object({ id: z.string(), code: z.string() }).passthrough()),
  machines: z.array(z.object({ id: z.string(), machineId: z.string(), siteId: z.string() }).passthrough()),
  products: z.array(z.object({ id: z.string(), sku: z.string(), name: z.string() }).passthrough()),
  machineSlots: z.array(z.object({ id: z.string(), machineId: z.string(), slotCode: z.string() }).passthrough()),
  routes: z.array(z.object({ id: z.string(), code: z.string() }).passthrough()),
  visits: z.array(z.object({ id: z.string(), refNo: z.string(), routeId: z.string() }).passthrough()),
  stockLedger: z.array(z.object({ id: z.string(), productId: z.string() }).passthrough()),
  sales: z.array(z.object({ id: z.string(), refNo: z.string(), machineId: z.string() }).passthrough()),
  tickets: z.array(z.object({ id: z.string(), ticketNo: z.string(), machineId: z.string() }).passthrough()),
  commissions: z.array(z.object({ id: z.string(), refNo: z.string(), siteId: z.string() }).passthrough()),
  activities: z.array(z.object({ id: z.string() }).passthrough()),
  settings: z.object({ businessName: z.string() }).passthrough(),
});

export interface ValidationResult {
  valid: boolean;
  data?: VendoTrackDatabase;
  errors: string[];
  summary?: {
    sites: number;
    machines: number;
    products: number;
    slots: number;
    visits: number;
    sales: number;
    tickets: number;
    commissions: number;
  };
}

export function validateBackupPayload(raw: unknown): ValidationResult {
  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((i) => `${i.path.join('.') || 'root'}: ${i.message}`),
    };
  }
  const db = parsed.data as unknown as VendoTrackDatabase;
  const errors: string[] = [];

  if (db.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`Unsupported schemaVersion ${db.schemaVersion} (expected ${SCHEMA_VERSION}).`);
  }

  const siteIds = new Set(db.sites.map((s) => s.id));
  const machineIds = new Set(db.machines.map((m) => m.id));
  const productIds = new Set(db.products.map((p) => p.id));

  for (const m of db.machines) {
    if (!siteIds.has(m.siteId)) errors.push(`Machine ${m.machineId} references missing site ${m.siteId}.`);
  }
  for (const slot of db.machineSlots) {
    if (!machineIds.has(slot.machineId)) errors.push(`Slot ${slot.slotCode} references missing machine ${slot.machineId}.`);
    if (slot.productId && !productIds.has(slot.productId)) {
      errors.push(`Slot ${slot.slotCode} references missing product ${slot.productId}.`);
    }
  }
  for (const t of db.tickets) {
    if (!machineIds.has(t.machineId)) errors.push(`Ticket ${t.ticketNo} references missing machine ${t.machineId}.`);
  }
  for (const c of db.commissions) {
    if (!siteIds.has(c.siteId)) errors.push(`Commission ${c.refNo} references missing site ${c.siteId}.`);
  }

  if (errors.length > 0) {
    return { valid: false, errors: errors.slice(0, 12) };
  }

  return {
    valid: true,
    data: db,
    errors: [],
    summary: {
      sites: db.sites.length,
      machines: db.machines.length,
      products: db.products.length,
      slots: db.machineSlots.length,
      visits: db.visits.length,
      sales: db.sales.length,
      tickets: db.tickets.length,
      commissions: db.commissions.length,
    },
  };
}

export function loadDatabase(): VendoTrackDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDatabase();
      saveDatabase(seed);
      return seed;
    }
    const parsed = JSON.parse(raw);
    const result = validateBackupPayload(parsed);
    if (result.valid && result.data) {
      return result.data;
    }
  } catch {
    // Fallback to seed if storage is corrupted or unavailable
  }
  const seed = createSeedDatabase();
  saveDatabase(seed);
  return seed;
}

export function saveDatabase(db: VendoTrackDatabase): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Ignore quota errors gracefully in demo mode
  }
}

export function clearDatabase(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
