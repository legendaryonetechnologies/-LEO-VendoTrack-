import type {
  CommissionRuleType,
  Machine,
  MachineSlot,
  MaintenanceTicket,
  SalesReconciliation,
} from './types';

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calcExpectedClosing(
  openingStock: number,
  filledUnits: number,
  removedUnits: number,
  recordedSalesUnits: number,
): number {
  return openingStock + filledUnits - removedUnits - recordedSalesUnits;
}

export function calcVariance(actualClosing: number, expectedClosing: number): number {
  return actualClosing - expectedClosing;
}

export function calcGrossSales(recordedSalesUnits: number, sellingRate: number): number {
  return roundCurrency(Math.max(0, recordedSalesUnits) * Math.max(0, sellingRate));
}

export function calcCommissionPayable(
  ruleType: CommissionRuleType,
  salesAmount: number,
  commissionRatePct: number,
  fixedMonthlyRent: number,
): number {
  const safeSales = Math.max(0, salesAmount);
  const safePct = Math.max(0, commissionRatePct);
  const safeRent = Math.max(0, fixedMonthlyRent);
  if (ruleType === 'fixed_rent') {
    return roundCurrency(safeRent);
  }
  if (ruleType === 'hybrid') {
    return roundCurrency(safeRent + (safeSales * safePct) / 100);
  }
  return roundCurrency((safeSales * safePct) / 100);
}

export function calcNetCommissionBalance(
  commissionPayable: number,
  expenseAmount: number,
  paidAmount: number,
): number {
  return roundCurrency(Math.max(0, commissionPayable - expenseAmount) - Math.max(0, paidAmount));
}

export function isSlotLowStock(slot: MachineSlot, lowStockThresholdPct = 30): boolean {
  if (!slot.active || !slot.productId || slot.capacity <= 0) return false;
  const threshold = Math.max(slot.reorderThreshold, Math.ceil((slot.capacity * lowStockThresholdPct) / 100));
  return slot.filledCount <= threshold;
}

export function getMachineFillSummary(slots: MachineSlot[]) {
  const activeSlots = slots.filter((s) => s.active && s.productId);
  const totalCapacity = activeSlots.reduce((sum, s) => sum + s.capacity, 0);
  const totalFilled = activeSlots.reduce((sum, s) => sum + s.filledCount, 0);
  const fillPct = totalCapacity > 0 ? Math.round((totalFilled / totalCapacity) * 100) : 0;
  const lowSlots = activeSlots.filter((s) => s.filledCount <= s.reorderThreshold).length;
  const emptySlots = activeSlots.filter((s) => s.filledCount === 0).length;
  return {
    activeSlotCount: activeSlots.length,
    totalCapacity,
    totalFilled,
    fillPct,
    lowSlots,
    emptySlots,
    neededUnits: Math.max(0, totalCapacity - totalFilled),
  };
}

export function deriveMachineOperationalStatus(
  machine: Machine,
  slots: MachineSlot[],
  openTickets: MaintenanceTicket[],
  lowStockThresholdPct = 30,
): Machine['status'] {
  if (machine.status === 'archived' || machine.status === 'inactive') return machine.status;
  const hasOutOfService = openTickets.some(
    (t) =>
      t.machineId === machine.id &&
      t.markOutOfService &&
      t.stage !== 'resolved' &&
      t.stage !== 'closed',
  );
  if (hasOutOfService) return 'maintenance';
  const lowCount = slots.filter((s) => s.machineId === machine.id && isSlotLowStock(s, lowStockThresholdPct)).length;
  if (lowCount > 0) return 'low_stock';
  return 'active';
}

export function validateSlotLoad(params: {
  openingCount: number;
  removedExpired: number;
  actualLoaded: number;
  capacity: number;
  warehouseAvailable: number;
}): { valid: boolean; error?: string; closingCount: number } {
  const { openingCount, removedExpired, actualLoaded, capacity, warehouseAvailable } = params;
  if (openingCount < 0 || removedExpired < 0 || actualLoaded < 0) {
    return { valid: false, error: 'Quantities cannot be negative.', closingCount: 0 };
  }
  if (removedExpired > openingCount) {
    return {
      valid: false,
      error: `Cannot remove ${removedExpired} expired units when opening count is ${openingCount}.`,
      closingCount: 0,
    };
  }
  const closingCount = openingCount - removedExpired + actualLoaded;
  if (closingCount > capacity) {
    return {
      valid: false,
      error: `Closing count (${closingCount}) exceeds slot capacity (${capacity}). Max loadable is ${capacity - (openingCount - removedExpired)}.`,
      closingCount,
    };
  }
  if (actualLoaded > warehouseAvailable) {
    return {
      valid: false,
      error: `Insufficient warehouse stock. Requested ${actualLoaded}, available ${warehouseAvailable}.`,
      closingCount,
    };
  }
  return { valid: true, closingCount };
}

export function buildSalesMetrics(sales: SalesReconciliation[]) {
  const posted = sales.filter((s) => s.status === 'posted');
  const pendingReview = sales.filter((s) => s.status === 'pending_review');
  const totalRevenue = roundCurrency(posted.reduce((sum, s) => sum + s.grossAmount, 0));
  const totalUnits = posted.reduce((sum, s) => sum + s.recordedSalesUnits, 0);
  const totalVarianceUnits = posted.reduce((sum, s) => sum + Math.abs(s.variance), 0);
  return {
    postedCount: posted.length,
    pendingReviewCount: pendingReview.length,
    totalRevenue,
    totalUnits,
    totalVarianceUnits,
  };
}

export function buildCommissionRuleLabel(
  ruleType: CommissionRuleType,
  ratePct: number,
  fixedRent: number,
  symbol = '₹',
): string {
  if (ruleType === 'fixed_rent') return `Fixed ${symbol}${fixedRent.toLocaleString('en-IN')}/mo`;
  if (ruleType === 'hybrid') {
    return `${symbol}${fixedRent.toLocaleString('en-IN')} + ${ratePct}% sales`;
  }
  return `${ratePct}% of posted sales`;
}
