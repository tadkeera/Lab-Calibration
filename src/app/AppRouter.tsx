import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from '@/app/layout/AppShell';
import { ErrorBoundary } from '@/components/feedback/ErrorBoundary';
import { AcceptanceCriteriaPage } from '@/features/acceptance-criteria/AcceptanceCriteriaPage';
import { ApprovalCenterPage } from '@/features/approval/ApprovalCenterPage';
import { AuditHistoryPage } from '@/features/audit-history/AuditHistoryPage';
import { CalibrationRecordsPage } from '@/features/calibration-records/CalibrationRecordsPage';
import { SessionDetailPage } from '@/features/calibration-records/SessionDetailPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { LabDevicePage } from '@/features/lab-device/LabDevicePage';
import { NotFoundPage } from '@/features/planned/NotFoundPage';
import { PlannedModulePage } from '@/features/planned/PlannedModulePage';
import { ReferenceEquipmentPage } from '@/features/reference-equipment/ReferenceEquipmentPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

/**
 * Hash routing keeps every URL valid when the application is served from a static
 * folder (GitHub Pages, intranet share) without server rewrite rules.
 */
export function AppRouter() {
  const { t } = useTranslation();

  const page = (element: ReactNode) => (
    <ErrorBoundary title={t('app.pageErrorTitle')} retryLabel={t('app.retry')}>
      {element}
    </ErrorBoundary>
  );

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={page(<DashboardPage />)} />
          <Route path="lab-device" element={page(<LabDevicePage />)} />
          <Route path="calibration-records" element={page(<CalibrationRecordsPage />)} />
          <Route path="calibration-records/:sessionId" element={page(<SessionDetailPage />)} />
          <Route
            path="calibration-reports"
            element={page(<PlannedModulePage moduleKey="calibration-reports" />)}
          />
          <Route path="reference-equipment" element={page(<ReferenceEquipmentPage />)} />
          <Route path="approval-center" element={page(<ApprovalCenterPage />)} />
          <Route path="acceptance-criteria" element={page(<AcceptanceCriteriaPage />)} />
          <Route path="audit-history" element={page(<AuditHistoryPage />)} />
          <Route
            path="backup-restore"
            element={page(<PlannedModulePage moduleKey="backup-restore" />)}
          />
          <Route path="settings" element={page(<SettingsPage />)} />
          <Route path="*" element={page(<NotFoundPage />)} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
