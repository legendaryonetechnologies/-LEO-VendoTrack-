import {
  buildCommissionRuleLabel,
  calcCommissionPayable,
  calcExpectedClosing,
  calcGrossSales,
  calcNetCommissionBalance,
  calcVariance,
  roundCurrency,
} from '../domain/rules';
import type {
  ActivityLogEntry,
  AppSettings,
  Machine,
  MachineSlot,
  MaintenanceTicket,
  Product,
  RefillRoute,
  RefillVisit,
  SalesReconciliation,
  Site,
  SiteCommissionStatement,
  SlotTemplate,
  StockLedgerEntry,
  VendoTrackDatabase,
} from '../domain/types';

export const SCHEMA_VERSION = 1;

function daysAgo(days: number, time = '09:30'): string {
  const d = new Date('2026-12-26T10:00:00+05:30');
  d.setDate(d.getDate() - days);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${time}:00+05:30`;
}

function dateOnlyDaysAgo(days: number): string {
  return daysAgo(days).slice(0, 10);
}

function makeTemplateSlots(
  rows: number,
  cols: number,
  zoneFn: (row: number) => 'ambient' | 'chilled' | 'snack',
  capFn: (row: number) => number,
) {
  const rowLabels = ['A', 'B', 'C', 'D', 'E'];
  const items = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cap = capFn(r);
      items.push({
        slotCode: `${rowLabels[r]}${c + 1}`,
        row: r,
        col: c,
        defaultCapacity: cap,
        defaultReorderThreshold: Math.max(2, Math.floor(cap * 0.3)),
        zone: zoneFn(r),
      });
    }
  }
  return items;
}

export const DEFAULT_SETTINGS: AppSettings = {
  businessName: 'LEO VendoTrack Demo Ops',
  legalName: 'Legendary One Retail Systems (Demo)',
  gstDemoLabel: '33AAACL0000A1Z5 (Demo Only)',
  tagline: 'Where Innovation Meets Excellence',
  headquartersAddress: 'Plot 14, Guindy Tech Corridor, Chennai',
  city: 'Chennai',
  state: 'Tamil Nadu',
  contactPhone: '+91 90000 00106',
  contactEmail: 'ops.demo@vendotrack.local',
  website: 'https://www.legendaryone.in',
  currency: 'INR',
  currencySymbol: '₹',
  dateFormat: 'dd MMM yyyy',
  theme: 'light',
  workingHours: '07:00 AM – 09:00 PM IST (Mon–Sat)',
  lowStockThresholdPct: 30,
  requireVarianceApproval: true,
  defaultCommissionPct: 12,
  printShowLogo: true,
  printFooterNote: 'Powered by Legendary One • Demonstration record generated locally in browser storage.',
  numbering: {
    sitePrefix: 'ST',
    machinePrefix: 'VM',
    visitPrefix: 'RV',
    salePrefix: 'SR',
    ticketPrefix: 'MT',
    commissionPrefix: 'CS',
    routePrefix: 'RT',
  },
  dictionaries: {
    addressLabels: [
      'IT Park Lobby',
      'Metro Concourse',
      'Industrial Canteen',
      'Hospital Atrium',
      'Mall Food Court',
      'College Corridor',
      'Railway Concourse',
    ],
    modelLabels: [
      'VT-Combo 4x5 DualZone',
      'VT-Snack 4x4 Ambient',
      'VT-Chill 3x4 Beverage',
      'VT-Compact 3x3 Office',
    ],
    faultLabels: [
      'Coil Jam / Stuck Spiral',
      'Cooling Compressor Fault',
      'Bill / Coin Acceptor Jam',
      'Drop Sensor Misalignment',
      'Door Gasket / Seal Wear',
      'Display Flicker / Keypad',
      'Power Supply Reset Needed',
    ],
    productCategories: [
      'Cold Beverages',
      'Savory Snacks',
      'Biscuits & Bakery',
      'Healthy & Protein',
      'Water & Electrolytes',
      'Ready-to-Drink Coffee',
    ],
    workers: [
      'Muthuvel Rajendran',
      'Dinesh Kumar S.',
      'Kavitha Balasubramanian',
      'Praveen Raj M.',
    ],
    technicians: [
      'Senthil Nathan P.',
      'Aravindhan K.',
      'Deepak Vijay T.',
    ],
  },
  notifications: {
    lowStockAlerts: true,
    overdueVisitAlerts: true,
    varianceReviewAlerts: true,
    outOfServiceAlerts: true,
  },
};

export function createSeedDatabase(): VendoTrackDatabase {
  const sites: Site[] = [
    {
      id: 'site_1',
      code: 'ST-0001',
      alias: 'Tidel Annex North',
      addressLabel: 'IT Park Lobby',
      fullAddress: '42 Rajiv Gandhi Salai, Taramani',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: 'Raghavan Iyer',
      contactPhone: '+91 90000 00101',
      contactEmail: 'raghavan@tidel-demo.local',
      commissionRuleType: 'percentage',
      commissionRatePct: 12,
      fixedMonthlyRent: 0,
      commissionTerms: '12% of posted gross sales, settled by 7th of following month.',
      status: 'active',
      createdAt: daysAgo(180),
      updatedAt: daysAgo(3),
    },
    {
      id: 'site_2',
      code: 'ST-0002',
      alias: 'Adyar Metro Gate B',
      addressLabel: 'Metro Concourse',
      fullAddress: 'LB Road Junction, Adyar',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: 'Meenakshi Sundari',
      contactPhone: '+91 90000 00102',
      contactEmail: 'meenakshi@metro-demo.local',
      commissionRuleType: 'hybrid',
      commissionRatePct: 8,
      fixedMonthlyRent: 2500,
      commissionTerms: '₹2,500 monthly space fee plus 8% on posted sales.',
      status: 'active',
      createdAt: daysAgo(165),
      updatedAt: daysAgo(2),
    },
    {
      id: 'site_3',
      code: 'ST-0003',
      alias: 'Guindy Industrial Hub',
      addressLabel: 'Industrial Canteen',
      fullAddress: 'Block C, SIDCO Estate, Guindy',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: 'Saravanan M.',
      contactPhone: '+91 90000 00103',
      contactEmail: 'saravanan@guindy-demo.local',
      commissionRuleType: 'percentage',
      commissionRatePct: 10,
      fixedMonthlyRent: 0,
      commissionTerms: '10% of posted sales; electricity borne by site host.',
      status: 'active',
      createdAt: daysAgo(150),
      updatedAt: daysAgo(4),
    },
    {
      id: 'site_4',
      code: 'ST-0004',
      alias: 'OMR Innovate Campus',
      addressLabel: 'IT Park Lobby',
      fullAddress: 'Tower 2 Atrium, Sholinganallur',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: 'Nandhini Prakash',
      contactPhone: '+91 90000 00104',
      contactEmail: 'nandhini@omr-demo.local',
      commissionRuleType: 'percentage',
      commissionRatePct: 14,
      fixedMonthlyRent: 0,
      commissionTerms: '14% of posted sales across lobby and break-zone units.',
      status: 'active',
      createdAt: daysAgo(140),
      updatedAt: daysAgo(1),
    },
    {
      id: 'site_5',
      code: 'ST-0005',
      alias: 'Velachery Grand Atrium',
      addressLabel: 'Mall Food Court',
      fullAddress: '100 Feet Bypass Road, Velachery',
      city: 'Chennai',
      state: 'Tamil Nadu',
      locationContact: 'Vigneshwar K.',
      contactPhone: '+91 90000 00105',
      contactEmail: 'vignesh@velachery-demo.local',
      commissionRuleType: 'fixed_rent',
      commissionRatePct: 0,
      fixedMonthlyRent: 6000,
      commissionTerms: 'Flat ₹6,000/month kiosk rent; no percentage share.',
      status: 'active',
      createdAt: daysAgo(130),
      updatedAt: daysAgo(5),
    },
    {
      id: 'site_6',
      code: 'ST-0006',
      alias: 'Coimbatore Knowledge Tower',
      addressLabel: 'College Corridor',
      fullAddress: 'Avinashi Road Tech Zone, Peelamedu',
      city: 'Coimbatore',
      state: 'Tamil Nadu',
      locationContact: 'Dr. Revathi Narayanan',
      contactPhone: '+91 90000 00107',
      contactEmail: 'revathi@cbe-demo.local',
      commissionRuleType: 'percentage',
      commissionRatePct: 10,
      fixedMonthlyRent: 0,
      commissionTerms: '10% revenue share credited toward student welfare fund.',
      status: 'active',
      createdAt: daysAgo(120),
      updatedAt: daysAgo(2),
    },
    {
      id: 'site_7',
      code: 'ST-0007',
      alias: 'Madurai MedCare Wing',
      addressLabel: 'Hospital Atrium',
      fullAddress: 'Ring Road East, Mattuthavani',
      city: 'Madurai',
      state: 'Tamil Nadu',
      locationContact: 'Balasubramanian G.',
      contactPhone: '+91 90000 00108',
      contactEmail: 'bala@medcare-demo.local',
      commissionRuleType: 'hybrid',
      commissionRatePct: 7,
      fixedMonthlyRent: 2000,
      commissionTerms: '₹2,000 base fee + 7% sales commission; 24x7 visitor access.',
      status: 'active',
      createdAt: daysAgo(110),
      updatedAt: daysAgo(6),
    },
    {
      id: 'site_8',
      code: 'ST-0008',
      alias: 'Trichy Rail Plaza',
      addressLabel: 'Railway Concourse',
      fullAddress: 'Junction East Concourse, Cantonment',
      city: 'Tiruchirappalli',
      state: 'Tamil Nadu',
      locationContact: 'Suresh Babu N.',
      contactPhone: '+91 90000 00109',
      contactEmail: 'suresh@trichy-demo.local',
      commissionRuleType: 'percentage',
      commissionRatePct: 11,
      fixedMonthlyRent: 0,
      commissionTerms: '11% of posted sales; maintenance window 01:00–04:00.',
      status: 'active',
      createdAt: daysAgo(95),
      updatedAt: daysAgo(7),
    },
  ];

  const slotTemplates: SlotTemplate[] = [
    {
      id: 'tpl_combo',
      code: 'TPL-COMBO-20',
      name: 'Dual-Zone Combo 4×5',
      modelLabel: 'VT-Combo 4x5 DualZone',
      revision: 2,
      rows: 4,
      cols: 5,
      slots: makeTemplateSlots(
        4,
        5,
        (r) => (r < 2 ? 'snack' : 'chilled'),
        (r) => (r < 2 ? 12 : 10),
      ),
      notes: 'Rows A–B ambient snacks (12 cap); Rows C–D chilled cans & PET bottles (10 cap).',
      createdAt: daysAgo(180),
      updatedAt: daysAgo(40),
    },
    {
      id: 'tpl_snack',
      code: 'TPL-SNACK-16',
      name: 'Ambient Snack 4×4',
      modelLabel: 'VT-Snack 4x4 Ambient',
      revision: 1,
      rows: 4,
      cols: 4,
      slots: makeTemplateSlots(4, 4, () => 'snack', () => 14),
      notes: 'Standard 16-spiral ambient snack & biscuit layout.',
      createdAt: daysAgo(180),
      updatedAt: daysAgo(120),
    },
    {
      id: 'tpl_chill',
      code: 'TPL-CHILL-12',
      name: 'Beverage Chiller 3×4',
      modelLabel: 'VT-Chill 3x4 Beverage',
      revision: 3,
      rows: 3,
      cols: 4,
      slots: makeTemplateSlots(3, 4, () => 'chilled', () => 12),
      notes: 'High-capacity cold beverage rack for transit & hospital lobbies.',
      createdAt: daysAgo(160),
      updatedAt: daysAgo(25),
    },
  ];

  const products: Product[] = [
    { id: 'prd_1', sku: 'VT-BV-101', name: 'Filter Coffee RTD 200ml', category: 'Ready-to-Drink Coffee', unit: 'Can', shelfLifeDays: 180, costPrice: 28, defaultPrice: 45, reorderThreshold: 25, warehouseAvailable: 140, warehouseReserved: 24, warehouseDispatched: 36, warehouseReturned: 2, warehouseDamaged: 1, active: true, notes: 'South Indian decoction blend, chilled.', createdAt: daysAgo(180), updatedAt: daysAgo(1) },
    { id: 'prd_2', sku: 'VT-BV-102', name: 'Badam Milk Chilled 180ml', category: 'Cold Beverages', unit: 'Bottle', shelfLifeDays: 120, costPrice: 24, defaultPrice: 40, reorderThreshold: 20, warehouseAvailable: 112, warehouseReserved: 18, warehouseDispatched: 28, warehouseReturned: 1, warehouseDamaged: 0, active: true, notes: 'Best seller at tech parks.', createdAt: daysAgo(180), updatedAt: daysAgo(1) },
    { id: 'prd_3', sku: 'VT-WT-103', name: 'Mineral Water 500ml', category: 'Water & Electrolytes', unit: 'Bottle', shelfLifeDays: 365, costPrice: 8, defaultPrice: 20, reorderThreshold: 40, warehouseAvailable: 260, warehouseReserved: 40, warehouseDispatched: 60, warehouseReturned: 0, warehouseDamaged: 2, active: true, notes: 'Standard hydration staple.', createdAt: daysAgo(180), updatedAt: daysAgo(2) },
    { id: 'prd_4', sku: 'VT-WT-104', name: 'Electrolyte Citrus 300ml', category: 'Water & Electrolytes', unit: 'Bottle', shelfLifeDays: 240, costPrice: 18, defaultPrice: 35, reorderThreshold: 20, warehouseAvailable: 95, warehouseReserved: 12, warehouseDispatched: 20, warehouseReturned: 0, warehouseDamaged: 0, active: true, notes: 'High velocity in industrial zones.', createdAt: daysAgo(170), updatedAt: daysAgo(2) },
    { id: 'prd_5', sku: 'VT-BV-105', name: 'Sparkling Masala Soda 250ml', category: 'Cold Beverages', unit: 'Can', shelfLifeDays: 210, costPrice: 19, defaultPrice: 35, reorderThreshold: 20, warehouseAvailable: 88, warehouseReserved: 10, warehouseDispatched: 16, warehouseReturned: 1, warehouseDamaged: 1, active: true, notes: 'Spiced cumin sparkling drink.', createdAt: daysAgo(170), updatedAt: daysAgo(3) },
    { id: 'prd_6', sku: 'VT-SN-201', name: 'Salted Cashew Pack 35g', category: 'Savory Snacks', unit: 'Pouch', shelfLifeDays: 150, costPrice: 32, defaultPrice: 55, reorderThreshold: 18, warehouseAvailable: 74, warehouseReserved: 10, warehouseDispatched: 18, warehouseReturned: 0, warehouseDamaged: 0, active: true, notes: 'Roasted Tamil Nadu cashews.', createdAt: daysAgo(160), updatedAt: daysAgo(1) },
    { id: 'prd_7', sku: 'VT-SN-202', name: 'Masala Banana Chips 45g', category: 'Savory Snacks', unit: 'Pouch', shelfLifeDays: 120, costPrice: 16, defaultPrice: 30, reorderThreshold: 25, warehouseAvailable: 132, warehouseReserved: 20, warehouseDispatched: 30, warehouseReturned: 3, warehouseDamaged: 1, active: true, notes: 'Crispy coconut-oil chips.', createdAt: daysAgo(160), updatedAt: daysAgo(1) },
    { id: 'prd_8', sku: 'VT-SN-203', name: 'Pepper Murukku Mini 50g', category: 'Savory Snacks', unit: 'Pouch', shelfLifeDays: 90, costPrice: 15, defaultPrice: 30, reorderThreshold: 25, warehouseAvailable: 108, warehouseReserved: 16, warehouseDispatched: 22, warehouseReturned: 2, warehouseDamaged: 0, active: true, notes: 'Traditional crunchy rice snack.', createdAt: daysAgo(160), updatedAt: daysAgo(2) },
    { id: 'prd_9', sku: 'VT-SN-204', name: 'Classic Potato Crisps 40g', category: 'Savory Snacks', unit: 'Pouch', shelfLifeDays: 180, costPrice: 12, defaultPrice: 25, reorderThreshold: 30, warehouseAvailable: 164, warehouseReserved: 24, warehouseDispatched: 40, warehouseReturned: 1, warehouseDamaged: 2, active: true, notes: 'Lightly salted kettle crisps.', createdAt: daysAgo(155), updatedAt: daysAgo(2) },
    { id: 'prd_10', sku: 'VT-HL-301', name: 'Millet Energy Bar 40g', category: 'Healthy & Protein', unit: 'Bar', shelfLifeDays: 150, costPrice: 22, defaultPrice: 40, reorderThreshold: 20, warehouseAvailable: 86, warehouseReserved: 14, warehouseDispatched: 16, warehouseReturned: 0, warehouseDamaged: 0, active: true, notes: 'Ragi & jaggery protein bar.', createdAt: daysAgo(140), updatedAt: daysAgo(1) },
    { id: 'prd_11', sku: 'VT-HL-302', name: 'Roasted Almond Trail Mix 40g', category: 'Healthy & Protein', unit: 'Pouch', shelfLifeDays: 180, costPrice: 34, defaultPrice: 60, reorderThreshold: 15, warehouseAvailable: 58, warehouseReserved: 8, warehouseDispatched: 12, warehouseReturned: 0, warehouseDamaged: 0, active: true, notes: 'Almonds, pumpkin seeds & raisins.', createdAt: daysAgo(140), updatedAt: daysAgo(3) },
    { id: 'prd_12', sku: 'VT-BK-401', name: 'Butter Cream Biscuit 60g', category: 'Biscuits & Bakery', unit: 'Pack', shelfLifeDays: 210, costPrice: 11, defaultPrice: 20, reorderThreshold: 30, warehouseAvailable: 180, warehouseReserved: 22, warehouseDispatched: 34, warehouseReturned: 0, warehouseDamaged: 1, active: true, notes: 'High margin snack staple.', createdAt: daysAgo(135), updatedAt: daysAgo(2) },
    { id: 'prd_13', sku: 'VT-BK-402', name: 'Dark Choco Muffin 65g', category: 'Biscuits & Bakery', unit: 'Pack', shelfLifeDays: 45, costPrice: 20, defaultPrice: 35, reorderThreshold: 18, warehouseAvailable: 42, warehouseReserved: 10, warehouseDispatched: 18, warehouseReturned: 4, warehouseDamaged: 1, active: true, notes: 'Short shelf life; watch expiry on refills.', createdAt: daysAgo(120), updatedAt: daysAgo(1) },
    { id: 'prd_14', sku: 'VT-BV-106', name: 'Cold Brew Tonic 250ml', category: 'Ready-to-Drink Coffee', unit: 'Can', shelfLifeDays: 180, costPrice: 36, defaultPrice: 60, reorderThreshold: 15, warehouseAvailable: 28, warehouseReserved: 6, warehouseDispatched: 10, warehouseReturned: 0, warehouseDamaged: 0, active: true, notes: 'Premium SKU for IT campuses.', createdAt: daysAgo(100), updatedAt: daysAgo(2) },
  ];

  const machines: Machine[] = [
    { id: 'mac_1', machineId: 'VM-CHN-001', siteId: 'site_1', modelLabel: 'VT-Combo 4x5 DualZone', serialNo: 'SN-VT26-1001', slotTemplateId: 'tpl_combo', templateRevision: 2, rows: 4, cols: 5, slotCount: 20, installDate: dateOnlyDaysAgo(170), status: 'active', commissionTerms: '12% posted sales share', lastRefillDate: dateOnlyDaysAgo(1), lastServiceDate: dateOnlyDaysAgo(18), notes: 'Main Lobby east wall near elevators.', createdAt: daysAgo(170), updatedAt: daysAgo(1) },
    { id: 'mac_2', machineId: 'VM-CHN-002', siteId: 'site_1', modelLabel: 'VT-Chill 3x4 Beverage', serialNo: 'SN-VT26-1002', slotTemplateId: 'tpl_chill', templateRevision: 3, rows: 3, cols: 4, slotCount: 12, installDate: dateOnlyDaysAgo(160), status: 'low_stock', commissionTerms: '12% posted sales share', lastRefillDate: dateOnlyDaysAgo(4), lastServiceDate: dateOnlyDaysAgo(40), notes: '3rd Floor break zone — high coffee demand.', createdAt: daysAgo(160), updatedAt: daysAgo(1) },
    { id: 'mac_3', machineId: 'VM-CHN-003', siteId: 'site_2', modelLabel: 'VT-Combo 4x5 DualZone', serialNo: 'SN-VT26-1003', slotTemplateId: 'tpl_combo', templateRevision: 2, rows: 4, cols: 5, slotCount: 20, installDate: dateOnlyDaysAgo(155), status: 'low_stock', commissionTerms: '₹2,500 + 8% sales', lastRefillDate: dateOnlyDaysAgo(5), lastServiceDate: dateOnlyDaysAgo(28), notes: 'Near Gate B fare gates.', createdAt: daysAgo(155), updatedAt: daysAgo(1) },
    { id: 'mac_4', machineId: 'VM-CHN-004', siteId: 'site_3', modelLabel: 'VT-Snack 4x4 Ambient', serialNo: 'SN-VT26-1004', slotTemplateId: 'tpl_snack', templateRevision: 1, rows: 4, cols: 4, slotCount: 16, installDate: dateOnlyDaysAgo(145), status: 'maintenance', commissionTerms: '10% posted sales share', lastRefillDate: dateOnlyDaysAgo(3), lastServiceDate: dateOnlyDaysAgo(1), notes: 'Flagged out-of-service for coil jam on B3.', createdAt: daysAgo(145), updatedAt: daysAgo(1) },
    { id: 'mac_5', machineId: 'VM-CHN-005', siteId: 'site_4', modelLabel: 'VT-Combo 4x5 DualZone', serialNo: 'SN-VT26-1005', slotTemplateId: 'tpl_combo', templateRevision: 2, rows: 4, cols: 5, slotCount: 20, installDate: dateOnlyDaysAgo(135), status: 'active', commissionTerms: '14% posted sales share', lastRefillDate: dateOnlyDaysAgo(1), lastServiceDate: dateOnlyDaysAgo(22), notes: 'Tower 2 ground floor atrium.', createdAt: daysAgo(135), updatedAt: daysAgo(1) },
    { id: 'mac_6', machineId: 'VM-CHN-006', siteId: 'site_4', modelLabel: 'VT-Snack 4x4 Ambient', serialNo: 'SN-VT26-1006', slotTemplateId: 'tpl_snack', templateRevision: 1, rows: 4, cols: 4, slotCount: 16, installDate: dateOnlyDaysAgo(125), status: 'active', commissionTerms: '14% posted sales share', lastRefillDate: dateOnlyDaysAgo(2), lastServiceDate: dateOnlyDaysAgo(35), notes: 'Tower 2 mezzanine coworking bay.', createdAt: daysAgo(125), updatedAt: daysAgo(2) },
    { id: 'mac_7', machineId: 'VM-CHN-007', siteId: 'site_5', modelLabel: 'VT-Chill 3x4 Beverage', serialNo: 'SN-VT26-1007', slotTemplateId: 'tpl_chill', templateRevision: 3, rows: 3, cols: 4, slotCount: 12, installDate: dateOnlyDaysAgo(118), status: 'active', commissionTerms: 'Fixed ₹6,000/month rent', lastRefillDate: dateOnlyDaysAgo(2), lastServiceDate: dateOnlyDaysAgo(14), notes: 'Food court west corridor.', createdAt: daysAgo(118), updatedAt: daysAgo(2) },
    { id: 'mac_8', machineId: 'VM-CBE-008', siteId: 'site_6', modelLabel: 'VT-Combo 4x5 DualZone', serialNo: 'SN-VT26-1008', slotTemplateId: 'tpl_combo', templateRevision: 2, rows: 4, cols: 5, slotCount: 20, installDate: dateOnlyDaysAgo(110), status: 'low_stock', commissionTerms: '10% posted sales share', lastRefillDate: dateOnlyDaysAgo(6), lastServiceDate: dateOnlyDaysAgo(50), notes: 'Engineering library entrance.', createdAt: daysAgo(110), updatedAt: daysAgo(2) },
    { id: 'mac_9', machineId: 'VM-CBE-009', siteId: 'site_6', modelLabel: 'VT-Snack 4x4 Ambient', serialNo: 'SN-VT26-1009', slotTemplateId: 'tpl_snack', templateRevision: 1, rows: 4, cols: 4, slotCount: 16, installDate: dateOnlyDaysAgo(102), status: 'active', commissionTerms: '10% posted sales share', lastRefillDate: dateOnlyDaysAgo(2), lastServiceDate: dateOnlyDaysAgo(30), notes: 'Hostel mess hallway.', createdAt: daysAgo(102), updatedAt: daysAgo(2) },
    { id: 'mac_10', machineId: 'VM-MDU-010', siteId: 'site_7', modelLabel: 'VT-Chill 3x4 Beverage', serialNo: 'SN-VT26-1010', slotTemplateId: 'tpl_chill', templateRevision: 3, rows: 3, cols: 4, slotCount: 12, installDate: dateOnlyDaysAgo(95), status: 'maintenance', commissionTerms: '₹2,000 + 7% sales', lastRefillDate: dateOnlyDaysAgo(3), lastServiceDate: dateOnlyDaysAgo(0), notes: 'Compressor running warm; technician assigned.', createdAt: daysAgo(95), updatedAt: daysAgo(0) },
    { id: 'mac_11', machineId: 'VM-TRY-011', siteId: 'site_8', modelLabel: 'VT-Combo 4x5 DualZone', serialNo: 'SN-VT26-1011', slotTemplateId: 'tpl_combo', templateRevision: 2, rows: 4, cols: 5, slotCount: 20, installDate: dateOnlyDaysAgo(82), status: 'active', commissionTerms: '11% posted sales share', lastRefillDate: dateOnlyDaysAgo(1), lastServiceDate: dateOnlyDaysAgo(19), notes: 'East concourse waiting lounge.', createdAt: daysAgo(82), updatedAt: daysAgo(1) },
    { id: 'mac_12', machineId: 'VM-CHN-012', siteId: 'site_3', modelLabel: 'VT-Chill 3x4 Beverage', serialNo: 'SN-VT26-1012', slotTemplateId: 'tpl_chill', templateRevision: 3, rows: 3, cols: 4, slotCount: 12, installDate: dateOnlyDaysAgo(60), status: 'inactive', commissionTerms: '10% posted sales share', lastRefillDate: dateOnlyDaysAgo(20), lastServiceDate: dateOnlyDaysAgo(25), notes: 'Temporarily paused during canteen renovation.', createdAt: daysAgo(60), updatedAt: daysAgo(12) },
  ];

  // Populate slots deterministically for all 12 machines
  const snackProdIds = ['prd_6', 'prd_7', 'prd_8', 'prd_9', 'prd_10', 'prd_11', 'prd_12', 'prd_13'];
  const bevProdIds = ['prd_1', 'prd_2', 'prd_3', 'prd_4', 'prd_5', 'prd_14'];
  const prodMap = new Map(products.map((p) => [p.id, p]));
  const tplMap = new Map(slotTemplates.map((t) => [t.id, t]));

  const machineSlots: MachineSlot[] = [];
  machines.forEach((m, mIdx) => {
    const tpl = tplMap.get(m.slotTemplateId);
    if (!tpl) return;
    tpl.slots.forEach((ts, sIdx) => {
      const pool = ts.zone === 'chilled' ? bevProdIds : snackProdIds;
      const pid = pool[(mIdx * 3 + sIdx) % pool.length];
      const prod = prodMap.get(pid);
      let fillRatio = 0.72 + ((mIdx + sIdx * 7) % 25) / 100;
      if (m.status === 'low_stock' && sIdx % 3 === 0) fillRatio = sIdx % 6 === 0 ? 0.08 : 0.22;
      if (m.id === 'mac_2' && (ts.slotCode === 'A1' || ts.slotCode === 'B2')) fillRatio = 0;
      if (m.id === 'mac_3' && (ts.slotCode === 'C1' || ts.slotCode === 'D3')) fillRatio = 0.1;
      if (m.id === 'mac_8' && (ts.slotCode === 'A3' || ts.slotCode === 'C2')) fillRatio = 0.1;
      if (m.status === 'inactive') fillRatio = 0.0;
      const filledCount = Math.min(ts.defaultCapacity, Math.max(0, Math.round(ts.defaultCapacity * fillRatio)));
      machineSlots.push({
        id: `slot_${m.id}_${ts.slotCode}`,
        machineId: m.id,
        slotCode: ts.slotCode,
        row: ts.row,
        col: ts.col,
        productId: pid,
        capacity: ts.defaultCapacity,
        filledCount,
        price: prod?.defaultPrice ?? 30,
        reorderThreshold: ts.defaultReorderThreshold,
        active: true,
        lastRestockedAt: m.lastRefillDate ? `${m.lastRefillDate}T08:45:00+05:30` : undefined,
        updatedAt: daysAgo(1),
      });
    });
  });

  const routes: RefillRoute[] = [
    {
      id: 'rt_1',
      code: 'RT-0001',
      name: 'Chennai IT Corridor North',
      assignedWorker: 'Muthuvel Rajendran',
      workerPhone: '+91 90000 00201',
      machineIds: ['mac_1', 'mac_2', 'mac_5', 'mac_6'],
      cadence: 'daily',
      active: true,
      notes: 'Early morning run covering Tidel Annex and OMR Innovate Campus.',
      createdAt: daysAgo(150),
      updatedAt: daysAgo(2),
    },
    {
      id: 'rt_2',
      code: 'RT-0002',
      name: 'South Chennai Transit & Mall',
      assignedWorker: 'Dinesh Kumar S.',
      workerPhone: '+91 90000 00202',
      machineIds: ['mac_3', 'mac_4', 'mac_7'],
      cadence: 'alternate',
      active: true,
      notes: 'Adyar Metro Gate B, Guindy Hub and Velachery Atrium.',
      createdAt: daysAgo(130),
      updatedAt: daysAgo(1),
    },
    {
      id: 'rt_3',
      code: 'RT-0003',
      name: 'Coimbatore Campus Loop',
      assignedWorker: 'Kavitha Balasubramanian',
      workerPhone: '+91 90000 00203',
      machineIds: ['mac_8', 'mac_9'],
      cadence: 'twice_weekly',
      active: true,
      notes: 'Tuesday & Friday refills for Peelamedu Knowledge Tower.',
      createdAt: daysAgo(110),
      updatedAt: daysAgo(3),
    },
    {
      id: 'rt_4',
      code: 'RT-0004',
      name: 'South TN Medical & Rail',
      assignedWorker: 'Praveen Raj M.',
      workerPhone: '+91 90000 00204',
      machineIds: ['mac_10', 'mac_11'],
      cadence: 'weekly',
      active: true,
      notes: 'Madurai MedCare Wing and Trichy Rail Plaza circuit.',
      createdAt: daysAgo(90),
      updatedAt: daysAgo(4),
    },
  ];

  const slotOf = (machineId: string, slotCode: string) =>
    machineSlots.find((s) => s.machineId === machineId && s.slotCode === slotCode)!;

  const visits: RefillVisit[] = [
    {
      id: 'vis_1',
      refNo: 'RV-0001',
      routeId: 'rt_1',
      assignedWorker: 'Muthuvel Rajendran',
      visitDate: dateOnlyDaysAgo(1),
      scheduledTime: '08:00',
      completedTime: '09:40',
      machineSequence: ['mac_1', 'mac_5'],
      status: 'completed',
      items: [
        { id: 'vi_1', machineId: 'mac_1', slotId: slotOf('mac_1', 'A1').id, slotCode: 'A1', productId: slotOf('mac_1', 'A1').productId!, openingCount: 3, plannedUnits: 8, actualLoaded: 8, removedExpired: 0, closingCount: 11, unitPriceSnapshot: slotOf('mac_1', 'A1').price, warehouseBatchRef: 'WH-B2612-01', note: 'Filled smoothly.' },
        { id: 'vi_2', machineId: 'mac_1', slotId: slotOf('mac_1', 'C1').id, slotCode: 'C1', productId: slotOf('mac_1', 'C1').productId!, openingCount: 2, plannedUnits: 7, actualLoaded: 7, removedExpired: 1, closingCount: 8, unitPriceSnapshot: slotOf('mac_1', 'C1').price, warehouseBatchRef: 'WH-B2612-02', note: 'Removed 1 near-expiry pack.' },
        { id: 'vi_3', machineId: 'mac_5', slotId: slotOf('mac_5', 'D2').id, slotCode: 'D2', productId: slotOf('mac_5', 'D2').productId!, openingCount: 4, plannedUnits: 6, actualLoaded: 6, removedExpired: 0, closingCount: 10, unitPriceSnapshot: slotOf('mac_5', 'D2').price, warehouseBatchRef: 'WH-B2612-03', note: '' },
      ],
      notes: 'Routine morning replenishment completed ahead of peak shift.',
      approvedBy: 'Karthikeyan Sundaram',
      completedAt: daysAgo(1, '09:40'),
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1, '09:40'),
    },
    {
      id: 'vis_2',
      refNo: 'RV-0002',
      routeId: 'rt_1',
      assignedWorker: 'Muthuvel Rajendran',
      visitDate: dateOnlyDaysAgo(0),
      scheduledTime: '14:00',
      machineSequence: ['mac_2'],
      status: 'planned',
      items: [
        { id: 'vi_4', machineId: 'mac_2', slotId: slotOf('mac_2', 'A1').id, slotCode: 'A1', productId: slotOf('mac_2', 'A1').productId!, openingCount: slotOf('mac_2', 'A1').filledCount, plannedUnits: 10, actualLoaded: 0, removedExpired: 0, closingCount: slotOf('mac_2', 'A1').filledCount, unitPriceSnapshot: slotOf('mac_2', 'A1').price, warehouseBatchRef: 'WH-B2612-09', note: 'Empty slot priority.' },
        { id: 'vi_5', machineId: 'mac_2', slotId: slotOf('mac_2', 'B2').id, slotCode: 'B2', productId: slotOf('mac_2', 'B2').productId!, openingCount: slotOf('mac_2', 'B2').filledCount, plannedUnits: 10, actualLoaded: 0, removedExpired: 0, closingCount: slotOf('mac_2', 'B2').filledCount, unitPriceSnapshot: slotOf('mac_2', 'B2').price, warehouseBatchRef: 'WH-B2612-09', note: 'Empty slot priority.' },
      ],
      notes: 'Urgent afternoon restock for Tidel 3rd floor beverage chiller.',
      createdAt: daysAgo(0, '08:15'),
      updatedAt: daysAgo(0, '08:15'),
    },
    {
      id: 'vis_3',
      refNo: 'RV-0003',
      routeId: 'rt_2',
      assignedWorker: 'Dinesh Kumar S.',
      visitDate: dateOnlyDaysAgo(0),
      scheduledTime: '11:30',
      machineSequence: ['mac_3', 'mac_7'],
      status: 'in_progress',
      items: [
        { id: 'vi_6', machineId: 'mac_3', slotId: slotOf('mac_3', 'C1').id, slotCode: 'C1', productId: slotOf('mac_3', 'C1').productId!, openingCount: slotOf('mac_3', 'C1').filledCount, plannedUnits: 8, actualLoaded: 8, removedExpired: 0, closingCount: Math.min(slotOf('mac_3', 'C1').capacity, slotOf('mac_3', 'C1').filledCount + 8), unitPriceSnapshot: slotOf('mac_3', 'C1').price, warehouseBatchRef: 'WH-B2612-08', note: 'Loaded on site.' },
        { id: 'vi_7', machineId: 'mac_3', slotId: slotOf('mac_3', 'D3').id, slotCode: 'D3', productId: slotOf('mac_3', 'D3').productId!, openingCount: slotOf('mac_3', 'D3').filledCount, plannedUnits: 8, actualLoaded: 0, removedExpired: 0, closingCount: slotOf('mac_3', 'D3').filledCount, unitPriceSnapshot: slotOf('mac_3', 'D3').price, warehouseBatchRef: 'WH-B2612-08', note: 'Pending verification.' },
      ],
      notes: 'In progress at Adyar Metro Gate B.',
      createdAt: daysAgo(1, '18:00'),
      updatedAt: daysAgo(0, '11:35'),
    },
    {
      id: 'vis_4',
      refNo: 'RV-0004',
      routeId: 'rt_2',
      assignedWorker: 'Dinesh Kumar S.',
      visitDate: dateOnlyDaysAgo(3),
      scheduledTime: '09:00',
      completedTime: '11:10',
      machineSequence: ['mac_4', 'mac_7'],
      status: 'completed',
      items: [
        { id: 'vi_8', machineId: 'mac_7', slotId: slotOf('mac_7', 'A2').id, slotCode: 'A2', productId: slotOf('mac_7', 'A2').productId!, openingCount: 4, plannedUnits: 8, actualLoaded: 8, removedExpired: 0, closingCount: 12, unitPriceSnapshot: slotOf('mac_7', 'A2').price, warehouseBatchRef: 'WH-B2612-05', note: '' },
      ],
      notes: 'Completed normally.',
      approvedBy: 'Karthikeyan Sundaram',
      completedAt: daysAgo(3, '11:10'),
      createdAt: daysAgo(4),
      updatedAt: daysAgo(3, '11:10'),
    },
    {
      id: 'vis_5',
      refNo: 'RV-0005',
      routeId: 'rt_3',
      assignedWorker: 'Kavitha Balasubramanian',
      visitDate: dateOnlyDaysAgo(2),
      scheduledTime: '10:00',
      machineSequence: ['mac_8'],
      status: 'planned',
      items: [
        { id: 'vi_9', machineId: 'mac_8', slotId: slotOf('mac_8', 'A3').id, slotCode: 'A3', productId: slotOf('mac_8', 'A3').productId!, openingCount: slotOf('mac_8', 'A3').filledCount, plannedUnits: 9, actualLoaded: 0, removedExpired: 0, closingCount: slotOf('mac_8', 'A3').filledCount, unitPriceSnapshot: slotOf('mac_8', 'A3').price, warehouseBatchRef: 'WH-CBE-12', note: 'Overdue due to campus event.' },
      ],
      notes: 'Rescheduled after exam hall closure.',
      createdAt: daysAgo(4),
      updatedAt: daysAgo(2),
    },
    {
      id: 'vis_6',
      refNo: 'RV-0006',
      routeId: 'rt_3',
      assignedWorker: 'Kavitha Balasubramanian',
      visitDate: dateOnlyDaysAgo(6),
      scheduledTime: '08:30',
      completedTime: '10:15',
      machineSequence: ['mac_8', 'mac_9'],
      status: 'completed',
      items: [
        { id: 'vi_10', machineId: 'mac_9', slotId: slotOf('mac_9', 'B1').id, slotCode: 'B1', productId: slotOf('mac_9', 'B1').productId!, openingCount: 5, plannedUnits: 8, actualLoaded: 8, removedExpired: 1, closingCount: 12, unitPriceSnapshot: slotOf('mac_9', 'B1').price, warehouseBatchRef: 'WH-CBE-10', note: '' },
      ],
      notes: 'Coimbatore weekly top-up.',
      approvedBy: 'Priya Dharshini V.',
      completedAt: daysAgo(6, '10:15'),
      createdAt: daysAgo(7),
      updatedAt: daysAgo(6, '10:15'),
    },
    {
      id: 'vis_7',
      refNo: 'RV-0007',
      routeId: 'rt_4',
      assignedWorker: 'Praveen Raj M.',
      visitDate: dateOnlyDaysAgo(4),
      scheduledTime: '07:30',
      completedTime: '09:50',
      machineSequence: ['mac_11'],
      status: 'completed',
      items: [
        { id: 'vi_11', machineId: 'mac_11', slotId: slotOf('mac_11', 'C2').id, slotCode: 'C2', productId: slotOf('mac_11', 'C2').productId!, openingCount: 3, plannedUnits: 6, actualLoaded: 6, removedExpired: 0, closingCount: 9, unitPriceSnapshot: slotOf('mac_11', 'C2').price, warehouseBatchRef: 'WH-TRY-04', note: '' },
      ],
      notes: 'Trichy Rail Plaza replenishment.',
      approvedBy: 'Karthikeyan Sundaram',
      completedAt: daysAgo(4, '09:50'),
      createdAt: daysAgo(5),
      updatedAt: daysAgo(4, '09:50'),
    },
    {
      id: 'vis_8',
      refNo: 'RV-0008',
      routeId: 'rt_1',
      assignedWorker: 'Muthuvel Rajendran',
      visitDate: dateOnlyDaysAgo(8),
      scheduledTime: '08:00',
      machineSequence: ['mac_6'],
      status: 'reversed',
      items: [
        { id: 'vi_12', machineId: 'mac_6', slotId: slotOf('mac_6', 'A1').id, slotCode: 'A1', productId: slotOf('mac_6', 'A1').productId!, openingCount: 6, plannedUnits: 5, actualLoaded: 5, removedExpired: 0, closingCount: 11, unitPriceSnapshot: slotOf('mac_6', 'A1').price, warehouseBatchRef: 'WH-B2612-00', note: 'Reversed duplicate posting.' },
      ],
      notes: 'Duplicate visit entry reversed by stock clerk.',
      reversedAt: daysAgo(8, '11:20'),
      reversalReason: 'Duplicate dispatch logged for Tower 2 mezzanine.',
      createdAt: daysAgo(8),
      updatedAt: daysAgo(8, '11:20'),
    },
    {
      id: 'vis_9',
      refNo: 'RV-0009',
      routeId: 'rt_4',
      assignedWorker: 'Praveen Raj M.',
      visitDate: dateOnlyDaysAgo(-1),
      scheduledTime: '08:00',
      machineSequence: ['mac_10', 'mac_11'],
      status: 'draft',
      items: [
        { id: 'vi_13', machineId: 'mac_11', slotId: slotOf('mac_11', 'A1').id, slotCode: 'A1', productId: slotOf('mac_11', 'A1').productId!, openingCount: slotOf('mac_11', 'A1').filledCount, plannedUnits: 4, actualLoaded: 0, removedExpired: 0, closingCount: slotOf('mac_11', 'A1').filledCount, unitPriceSnapshot: slotOf('mac_11', 'A1').price, warehouseBatchRef: 'WH-TRY-05', note: '' },
      ],
      notes: 'Upcoming route draft pending cooling repair at Madurai.',
      createdAt: daysAgo(0, '09:00'),
      updatedAt: daysAgo(0, '09:00'),
    },
  ];

  // Build rich sales & reconciliation records across 21 days
  const salesSpecs: Array<{
    days: number;
    machineId: string;
    slotCode: string;
    opening: number;
    filled: number;
    removed: number;
    sold: number;
    actualClosing: number;
    status: SalesReconciliation['status'];
    note: string;
  }> = [
    { days: 20, machineId: 'mac_1', slotCode: 'C1', opening: 10, filled: 0, removed: 0, sold: 6, actualClosing: 4, status: 'posted', note: 'Morning coffee counter' },
    { days: 18, machineId: 'mac_5', slotCode: 'D1', opening: 10, filled: 4, removed: 0, sold: 8, actualClosing: 6, status: 'posted', note: 'Peak OMR shift sales' },
    { days: 16, machineId: 'mac_3', slotCode: 'A1', opening: 12, filled: 0, removed: 0, sold: 7, actualClosing: 5, status: 'posted', note: 'Evening metro rush' },
    { days: 14, machineId: 'mac_7', slotCode: 'B1', opening: 12, filled: 0, removed: 0, sold: 9, actualClosing: 3, status: 'posted', note: 'Weekend mall footfall' },
    { days: 12, machineId: 'mac_8', slotCode: 'C2', opening: 10, filled: 6, removed: 1, sold: 10, actualClosing: 5, status: 'posted', note: 'Exam week demand' },
    { days: 10, machineId: 'mac_1', slotCode: 'A2', opening: 12, filled: 0, removed: 0, sold: 8, actualClosing: 4, status: 'posted', note: 'Routine counter log' },
    { days: 9, machineId: 'mac_6', slotCode: 'B2', opening: 14, filled: 0, removed: 0, sold: 11, actualClosing: 3, status: 'posted', note: 'Mezzanine snacks' },
    { days: 7, machineId: 'mac_11', slotCode: 'C1', opening: 10, filled: 4, removed: 0, sold: 9, actualClosing: 5, status: 'posted', note: 'Night train departures' },
    { days: 6, machineId: 'mac_9', slotCode: 'A1', opening: 14, filled: 0, removed: 0, sold: 10, actualClosing: 4, status: 'posted', note: 'Hostel late evening' },
    { days: 5, machineId: 'mac_5', slotCode: 'C3', opening: 10, filled: 6, removed: 0, sold: 11, actualClosing: 5, status: 'posted', note: 'High velocity beverage' },
    { days: 4, machineId: 'mac_2', slotCode: 'A2', opening: 12, filled: 0, removed: 0, sold: 9, actualClosing: 3, status: 'posted', note: '3rd floor coffee run' },
    { days: 3, machineId: 'mac_4', slotCode: 'B3', opening: 14, filled: 0, removed: 1, sold: 6, actualClosing: 6, status: 'pending_review', note: 'Short 1 unit after coil jam reported' },
    { days: 2, machineId: 'mac_3', slotCode: 'D3', opening: 10, filled: 0, removed: 0, sold: 7, actualClosing: 2, status: 'pending_review', note: 'Variance -1 flagged during count' },
    { days: 1, machineId: 'mac_1', slotCode: 'D1', opening: 10, filled: 2, removed: 0, sold: 8, actualClosing: 4, status: 'posted', note: 'Balanced closing count' },
    { days: 1, machineId: 'mac_10', slotCode: 'A1', opening: 12, filled: 0, removed: 0, sold: 6, actualClosing: 6, status: 'posted', note: 'Hospital lobby daytime' },
    { days: 0, machineId: 'mac_5', slotCode: 'A1', opening: 12, filled: 0, removed: 0, sold: 5, actualClosing: 7, status: 'draft', note: 'Morning counter awaiting submission' },
  ];

  const sales: SalesReconciliation[] = salesSpecs.map((spec, idx) => {
    const slot = slotOf(spec.machineId, spec.slotCode);
    const expectedClosing = calcExpectedClosing(spec.opening, spec.filled, spec.removed, spec.sold);
    const variance = calcVariance(spec.actualClosing, expectedClosing);
    const grossAmount = calcGrossSales(spec.sold, slot.price);
    const ts = daysAgo(spec.days, '18:30');
    return {
      id: `sal_${idx + 1}`,
      refNo: `SR-${String(idx + 1).padStart(4, '0')}`,
      machineId: spec.machineId,
      slotId: slot.id,
      slotCode: slot.slotCode,
      productId: slot.productId!,
      date: dateOnlyDaysAgo(spec.days),
      recordedSalesUnits: spec.sold,
      sellingRate: slot.price,
      openingStock: spec.opening,
      filledUnits: spec.filled,
      removedUnits: spec.removed,
      expectedClosing,
      actualClosing: spec.actualClosing,
      variance,
      grossAmount,
      status: spec.status,
      entrySource: 'manual_counter_entry',
      reviewedBy: spec.status === 'posted' ? 'Anitha Krishnan' : undefined,
      postedAt: spec.status === 'posted' ? ts : undefined,
      notes: spec.note,
      createdAt: ts,
      updatedAt: ts,
    };
  });

  // Add a few extra posted sales for realistic INR revenue scale (monthly aggregates)
  const extraMonthlyRevenueSeeds: Array<{ machineId: string; slotCode: string; units: number; days: number; note: string }> = [
    { machineId: 'mac_1', slotCode: 'B1', units: 68, days: 19, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_2', slotCode: 'B1', units: 52, days: 17, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_3', slotCode: 'B2', units: 74, days: 15, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_4', slotCode: 'A1', units: 46, days: 13, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_5', slotCode: 'B3', units: 82, days: 11, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_6', slotCode: 'C1', units: 55, days: 8, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_7', slotCode: 'C2', units: 64, days: 6, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_8', slotCode: 'B4', units: 59, days: 5, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_9', slotCode: 'D2', units: 48, days: 4, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_10', slotCode: 'B2', units: 39, days: 3, note: 'Weekly posted counter roll-up (demo)' },
    { machineId: 'mac_11', slotCode: 'D4', units: 71, days: 2, note: 'Weekly posted counter roll-up (demo)' },
    // November 2026 baseline for site commission comparison
    { machineId: 'mac_1', slotCode: 'C2', units: 110, days: 36, note: 'Nov 2026 settled counter summary (demo)' },
    { machineId: 'mac_3', slotCode: 'C3', units: 96, days: 36, note: 'Nov 2026 settled counter summary (demo)' },
    { machineId: 'mac_5', slotCode: 'D3', units: 120, days: 36, note: 'Nov 2026 settled counter summary (demo)' },
    { machineId: 'mac_7', slotCode: 'A3', units: 88, days: 36, note: 'Nov 2026 settled counter summary (demo)' },
  ];

  extraMonthlyRevenueSeeds.forEach((item, i) => {
    const idx = sales.length + 1;
    const slot = slotOf(item.machineId, item.slotCode);
    const ts = daysAgo(item.days, '19:15');
    sales.push({
      id: `sal_x_${i + 1}`,
      refNo: `SR-${String(idx).padStart(4, '0')}`,
      machineId: item.machineId,
      slotId: slot.id,
      slotCode: slot.slotCode,
      productId: slot.productId!,
      date: dateOnlyDaysAgo(item.days),
      recordedSalesUnits: item.units,
      sellingRate: slot.price,
      openingStock: item.units + 4,
      filledUnits: 0,
      removedUnits: 0,
      expectedClosing: 4,
      actualClosing: 4,
      variance: 0,
      grossAmount: calcGrossSales(item.units, slot.price),
      status: 'posted',
      entrySource: 'manual_counter_entry',
      reviewedBy: 'Anitha Krishnan',
      postedAt: ts,
      notes: item.note,
      createdAt: ts,
      updatedAt: ts,
    });
  });

  const tickets: MaintenanceTicket[] = [
    {
      id: 'tkt_1',
      ticketNo: 'MT-0001',
      machineId: 'mac_4',
      faultLabel: 'Coil Jam / Stuck Spiral',
      severity: 'high',
      markOutOfService: true,
      reportedTime: daysAgo(1, '13:10'),
      scheduledTime: daysAgo(0, '15:00'),
      downtimeHours: 21,
      technician: 'Senthil Nathan P.',
      partsUsed: [{ partName: 'Spiral Motor Coupling 12V', qty: 1, unitCost: 420 }],
      partsCost: 420,
      stage: 'in_progress',
      completionNote: 'Replaced bent spiral collar; testing dispense cycle.',
      reopenedCount: 0,
      createdAt: daysAgo(1, '13:10'),
      updatedAt: daysAgo(0, '10:00'),
    },
    {
      id: 'tkt_2',
      ticketNo: 'MT-0002',
      machineId: 'mac_10',
      faultLabel: 'Cooling Compressor Fault',
      severity: 'critical',
      markOutOfService: true,
      reportedTime: daysAgo(0, '07:45'),
      scheduledTime: daysAgo(0, '16:30'),
      downtimeHours: 3.5,
      technician: 'Aravindhan K.',
      partsUsed: [],
      partsCost: 0,
      stage: 'diagnosed',
      completionNote: 'Cabinet temp reading 16°C (above chilled target). Relay check scheduled.',
      reopenedCount: 0,
      createdAt: daysAgo(0, '07:45'),
      updatedAt: daysAgo(0, '09:20'),
    },
    {
      id: 'tkt_3',
      ticketNo: 'MT-0003',
      machineId: 'mac_3',
      faultLabel: 'Drop Sensor Misalignment',
      severity: 'medium',
      markOutOfService: false,
      reportedTime: daysAgo(2, '16:20'),
      scheduledTime: daysAgo(-1, '10:00'),
      downtimeHours: 0,
      technician: 'Deepak Vijay T.',
      partsUsed: [],
      partsCost: 0,
      stage: 'scheduled',
      completionNote: 'Occasional double-check warning; machine remains active.',
      reopenedCount: 0,
      createdAt: daysAgo(2, '16:20'),
      updatedAt: daysAgo(1, '12:00'),
    },
    {
      id: 'tkt_4',
      ticketNo: 'MT-0004',
      machineId: 'mac_8',
      faultLabel: 'Display Flicker / Keypad',
      severity: 'low',
      markOutOfService: false,
      reportedTime: daysAgo(3, '11:00'),
      downtimeHours: 0,
      technician: 'Senthil Nathan P.',
      partsUsed: [],
      partsCost: 0,
      stage: 'reported',
      completionNote: 'Key "3" requires firmer press during afternoon rush.',
      reopenedCount: 0,
      createdAt: daysAgo(3, '11:00'),
      updatedAt: daysAgo(3, '11:00'),
    },
    {
      id: 'tkt_5',
      ticketNo: 'MT-0005',
      machineId: 'mac_1',
      faultLabel: 'Bill / Coin Acceptor Jam',
      severity: 'medium',
      markOutOfService: false,
      reportedTime: daysAgo(18, '10:15'),
      resolvedTime: daysAgo(18, '12:45'),
      downtimeHours: 2.5,
      technician: 'Senthil Nathan P.',
      partsUsed: [{ partName: 'Opto Cleaning Card Pack', qty: 1, unitCost: 150 }],
      partsCost: 150,
      stage: 'closed',
      completionNote: 'Cleared jammed ₹20 note and cleaned validator rollers.',
      reopenedCount: 0,
      createdAt: daysAgo(18, '10:15'),
      updatedAt: daysAgo(18, '12:45'),
    },
    {
      id: 'tkt_6',
      ticketNo: 'MT-0006',
      machineId: 'mac_7',
      faultLabel: 'Door Gasket / Seal Wear',
      severity: 'low',
      markOutOfService: false,
      reportedTime: daysAgo(14, '09:00'),
      resolvedTime: daysAgo(14, '11:30'),
      downtimeHours: 2.5,
      technician: 'Aravindhan K.',
      partsUsed: [{ partName: 'Rubber Door Seal 185cm', qty: 1, unitCost: 680 }],
      partsCost: 680,
      stage: 'closed',
      completionNote: 'Replaced lower seal strip; condensation resolved.',
      reopenedCount: 0,
      createdAt: daysAgo(14, '09:00'),
      updatedAt: daysAgo(14, '11:30'),
    },
    {
      id: 'tkt_7',
      ticketNo: 'MT-0007',
      machineId: 'mac_5',
      faultLabel: 'Power Supply Reset Needed',
      severity: 'medium',
      markOutOfService: false,
      reportedTime: daysAgo(22, '08:10'),
      resolvedTime: daysAgo(22, '09:40'),
      downtimeHours: 1.5,
      technician: 'Deepak Vijay T.',
      partsUsed: [{ partName: 'Surge Protector Module', qty: 1, unitCost: 540 }],
      partsCost: 540,
      stage: 'resolved',
      completionNote: 'Installed inline surge guard after grid fluctuation.',
      reopenedCount: 0,
      createdAt: daysAgo(22, '08:10'),
      updatedAt: daysAgo(22, '09:40'),
    },
  ];

  // Build Commission Statements derived from actual posted sales in store
  const buildStatement = (
    id: string,
    refNo: string,
    siteId: string,
    period: string,
    status: SiteCommissionStatement['status'],
    paidAmount: number,
    expenseAmount: number,
  ): SiteCommissionStatement => {
    const site = sites.find((s) => s.id === siteId)!;
    const siteMachineIds = new Set(machines.filter((m) => m.siteId === siteId).map((m) => m.id));
    const periodSales = roundCurrency(
      sales
        .filter((s) => s.status === 'posted' && siteMachineIds.has(s.machineId) && s.date.startsWith(period))
        .reduce((acc, s) => acc + s.grossAmount, 0),
    );
    const payable = calcCommissionPayable(
      site.commissionRuleType,
      periodSales,
      site.commissionRatePct,
      site.fixedMonthlyRent,
    );
    const netBalance = calcNetCommissionBalance(payable, expenseAmount, paidAmount);
    return {
      id,
      refNo,
      siteId,
      machineId: 'ALL',
      period,
      periodStart: `${period}-01`,
      periodEnd: period === '2026-11' ? '2026-11-30' : '2026-12-31',
      salesAmount: periodSales,
      agreementRuleType: site.commissionRuleType,
      agreementRuleLabel: buildCommissionRuleLabel(
        site.commissionRuleType,
        site.commissionRatePct,
        site.fixedMonthlyRent,
      ),
      commissionRatePct: site.commissionRatePct,
      fixedRentSnapshot: site.fixedMonthlyRent,
      commissionPayable: payable,
      paidAmount,
      expenseAmount,
      netBalance,
      status,
      paymentHistory:
        paidAmount > 0
          ? [
              {
                id: `pay_${id}_1`,
                date: period === '2026-11' ? '2026-12-06' : '2026-12-22',
                amount: paidAmount,
                method: 'bank_transfer_demo',
                reference: `DEMO-UTR-${refNo.slice(-4)}`,
                note: 'Simulated local settlement entry.',
              },
            ]
          : [],
      notes: `Generated from posted ${period} sales counters.`,
      createdAt: daysAgo(period === '2026-11' ? 20 : 2),
      updatedAt: daysAgo(1),
    };
  };

  const commissions: SiteCommissionStatement[] = [
    buildStatement('com_1', 'CS-0001', 'site_1', '2026-12', 'posted', 0, 150),
    buildStatement('com_2', 'CS-0002', 'site_2', '2026-12', 'reviewed', 0, 0),
    buildStatement('com_3', 'CS-0003', 'site_3', '2026-12', 'draft', 0, 0),
    buildStatement('com_4', 'CS-0004', 'site_4', '2026-12', 'posted', 0, 0),
    buildStatement('com_5', 'CS-0005', 'site_5', '2026-12', 'settled', 6000, 0),
    buildStatement('com_6', 'CS-0006', 'site_6', '2026-12', 'draft', 0, 0),
    buildStatement('com_7', 'CS-0007', 'site_7', '2026-12', 'reviewed', 0, 200),
    buildStatement('com_8', 'CS-0008', 'site_8', '2026-12', 'draft', 0, 0),
    // Settled prior month statements
    buildStatement('com_9', 'CS-0009', 'site_1', '2026-11', 'settled', 594, 0),
    buildStatement('com_10', 'CS-0010', 'site_4', '2026-11', 'settled', 672, 0),
  ];

  // Fix settled paidAmount on Nov statements to exact payable
  for (const c of commissions) {
    if (c.status === 'settled' && c.period === '2026-11') {
      c.paidAmount = Math.max(0, c.commissionPayable - c.expenseAmount);
      c.netBalance = 0;
      if (c.paymentHistory.length > 0) c.paymentHistory[0].amount = c.paidAmount;
    }
  }

  const stockLedger: StockLedgerEntry[] = [
    { id: 'led_1', refNo: 'SL-0001', timestamp: daysAgo(1, '09:40'), scope: 'warehouse', productId: 'prd_1', movementType: 'refill_dispatch', qtyDelta: -8, balanceAfter: 140, sourceRefType: 'visit', sourceRefId: 'vis_1', actorRole: 'refill_worker', note: 'Dispatched for RV-0001 (VM-CHN-001)' },
    { id: 'led_2', refNo: 'SL-0002', timestamp: daysAgo(1, '09:40'), scope: 'slot', productId: 'prd_1', machineId: 'mac_1', slotCode: 'A1', movementType: 'refill_load', qtyDelta: 8, balanceAfter: 11, sourceRefType: 'visit', sourceRefId: 'vis_1', actorRole: 'refill_worker', note: 'Loaded during RV-0001' },
    { id: 'led_3', refNo: 'SL-0003', timestamp: daysAgo(1, '09:40'), scope: 'slot', productId: 'prd_2', machineId: 'mac_1', slotCode: 'C1', movementType: 'expired_remove', qtyDelta: -1, balanceAfter: 8, sourceRefType: 'visit', sourceRefId: 'vis_1', actorRole: 'refill_worker', note: 'Expired unit removed during RV-0001' },
    { id: 'led_4', refNo: 'SL-0004', timestamp: daysAgo(2, '14:00'), scope: 'warehouse', productId: 'prd_3', movementType: 'purchase_in', qtyDelta: 120, balanceAfter: 260, sourceRefType: 'manual', sourceRefId: 'prd_3', actorRole: 'stock_clerk', note: 'Warehouse replenishment batch WH-2612' },
    { id: 'led_5', refNo: 'SL-0005', timestamp: daysAgo(1, '18:30'), scope: 'slot', productId: 'prd_1', machineId: 'mac_1', slotCode: 'D1', movementType: 'sale_record', qtyDelta: -8, balanceAfter: 4, sourceRefType: 'sale', sourceRefId: 'sal_14', actorRole: 'refill_worker', note: 'Manual sales counter posted (SR-0014)' },
    { id: 'led_6', refNo: 'SL-0006', timestamp: daysAgo(8, '11:20'), scope: 'warehouse', productId: 'prd_7', movementType: 'reversal', qtyDelta: 5, balanceAfter: 132, sourceRefType: 'reversal', sourceRefId: 'vis_8', actorRole: 'stock_clerk', note: 'Stock returned from reversed visit RV-0008' },
  ];

  const activities: ActivityLogEntry[] = [
    { id: 'act_1', timestamp: daysAgo(0, '09:20'), actorRole: 'service_technician', actorName: 'Aravindhan K.', module: 'Maintenance', action: 'diagnosed', entityType: 'ticket', entityId: 'tkt_2', entityRef: 'MT-0002', summary: 'Diagnosed compressor relay issue on VM-CHN-0010 (Madurai MedCare Wing); marked out of service.' },
    { id: 'act_2', timestamp: daysAgo(0, '08:15'), actorRole: 'stock_clerk', actorName: 'Priya Dharshini V.', module: 'Refill Visits', action: 'planned', entityType: 'visit', entityId: 'vis_2', entityRef: 'RV-0002', summary: 'Scheduled urgent afternoon refill RV-0002 for VM-CHN-002 (2 empty slots).' },
    { id: 'act_3', timestamp: daysAgo(1, '18:30'), actorRole: 'site_manager', actorName: 'Anitha Krishnan', module: 'Sales & Reconciliation', action: 'posted', entityType: 'sale', entityId: 'sal_14', entityRef: 'SR-0014', summary: 'Posted balanced sales reconciliation SR-0014 for VM-CHN-001 slot D1.' },
    { id: 'act_4', timestamp: daysAgo(1, '13:10'), actorRole: 'refill_worker', actorName: 'Dinesh Kumar S.', module: 'Maintenance', action: 'reported', entityType: 'ticket', entityId: 'tkt_1', entityRef: 'MT-0001', summary: 'Reported coil jam on VM-CHN-004 slot B3; machine taken out of service.' },
    { id: 'act_5', timestamp: daysAgo(1, '09:40'), actorRole: 'refill_worker', actorName: 'Muthuvel Rajendran', module: 'Refill Visits', action: 'completed', entityType: 'visit', entityId: 'vis_1', entityRef: 'RV-0001', summary: 'Completed refill RV-0001 across VM-CHN-001 and VM-CHN-005 (21 units loaded, 1 expired removed).' },
    { id: 'act_6', timestamp: daysAgo(2, '15:10'), actorRole: 'owner', actorName: 'Karthikeyan Sundaram', module: 'Site Accounts', action: 'settled', entityType: 'commission', entityId: 'com_5', entityRef: 'CS-0005', summary: 'Recorded demo settlement of ₹6,000 for Velachery Grand Atrium (2026-12).' },
  ];

  return {
    schemaVersion: SCHEMA_VERSION,
    seededAt: daysAgo(0, '09:00'),
    lastSavedAt: daysAgo(0, '09:20'),
    activeRole: 'owner',
    sites,
    slotTemplates,
    machines,
    products,
    machineSlots,
    routes,
    visits,
    stockLedger,
    sales,
    tickets,
    commissions,
    activities,
    settings: DEFAULT_SETTINGS,
  };
}
