import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/database';
import { assessCompatibility } from '@/domain/devices/compatibility';
import { devicesRepository } from '@/domain/devices/devicesRepository';
import { devicesService } from '@/domain/devices/devicesService';
import { HPLC_METHOD_ID } from '@/domain/methods/seed';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ADMIN_ID, ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

const hplc = {
  name: 'HPLC',
  instrumentType: 'HPLC',
  manufacturer: 'PerkinElmer',
  model: '',
  serialNumber: '',
  idNumber: '',
  sopNumber: '',
};

describe('devicesService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('denies registration to a profile without device:create', async () => {
    const manager = await actorFor(MANAGER_ID);
    await expect(devicesService.create(hplc, manager)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('registers the initial instrument with the remaining fields empty', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);

    expect(device.name).toBe('HPLC');
    expect(device.manufacturer).toBe('PerkinElmer');
    expect(device.model).toBe('');
    expect(device.serialNumber).toBe('');
    expect(device.idNumber).toBe('');
    expect(device.sopNumber).toBe('');
    expect(device.status).toBe('ACTIVE');
    expect(device.calibrationStatus).toBe('NOT_CALIBRATED');
    expect(device.lastCalibrationDate).toBeNull();
    expect(device.nextCalibrationDueDate).toBeNull();

    const events = await db.audit_events.where('entityId').equals(device.id).toArray();
    expect(events).toHaveLength(1);
    expect(events[0]?.action).toBe('CREATE');
  });

  it('assigns the candidate method and requires a compatibility review', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);

    expect(device.methodId).toBe(HPLC_METHOD_ID);
    expect(device.compatibilityStatus).toBe('REVIEW_REQUIRED');
    expect(device.compatibilityVerifiedBy).toBeNull();

    const method = await db.calibration_methods.get(HPLC_METHOD_ID);
    const assessment = assessCompatibility(device, method);
    expect(assessment.issues).toContain('MANUFACTURER_MISMATCH');
    expect(assessment.issues).toContain('METHOD_NOT_APPROVED');
  });

  it('rejects a duplicate serial number', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    await devicesService.create({ ...hplc, serialNumber: 'SN-1' }, engineer);
    await expect(
      devicesService.create({ ...hplc, serialNumber: 'sn-1', idNumber: 'ID-2' }, engineer),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('keeps the compatibility review when unrelated fields are edited', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const device = await devicesService.create(hplc, engineer);
    const reviewed = await devicesService.verifyCompatibility(
      device.id,
      {
        status: 'VERIFIED',
        methodId: HPLC_METHOD_ID,
        note: 'Reviewed against the instrument manual',
      },
      manager,
    );
    expect(reviewed.compatibilityStatus).toBe('VERIFIED');

    const edited = await devicesService.update(
      device.id,
      { ...hplc, serialNumber: 'SN-9', idNumber: 'ID-9', sopNumber: 'SOP-01' },
      engineer,
    );
    expect(edited.serialNumber).toBe('SN-9');
    expect(edited.compatibilityStatus).toBe('VERIFIED');
  });

  it('resets the compatibility review when the manufacturer changes', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const device = await devicesService.create(hplc, engineer);
    await devicesService.verifyCompatibility(
      device.id,
      {
        status: 'VERIFIED',
        methodId: HPLC_METHOD_ID,
        note: 'Reviewed against the instrument manual',
      },
      manager,
    );

    const edited = await devicesService.update(
      device.id,
      { ...hplc, manufacturer: 'Shimadzu', model: 'LC-2030 PLUS' },
      engineer,
    );
    expect(edited.compatibilityStatus).toBe('REVIEW_REQUIRED');
    expect(edited.compatibilityVerifiedBy).toBeNull();
    expect(edited.compatibilityNote).toBe('');
  });

  it('records the technical compatibility review with the reviewing profile', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const device = await devicesService.create(hplc, engineer);

    const reviewed = await devicesService.verifyCompatibility(
      device.id,
      {
        status: 'NOT_COMPATIBLE',
        methodId: HPLC_METHOD_ID,
        note: 'Shimadzu conditions are not transferable to this instrument',
      },
      manager,
    );
    expect(reviewed.compatibilityStatus).toBe('NOT_COMPATIBLE');
    expect(reviewed.compatibilityVerifiedBy).toBe(manager.userId);
    expect(reviewed.compatibilityVerifiedAt).not.toBeNull();

    const events = await db.audit_events.where('entityId').equals(device.id).toArray();
    expect(events.map((event) => event.action)).toContain('VERIFY_COMPATIBILITY');
  });

  it('denies the compatibility review to the engineer', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);
    await expect(
      devicesService.verifyCompatibility(
        device.id,
        {
          status: 'VERIFIED',
          methodId: HPLC_METHOD_ID,
          note: 'Reviewed against the instrument manual',
        },
        engineer,
      ),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });

  it('allows the administrator to record the compatibility review', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const admin = await actorFor(ADMIN_ID);
    const device = await devicesService.create(hplc, engineer);
    const reviewed = await devicesService.verifyCompatibility(
      device.id,
      {
        status: 'VERIFIED',
        methodId: HPLC_METHOD_ID,
        note: 'Reviewed against the instrument manual',
      },
      admin,
    );
    expect(reviewed.compatibilityStatus).toBe('VERIFIED');
    expect(reviewed.compatibilityVerifiedBy).toBe(ADMIN_ID);
  });

  it('requires a note for the compatibility review', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const device = await devicesService.create(hplc, engineer);
    await expect(
      devicesService.verifyCompatibility(
        device.id,
        { status: 'VERIFIED', methodId: HPLC_METHOD_ID, note: 'ok' },
        manager,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('archives with a reason and never deletes the record', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const manager = await actorFor(MANAGER_ID);
    const device = await devicesService.create(hplc, engineer);

    await expect(devicesService.archive(device.id, 'no', manager)).rejects.toBeInstanceOf(
      ValidationError,
    );
    const archived = await devicesService.archive(device.id, 'Instrument decommissioned', manager);
    expect(archived.status).toBe('ARCHIVED');
    expect(archived.archiveReason).toBe('Instrument decommissioned');
    expect(await db.devices.get(device.id)).toBeDefined();
    expect(await devicesRepository.listActive()).toHaveLength(0);

    await expect(
      devicesService.update(device.id, { ...hplc, model: 'X' }, engineer),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it('denies archiving to the engineer', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    const device = await devicesService.create(hplc, engineer);
    await expect(
      devicesService.archive(device.id, 'Instrument decommissioned', engineer),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
  });
});
