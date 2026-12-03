import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/core/db/database';
import { listAuditEvents } from '@/domain/audit/auditService';
import type { AuditEvent } from '@/domain/audit/types';
import { criteriaRepository } from '@/domain/criteria/criteriaRepository';

export interface DashboardData {
  devices: { total: number; active: number; verified: number };
  sessions: { total: number; pendingApproval: number; approved: number };
  criteria: { total: number; approved: number; pending: number; notConfigured: number };
  equipment: { total: number; valid: number; expired: number };
  documents: { total: number; withFile: number };
  methods: { total: number; approved: number };
  recentEvents: AuditEvent[];
}

/** Live key figures for the dashboard. Counts use indexed queries. */
export function useDashboardData(): DashboardData | undefined {
  return useLiveQuery(
    async () => {
      const [
        deviceTotal,
        deviceActive,
        deviceVerified,
        sessionTotal,
        sessionPending,
        sessionApproved,
        criteria,
        equipmentTotal,
        equipmentValid,
        equipmentExpired,
        documents,
        methods,
        recentEvents,
      ] = await Promise.all([
        db.devices.count(),
        db.devices.where('status').equals('ACTIVE').count(),
        db.devices.where('compatibilityStatus').equals('VERIFIED').count(),
        db.calibration_sessions.count(),
        db.calibration_sessions.where('approvalStatus').equals('PENDING').count(),
        db.calibration_sessions.where('approvalStatus').equals('APPROVED').count(),
        criteriaRepository.listCurrent(),
        db.reference_equipment.count(),
        db.reference_equipment.where('status').equals('VALID').count(),
        db.reference_equipment.where('status').equals('EXPIRED').count(),
        db.reference_documents.toArray(),
        db.calibration_methods.toArray(),
        listAuditEvents({ limit: 8 }),
      ]);

      return {
        devices: { total: deviceTotal, active: deviceActive, verified: deviceVerified },
        sessions: {
          total: sessionTotal,
          pendingApproval: sessionPending,
          approved: sessionApproved,
        },
        criteria: {
          total: criteria.length,
          approved: criteria.filter((criterion) => criterion.approvalStatus === 'APPROVED').length,
          pending: criteria.filter(
            (criterion) => criterion.approvalStatus === 'PENDING_TECHNICAL_APPROVAL',
          ).length,
          notConfigured: criteria.filter(
            (criterion) => criterion.approvalStatus === 'NOT_CONFIGURED',
          ).length,
        },
        equipment: {
          total: equipmentTotal,
          valid: equipmentValid,
          expired: equipmentExpired,
        },
        documents: {
          total: documents.length,
          withFile: documents.filter((document) => document.attachmentId !== null).length,
        },
        methods: {
          total: methods.length,
          approved: methods.filter((method) => method.status === 'APPROVED').length,
        },
        recentEvents,
      };
    },
    [],
    undefined,
  );
}
