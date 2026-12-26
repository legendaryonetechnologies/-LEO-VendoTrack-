import React, { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  BarChart3,
  Bell,
  Building2,
  Calculator,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Grid3X3,
  LayoutDashboard,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Route,
  Search,
  Server,
  Settings,
  ShieldAlert,
  Sun,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { useVendoStore } from '../../store/useVendoStore';
import { ROLE_CATALOG, hasPermission, type PermissionAction } from '../../domain/permissions';
import { ROLE_IDS } from '../../domain/types';
import { isSlotLowStock } from '../../domain/rules';
import { BrandLogo } from '../ui/BrandLogo';
import { ToastContainer } from '../ui/ToastContainer';
import { GlobalSearchModal } from './GlobalSearchModal';
import { NotificationsDrawer } from './NotificationsDrawer';
import { cn } from '../../lib/utils';

interface NavItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  permission?: PermissionAction;
}

interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Operations',
    items: [
      { label: 'Dashboard', to: '/', icon: <LayoutDashboard className="h-4 w-4" /> },
    ],
  },
  {
    id: 'assets',
    label: 'Sites & Assets',
    items: [
      { label: 'Sites Registry', to: '/sites', icon: <Building2 className="h-4 w-4" />, permission: 'sites.view' },
      { label: 'Machine Registry', to: '/machines', icon: <Server className="h-4 w-4" />, permission: 'machines.view' },
    ],
  },
  {
    id: 'inventory',
    label: 'Inventory & Slots',
    items: [
      { label: 'Product Catalog', to: '/catalog', icon: <Package className="h-4 w-4" />, permission: 'catalog.view' },
      { label: 'Slot Planner', to: '/slots', icon: <Grid3X3 className="h-4 w-4" />, permission: 'slots.view' },
    ],
  },
  {
    id: 'field',
    label: 'Field Routes',
    items: [
      { label: 'Refill Routes', to: '/routes', icon: <Route className="h-4 w-4" />, permission: 'routes.view' },
      { label: 'Refill Visits', to: '/visits', icon: <Truck className="h-4 w-4" />, permission: 'visits.view' },
    ],
  },
  {
    id: 'finance_service',
    label: 'Sales & Service',
    items: [
      { label: 'Sales & Reconciliation', to: '/sales', icon: <Calculator className="h-4 w-4" />, permission: 'sales.view' },
      { label: 'Maintenance Tickets', to: '/maintenance', icon: <Wrench className="h-4 w-4" />, permission: 'tickets.view' },
    ],
  },
  {
    id: 'analytics',
    label: 'Accounts & Reports',
    items: [
      { label: 'Site Accounts', to: '/accounts', icon: <FileSpreadsheet className="h-4 w-4" />, permission: 'accounts.view' },
      { label: 'Reports Centre', to: '/reports', icon: <BarChart3 className="h-4 w-4" />, permission: 'reports.view' },
    ],
  },
  {
    id: 'system',
    label: 'Administration',
    items: [
      { label: 'Settings', to: '/settings', icon: <Settings className="h-4 w-4" />, permission: 'settings.view' },
    ],
  },
];

export const AppShell: React.FC = () => {
  const { activeRole, setActiveRole, settings, toggleTheme, machineSlots, tickets, sales } = useVendoStore();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [noticesOpen, setNoticesOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    assets: true,
    inventory: true,
    field: true,
    finance_service: true,
    analytics: true,
    system: true,
  });
  const location = useLocation();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setProfileOpen(false);
  }, [location.pathname]);

  const alertCount = useMemo(() => {
    const oos = tickets.filter((t) => t.markOutOfService && t.stage !== 'resolved' && t.stage !== 'closed').length;
    const varReview = sales.filter((s) => s.status === 'pending_review').length;
    const lowMachines = new Set(
      machineSlots.filter((s) => isSlotLowStock(s, settings.lowStockThresholdPct)).map((s) => s.machineId),
    ).size;
    return oos + varReview + lowMachines;
  }, [tickets, sales, machineSlots, settings.lowStockThresholdPct]);

  const roleMeta = ROLE_CATALOG[activeRole];

  const pageLabel = useMemo(() => {
    const p = location.pathname;
    if (p === '/') return 'Dashboard';
    const seg = p.split('/').filter(Boolean)[0];
    const map: Record<string, string> = {
      sites: 'Sites & Machine Registry',
      machines: 'Machine Registry',
      catalog: 'Product Catalog',
      slots: 'Slot-Level Refill Planner',
      routes: 'Refill Routes',
      visits: 'Refill Visits',
      sales: 'Sales & Reconciliation',
      maintenance: 'Maintenance Tickets',
      accounts: 'Site Accounts & Commissions',
      reports: 'Reports Centre',
      settings: 'Settings',
    };
    return map[seg] ?? 'Workspace';
  }, [location.pathname]);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#072E30] text-[#DCEAEA]">
      {/* Brand */}
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-3">
        <BrandLogo compact={collapsed && !isMobile} darkBg />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-[#A3E635] cursor-pointer"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Nav links */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-3" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (item) => !item.permission || hasPermission(activeRole, item.permission),
          );
          if (visibleItems.length === 0) return null;
          const isOpen = openGroups[group.id] !== false;

          return (
            <div key={group.id}>
              {(!collapsed || isMobile) && (
                <button
                  type="button"
                  onClick={() => setOpenGroups((g) => ({ ...g, [group.id]: !isOpen }))}
                  className="mb-1 flex w-full items-center justify-between px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-white/45 hover:text-[#A3E635] cursor-pointer"
                >
                  <span>{group.label}</span>
                  {isOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                </button>
              )}
              {(isOpen || (collapsed && !isMobile)) && (
                <div className="space-y-0.5">
                  {visibleItems.map((item) => (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.to === '/'}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors',
                          isActive
                            ? 'bg-[#0F4C4F] text-[#A3E635]'
                            : 'text-white/80 hover:bg-white/8 hover:text-white',
                          collapsed && !isMobile && 'justify-center px-2',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <span className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-[#A3E635]" />
                          )}
                          <span className={cn(isActive ? 'text-[#A3E635]' : 'text-white/65 group-hover:text-[#A3E635]')}>
                            {item.icon}
                          </span>
                          {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                        </>
                      )}
                    </NavLink>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      {/* Footer brand */}
      <div className="border-t border-white/10 p-3">
        {!collapsed || isMobile ? (
          <div className="rounded-lg bg-white/5 px-2.5 py-2 text-[11px] leading-snug text-white/65">
            <div className="font-semibold text-[#A3E635]">Frontend Demo Mode</div>
            <div className="mt-0.5">Local browser storage only. Powered by Legendary One.</div>
          </div>
        ) : (
          <div className="flex justify-center text-[10px] font-bold text-[#A3E635]" title="Powered by Legendary One">
            L1
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F3F6F6] text-[#0B2425] dark:bg-[#061819] dark:text-[#EEF7F7]">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden md:flex md:flex-col md:fixed md:inset-y-0 md:left-0 z-30 transition-all duration-200 no-print',
          collapsed ? 'md:w-[64px]' : 'md:w-[238px]',
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex md:hidden bg-[#052224]/60 backdrop-blur-[1px] no-print"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileOpen(false);
          }}
        >
          <div className="w-[260px] h-full shadow-2xl">{renderSidebarContent(true)}</div>
        </div>
      )}

      {/* Main Content */}
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col transition-all duration-200',
          collapsed ? 'md:pl-[64px]' : 'md:pl-[238px]',
        )}
      >
        {/* Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-[#DBE5E5] bg-white/95 px-4 backdrop-blur dark:border-[#183E41] dark:bg-[#0B2426]/95 no-print">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-[#415C5D] hover:bg-[#EEF7F7] md:hidden cursor-pointer dark:text-[#B4CCCC]"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#657E7F] dark:text-[#7FA0A1]">
              <span className="font-semibold text-[#0B4345] dark:text-[#A3E635]">LEO VendoTrack</span>
              <span>/</span>
              <span className="font-medium text-[#0B2425] dark:text-[#EEF7F7] truncate">{pageLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex h-8 items-center gap-2 rounded-lg border border-[#DBE5E5] bg-[#F3F6F6] px-2.5 text-xs text-[#657E7F] transition-colors hover:border-[#167377] hover:text-[#0B2425] cursor-pointer dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#B4CCCC]"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Search records...</span>
              <kbd className="hidden lg:inline rounded bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#415C5D] border border-[#DBE5E5] dark:bg-[#0B2426] dark:border-[#235458] dark:text-[#A3E635]">
                Ctrl K
              </kbd>
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBE5E5] bg-white text-[#415C5D] hover:bg-[#EEF7F7] hover:text-[#0B4345] cursor-pointer dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#A3E635]"
              aria-label="Toggle light/dark theme"
              title="Toggle light/dark theme"
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications / Exceptions Queue */}
            <button
              type="button"
              onClick={() => setNoticesOpen(true)}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBE5E5] bg-white text-[#415C5D] hover:bg-[#EEF7F7] hover:text-[#0B4345] cursor-pointer dark:border-[#235458] dark:bg-[#0E2D30] dark:text-[#B4CCCC]"
              aria-label="Open exceptions queue"
              title="Exceptions & Action Queue"
            >
              <Bell className="h-4 w-4" />
              {alertCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#A3E635] px-1 text-[10px] font-extrabold text-[#052224]">
                  {alertCount > 99 ? '99+' : alertCount}
                </span>
              )}
            </button>

            {/* Role Switcher Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex h-8 items-center gap-2 rounded-lg border border-[#DBE5E5] bg-white pl-1.5 pr-2.5 text-left hover:border-[#167377] cursor-pointer dark:border-[#235458] dark:bg-[#0E2D30]"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0B4345] text-[10px] font-bold text-[#A3E635]">
                  {roleMeta.shortLabel.slice(0, 2).toUpperCase()}
                </span>
                <span className="hidden md:block leading-tight">
                  <span className="block text-[11px] font-semibold text-[#0B2425] dark:text-[#EEF7F7]">
                    {roleMeta.shortLabel}
                  </span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#657E7F]" />
              </button>

              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 top-10 z-40 w-72 overflow-hidden rounded-xl border border-[#C2D2D2] bg-white shadow-xl dark:border-[#235458] dark:bg-[#0B2426]">
                    <div className="border-b border-[#DBE5E5] bg-[#F7FAFA] px-3.5 py-2.5 dark:border-[#183E41] dark:bg-[#091F21]">
                      <div className="text-xs font-bold text-[#0B2425] dark:text-[#EEF7F7]">
                        {roleMeta.demoUserName}
                      </div>
                      <div className="text-[11px] text-[#657E7F]">{roleMeta.label}</div>
                    </div>
                    <div className="p-2">
                      <div className="mb-1 flex items-center gap-1 px-2 text-[10px] font-bold uppercase tracking-wider text-[#657E7F]">
                        <ShieldAlert className="h-3 w-3 text-amber-500" />
                        Switch Demo Role (Simulated)
                      </div>
                      <div className="space-y-0.5">
                        {ROLE_IDS.map((rid) => {
                          const r = ROLE_CATALOG[rid];
                          const active = rid === activeRole;
                          return (
                            <button
                              key={rid}
                              type="button"
                              onClick={() => {
                                setActiveRole(rid);
                                setProfileOpen(false);
                              }}
                              className={cn(
                                'flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                                active
                                  ? 'bg-[#0B4345] text-white'
                                  : 'text-[#0B2425] hover:bg-[#EEF7F7] dark:text-[#EEF7F7] dark:hover:bg-[#143D41]',
                              )}
                            >
                              <div>
                                <div className="font-semibold">{r.label}</div>
                                <div className={cn('text-[10px]', active ? 'text-[#A3E635]' : 'text-[#657E7F]')}>
                                  {r.demoUserName}
                                </div>
                              </div>
                              {active && <span className="h-2 w-2 rounded-full bg-[#A3E635]" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    <div className="border-t border-[#DBE5E5] bg-[#F7FAFA] px-3 py-2 text-[10px] text-[#657E7F] dark:border-[#183E41] dark:bg-[#091F21]">
                      Simulated frontend role permissions only — not production authentication.
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 min-w-0">
          <Outlet />
        </main>

        {/* Subtle Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#DBE5E5] px-4 py-2.5 text-[11px] text-[#657E7F] lg:px-6 dark:border-[#183E41] dark:text-[#7FA0A1] no-print">
          <div>
            LEO VendoTrack • Specialised Retail & Distribution Demo • Data stored locally in browser
          </div>
          <a
            href="https://www.legendaryone.in"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-[#0B4345] hover:underline dark:text-[#A3E635]"
          >
            Powered by Legendary One
          </a>
        </footer>
      </div>

      <GlobalSearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
      <NotificationsDrawer open={noticesOpen} onClose={() => setNoticesOpen(false)} />
      <ToastContainer />
    </div>
  );
};
