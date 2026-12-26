import { describe, expect, it } from 'vitest';
import {
  calcCommissionPayable,
  calcExpectedClosing,
  calcGrossSales,
  calcNetCommissionBalance,
  calcVariance,
  deriveMachineOperationalStatus,
  validateSlotLoad,
} from './rules';
import { createSeedDatabase } from '../data/seed';
import { validateBackupPayload } from '../data/storage';

describe('LEO VendoTrack domain rules', () => {
  it('validates slot load capacity and warehouse stock strictly', () => {
    const ok = validateSlotLoad({
      openingCount: 4,
      removedExpired: 1,
      actualLoaded: 8,
      capacity: 12,
      warehouseAvailable: 20,
    });
    expect(ok.valid).toBe(true);
    expect(ok.closingCount).toBe(11);

    const overCap = validateSlotLoad({
      openingCount: 6,
      removedExpired: 0,
      actualLoaded: 8,
      capacity: 12,
      warehouseAvailable: 20,
    });
    expect(overCap.valid).toBe(false);
    expect(overCap.error).toMatch(/exceeds slot capacity/i);

    const lowWh = validateSlotLoad({
      openingCount: 2,
      removedExpired: 0,
      actualLoaded: 8,
      capacity: 12,
      warehouseAvailable: 5,
    });
    expect(lowWh.valid).toBe(false);
    expect(lowWh.error).toMatch(/Insufficient warehouse stock/i);
  });

  it('reconciles expected closing stock, variance and gross sales accurately', () => {
    const expected = calcExpectedClosing(12, 4, 1, 9);
    expect(expected).toBe(6);
    expect(calcVariance(6, expected)).toBe(0);
    expect(calcVariance(5, expected)).toBe(-1);
    expect(calcGrossSales(9, 45)).toBe(405);
  });

  it('calculates percentage, fixed rent, hybrid commissions and net balance', () => {
    expect(calcCommissionPayable('percentage', 10000, 12, 0)).toBe(1200);
    expect(calcCommissionPayable('fixed_rent', 10000, 12, 6000)).toBe(6000);
    expect(calcCommissionPayable('hybrid', 10000, 8, 2500)).toBe(3300);
    expect(calcNetCommissionBalance(3300, 300, 1000)).toBe(2000);
  });

  it('derives machine maintenance status when out-of-service ticket is open', () => {
    const db = createSeedDatabase();
    const m4 = db.machines.find((m) => m.id === 'mac_4')!;
    const status = deriveMachineOperationalStatus(
      m4,
      db.machineSlots,
      db.tickets,
      db.settings.lowStockThresholdPct,
    );
    expect(status).toBe('maintenance');

    const closedTickets = db.tickets.map((t) =>
      t.machineId === 'mac_4' ? { ...t, stage: 'closed' as const } : t,
    );
    const recovered = deriveMachineOperationalStatus(
      { ...m4, status: 'active' },
      db.machineSlots,
      closedTickets,
      db.settings.lowStockThresholdPct,
    );
    expect(recovered).not.toBe('maintenance');
  });

  it('validates seed backup payload and rejects broken foreign keys', () => {
    const db = createSeedDatabase();
    const good = validateBackupPayload(db);
    expect(good.valid).toBe(true);
    expect(good.summary?.machines).toBe(12);

    const broken = {
      ...db,
      machines: db.machines.map((m, i) => (i === 0 ? { ...m, siteId: 'missing_site' } : m)),
    };
    const bad = validateBackupPayload(broken);
    expect(bad.valid).toBe(false);
    expect(bad.errors.length).toBeGreaterThan(0);
  });
});
