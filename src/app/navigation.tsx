/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import {
  AuditOutlined,
  CloudUploadOutlined,
  DashboardOutlined,
  ExperimentOutlined,
  FilePdfOutlined,
  FileTextOutlined,
  HistoryOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ToolOutlined,
} from '@ant-design/icons';

export interface NavItem {
  key: string;
  path: string;
  labelKey: string;
  icon: ReactNode;
  /** Delivery stage in which the module is implemented. */
  stage: number;
}

export interface NavGroup {
  key: string;
  labelKey: string;
  items: NavItem[];
}

/** Stage delivered by the current application release. */
export const CURRENT_STAGE = 5;
export const TOTAL_STAGES = 6;

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    key: 'overview',
    labelKey: 'nav.groups.overview',
    items: [
      {
        key: 'dashboard',
        path: '/',
        labelKey: 'nav.dashboard',
        icon: <DashboardOutlined />,
        stage: 1,
      },
    ],
  },
  {
    key: 'calibration',
    labelKey: 'nav.groups.calibration',
    items: [
      {
        key: 'lab-device',
        path: '/lab-device',
        labelKey: 'nav.labDevice',
        icon: <ExperimentOutlined />,
        stage: 2,
      },
      {
        key: 'calibration-records',
        path: '/calibration-records',
        labelKey: 'nav.calibrationRecords',
        icon: <FileTextOutlined />,
        stage: 2,
      },
      {
        key: 'calibration-reports',
        path: '/calibration-reports',
        labelKey: 'nav.calibrationReports',
        icon: <FilePdfOutlined />,
        stage: 5,
      },
      {
        key: 'reference-equipment',
        path: '/reference-equipment',
        labelKey: 'nav.referenceEquipment',
        icon: <ToolOutlined />,
        stage: 2,
      },
    ],
  },
  {
    key: 'governance',
    labelKey: 'nav.groups.governance',
    items: [
      {
        key: 'approval-center',
        path: '/approval-center',
        labelKey: 'nav.approvalCenter',
        icon: <AuditOutlined />,
        stage: 4,
      },
      {
        key: 'acceptance-criteria',
        path: '/acceptance-criteria',
        labelKey: 'nav.acceptanceCriteria',
        icon: <SafetyCertificateOutlined />,
        stage: 1,
      },
      {
        key: 'audit-history',
        path: '/audit-history',
        labelKey: 'nav.auditHistory',
        icon: <HistoryOutlined />,
        stage: 1,
      },
    ],
  },
  {
    key: 'system',
    labelKey: 'nav.groups.system',
    items: [
      {
        key: 'backup-restore',
        path: '/backup-restore',
        labelKey: 'nav.backupRestore',
        icon: <CloudUploadOutlined />,
        stage: 5,
      },
      {
        key: 'settings',
        path: '/settings',
        labelKey: 'nav.settings',
        icon: <SettingOutlined />,
        stage: 1,
      },
    ],
  },
];

export const NAV_ITEMS: readonly NavItem[] = NAV_GROUPS.flatMap((group) => group.items);

export function findNavItem(pathname: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.path === pathname);
}

export function isPlanned(item: NavItem): boolean {
  return item.stage > CURRENT_STAGE;
}
