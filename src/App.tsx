import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { SitesPage } from './pages/SitesPage';
import { MachinesPage } from './pages/MachinesPage';
import { MachineDetailPage } from './pages/MachineDetailPage';
import { CatalogPage } from './pages/CatalogPage';
import { SlotsPlannerPage } from './pages/SlotsPlannerPage';
import { RoutesPage } from './pages/RoutesPage';
import { VisitsPage } from './pages/VisitsPage';
import { VisitDetailPage } from './pages/VisitDetailPage';
import { SalesPage } from './pages/SalesPage';
import { MaintenancePage } from './pages/MaintenancePage';
import { MaintenanceDetailPage } from './pages/MaintenanceDetailPage';
import { AccountsPage } from './pages/AccountsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="sites" element={<SitesPage />} />
          <Route path="machines" element={<MachinesPage />} />
          <Route path="machines/:id" element={<MachineDetailPage />} />
          <Route path="catalog" element={<CatalogPage />} />
          <Route path="slots" element={<SlotsPlannerPage />} />
          <Route path="routes" element={<RoutesPage />} />
          <Route path="visits" element={<VisitsPage />} />
          <Route path="visits/:id" element={<VisitDetailPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="maintenance" element={<MaintenancePage />} />
          <Route path="maintenance/:id" element={<MaintenanceDetailPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="reports" element={<ReportsPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
