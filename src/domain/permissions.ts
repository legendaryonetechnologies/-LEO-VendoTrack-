import type { RoleId } from './types';

export interface RoleMeta {
  id: RoleId;
  label: string;
  shortLabel: string;
  demoUserName: string;
  description: string;
  badgeColor: string;
}

export const ROLE_CATALOG: Record<RoleId, RoleMeta> = {
  owner: {
    id: 'owner',
    label: 'Vending Business Owner',
    shortLabel: 'Owner',
    demoUserName: 'Karthikeyan Sundaram',
    description: 'Full operational access, approvals, commission posting, configuration and data reset.',
    badgeColor: 'bg-teal-900 text-lime-neon',
  },
  refill_worker: {
    id: 'refill_worker',
    label: 'Route Refill Worker',
    shortLabel: 'Refill Worker',
    demoUserName: 'Muthuvel Rajendran',
    description: 'View routes & slot maps, execute refill visits, log sales counters and report faults.',
    badgeColor: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-900/40 dark:text-emerald-200',
  },
  service_technician: {
    id: 'service_technician',
    label: 'Service Technician',
    shortLabel: 'Technician',
    demoUserName: 'Senthil Nathan P.',
    description: 'Manage maintenance tickets, machine out-of-service states, parts used and reopen repairs.',
    badgeColor: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  },
  stock_clerk: {
    id: 'stock_clerk',
    label: 'Stock Clerk',
    shortLabel: 'Stock Clerk',
    demoUserName: 'Priya Dharshini V.',
    description: 'Manage warehouse stock, SKU catalog, slot configurations and refill pick-list allocations.',
    badgeColor: 'bg-sky-100 text-sky-900 dark:bg-sky-900/40 dark:text-sky-200',
  },
  site_manager: {
    id: 'site_manager',
    label: 'Site Account Manager',
    shortLabel: 'Site Manager',
    demoUserName: 'Anitha Krishnan',
    description: 'Manage site agreements, review sales reconciliations, commission statements and reports.',
    badgeColor: 'bg-violet-100 text-violet-900 dark:bg-violet-900/40 dark:text-violet-200',
  },
};

export type PermissionAction =
  | 'sites.view' | 'sites.manage'
  | 'machines.view' | 'machines.manage'
  | 'catalog.view' | 'catalog.manage'
  | 'slots.view' | 'slots.manage'
  | 'routes.view' | 'routes.manage'
  | 'visits.view' | 'visits.execute' | 'visits.approve' | 'visits.reverse'
  | 'sales.view' | 'sales.record' | 'sales.review'
  | 'tickets.view' | 'tickets.create' | 'tickets.manage'
  | 'accounts.view' | 'accounts.manage' | 'accounts.settle'
  | 'reports.view' | 'reports.export'
  | 'settings.view' | 'settings.manage'
  | 'data.reset';

const ALL_PERMISSIONS: PermissionAction[] = [
  'sites.view', 'sites.manage',
  'machines.view', 'machines.manage',
  'catalog.view', 'catalog.manage',
  'slots.view', 'slots.manage',
  'routes.view', 'routes.manage',
  'visits.view', 'visits.execute', 'visits.approve', 'visits.reverse',
  'sales.view', 'sales.record', 'sales.review',
  'tickets.view', 'tickets.create', 'tickets.manage',
  'accounts.view', 'accounts.manage', 'accounts.settle',
  'reports.view', 'reports.export',
  'settings.view', 'settings.manage',
  'data.reset',
];

export const ROLE_PERMISSIONS: Record<RoleId, PermissionAction[]> = {
  owner: ALL_PERMISSIONS,
  refill_worker: [
    'sites.view', 'machines.view', 'catalog.view', 'slots.view',
    'routes.view', 'visits.view', 'visits.execute',
    'sales.view', 'sales.record',
    'tickets.view', 'tickets.create',
    'reports.view',
  ],
  service_technician: [
    'sites.view', 'machines.view', 'catalog.view', 'slots.view',
    'routes.view', 'visits.view',
    'tickets.view', 'tickets.create', 'tickets.manage',
    'reports.view',
  ],
  stock_clerk: [
    'sites.view', 'machines.view',
    'catalog.view', 'catalog.manage',
    'slots.view', 'slots.manage',
    'routes.view', 'routes.manage',
    'visits.view', 'visits.execute', 'visits.approve',
    'sales.view',
    'tickets.view', 'tickets.create',
    'reports.view', 'reports.export',
  ],
  site_manager: [
    'sites.view', 'sites.manage',
    'machines.view', 'machines.manage',
    'catalog.view', 'slots.view',
    'routes.view', 'visits.view',
    'sales.view', 'sales.record', 'sales.review',
    'tickets.view', 'tickets.create',
    'accounts.view', 'accounts.manage', 'accounts.settle',
    'reports.view', 'reports.export',
    'settings.view',
  ],
};

export function hasPermission(role: RoleId, action: PermissionAction): boolean {
  return ROLE_PERMISSIONS[role]?.includes(action) ?? false;
}
