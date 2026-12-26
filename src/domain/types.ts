export const ROLE_IDS = [
  'owner',
  'refill_worker',
  'service_technician',
  'stock_clerk',
  'site_manager',
] as const;

export type RoleId = (typeof ROLE_IDS)[number];

export type SiteStatus = 'active' | 'inactive' | 'archived';
export type MachineStatus = 'active' | 'low_stock' | 'maintenance' | 'inactive' | 'archived';
export type VisitStatus = 'draft' | 'planned' | 'in_progress' | 'completed' | 'reversed';
export type SalesStatus = 'draft' | 'pending_review' | 'posted' | 'rejected' | 'reversed';
export type TicketStage = 'reported' | 'diagnosed' | 'scheduled' | 'in_progress' | 'resolved' | 'closed';
export type TicketSeverity = 'low' | 'medium' | 'high' | 'critical';
export type CommissionStatus = 'draft' | 'reviewed' | 'posted' | 'settled' | 'reversed';
export type CommissionRuleType = 'percentage' | 'fixed_rent' | 'hybrid';
export type RouteCadence = 'daily' | 'alternate' | 'twice_weekly' | 'weekly';

export interface Site {
  id: string;
  code: string;
  alias: string;
  addressLabel: string;
  fullAddress: string;
  city: string;
  state: string;
  locationContact: string;
  contactPhone: string;
  contactEmail: string;
  commissionRuleType: CommissionRuleType;
  commissionRatePct: number;
  fixedMonthlyRent: number;
  commissionTerms: string;
  status: SiteStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SlotTemplateItem {
  slotCode: string;
  row: number;
  col: number;
  defaultCapacity: number;
  defaultReorderThreshold: number;
  zone: 'ambient' | 'chilled' | 'snack';
}

export interface SlotTemplate {
  id: string;
  code: string;
  name: string;
  modelLabel: string;
  revision: number;
  rows: number;
  cols: number;
  slots: SlotTemplateItem[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Machine {
  id: string;
  machineId: string;
  siteId: string;
  modelLabel: string;
  serialNo: string;
  slotTemplateId: string;
  templateRevision: number;
  rows: number;
  cols: number;
  slotCount: number;
  installDate: string;
  status: MachineStatus;
  commissionTerms: string;
  lastRefillDate?: string;
  lastServiceDate?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  shelfLifeDays: number;
  costPrice: number;
  defaultPrice: number;
  reorderThreshold: number;
  warehouseAvailable: number;
  warehouseReserved: number;
  warehouseDispatched: number;
  warehouseReturned: number;
  warehouseDamaged: number;
  active: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface MachineSlot {
  id: string;
  machineId: string;
  slotCode: string;
  row: number;
  col: number;
  productId: string | null;
  capacity: number;
  filledCount: number;
  price: number;
  reorderThreshold: number;
  active: boolean;
  lastRestockedAt?: string;
  updatedAt: string;
}

export interface RefillRoute {
  id: string;
  code: string;
  name: string;
  assignedWorker: string;
  workerPhone: string;
  machineIds: string[];
  cadence: RouteCadence;
  active: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefillVisitItem {
  id: string;
  machineId: string;
  slotId: string;
  slotCode: string;
  productId: string;
  openingCount: number;
  plannedUnits: number;
  actualLoaded: number;
  removedExpired: number;
  closingCount: number;
  unitPriceSnapshot: number;
  warehouseBatchRef: string;
  note: string;
}

export interface RefillVisit {
  id: string;
  refNo: string;
  routeId: string;
  assignedWorker: string;
  visitDate: string;
  scheduledTime: string;
  completedTime?: string;
  machineSequence: string[];
  status: VisitStatus;
  items: RefillVisitItem[];
  notes: string;
  approvedBy?: string;
  completedAt?: string;
  reversedAt?: string;
  reversalReason?: string;
  createdAt: string;
  updatedAt: string;
}

export type StockMovementType =
  | 'purchase_in'
  | 'refill_reserve'
  | 'refill_dispatch'
  | 'refill_load'
  | 'expired_remove'
  | 'damaged_writeoff'
  | 'sale_record'
  | 'adjustment'
  | 'reversal';

export interface StockLedgerEntry {
  id: string;
  refNo: string;
  timestamp: string;
  scope: 'warehouse' | 'slot';
  productId: string;
  machineId?: string;
  slotCode?: string;
  movementType: StockMovementType;
  qtyDelta: number;
  balanceAfter: number;
  sourceRefType: 'visit' | 'sale' | 'manual' | 'product' | 'reversal';
  sourceRefId: string;
  actorRole: RoleId;
  note: string;
}

export interface SalesReconciliation {
  id: string;
  refNo: string;
  machineId: string;
  slotId: string;
  slotCode: string;
  productId: string;
  date: string;
  recordedSalesUnits: number;
  sellingRate: number;
  openingStock: number;
  filledUnits: number;
  removedUnits: number;
  expectedClosing: number;
  actualClosing: number;
  variance: number;
  grossAmount: number;
  status: SalesStatus;
  entrySource: 'manual_counter_entry';
  reviewedBy?: string;
  reviewNote?: string;
  postedAt?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TicketPartUsed {
  partName: string;
  qty: number;
  unitCost: number;
}

export interface MaintenanceTicket {
  id: string;
  ticketNo: string;
  machineId: string;
  faultLabel: string;
  severity: TicketSeverity;
  markOutOfService: boolean;
  reportedTime: string;
  scheduledTime?: string;
  resolvedTime?: string;
  downtimeHours: number;
  technician: string;
  partsUsed: TicketPartUsed[];
  partsCost: number;
  stage: TicketStage;
  completionNote: string;
  reopenedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface LocalPaymentEntry {
  id: string;
  date: string;
  amount: number;
  method: 'bank_transfer_demo' | 'upi_demo' | 'cheque_demo' | 'cash_demo';
  reference: string;
  note: string;
}

export interface SiteCommissionStatement {
  id: string;
  refNo: string;
  siteId: string;
  machineId: string | 'ALL';
  period: string; // e.g. '2026-12'
  periodStart: string;
  periodEnd: string;
  salesAmount: number;
  agreementRuleType: CommissionRuleType;
  agreementRuleLabel: string;
  commissionRatePct: number;
  fixedRentSnapshot: number;
  commissionPayable: number;
  paidAmount: number;
  expenseAmount: number;
  netBalance: number;
  status: CommissionStatus;
  paymentHistory: LocalPaymentEntry[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogEntry {
  id: string;
  timestamp: string;
  actorRole: RoleId;
  actorName: string;
  module: string;
  action: string;
  entityType: string;
  entityId: string;
  entityRef: string;
  summary: string;
}

export interface AppSettings {
  businessName: string;
  legalName: string;
  gstDemoLabel: string;
  tagline: string;
  headquartersAddress: string;
  city: string;
  state: string;
  contactPhone: string;
  contactEmail: string;
  website: string;
  currency: 'INR';
  currencySymbol: string;
  dateFormat: 'dd MMM yyyy' | 'yyyy-MM-dd' | 'dd/MM/yyyy';
  theme: 'light' | 'dark';
  workingHours: string;
  lowStockThresholdPct: number;
  requireVarianceApproval: boolean;
  defaultCommissionPct: number;
  printShowLogo: boolean;
  printFooterNote: string;
  numbering: {
    sitePrefix: string;
    machinePrefix: string;
    visitPrefix: string;
    salePrefix: string;
    ticketPrefix: string;
    commissionPrefix: string;
    routePrefix: string;
  };
  dictionaries: {
    addressLabels: string[];
    modelLabels: string[];
    faultLabels: string[];
    productCategories: string[];
    workers: string[];
    technicians: string[];
  };
  notifications: {
    lowStockAlerts: boolean;
    overdueVisitAlerts: boolean;
    varianceReviewAlerts: boolean;
    outOfServiceAlerts: boolean;
  };
}

export interface VendoTrackDatabase {
  schemaVersion: number;
  seededAt: string;
  lastSavedAt: string;
  activeRole: RoleId;
  sites: Site[];
  slotTemplates: SlotTemplate[];
  machines: Machine[];
  products: Product[];
  machineSlots: MachineSlot[];
  routes: RefillRoute[];
  visits: RefillVisit[];
  stockLedger: StockLedgerEntry[];
  sales: SalesReconciliation[];
  tickets: MaintenanceTicket[];
  commissions: SiteCommissionStatement[];
  activities: ActivityLogEntry[];
  settings: AppSettings;
}
