import { beforeEach, describe, expect, it } from 'vitest';
import { referenceEquipmentService } from '@/domain/reference-equipment/referenceEquipmentService';
import { effectiveStatus } from '@/domain/reference-equipment/types';
import { ConflictError, PermissionDeniedError, ValidationError } from '@/domain/shared/errors';
import { ENGINEER_ID, MANAGER_ID, actorFor, resetDatabase } from '@/test/database';

const thermometer = {
  name: 'Reference thermometer PT100',
  category: 'THERMOMETER',
  manufacturer: 'Fluke',
  model: '1524',
  serialNumber: 'T-1001',
  idNumber: 'REF-01',
  certificateNumber: 'CERT-2026-01',
  calibratedBy: 'National Metrology Institute',
  calibrationDate: '2026-01-15',
  expiryDate: '2027-01-14',
  uncertainty: '±0.05 °C',
  notes: '',
};

describe('referenceEquipmentService', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('denies management to the engineer', async () => {
    const engineer = await actorFor(ENGINEER_ID);
    await expect(referenceEquipmentService.create(thermometer, engineer)).rejects.toBeInstanceOf(
      PermissionDeniedError,
    );
  });

  it('registers valid equipment with its certificate', async () => {
    const manager = await actorFor(MANAGER_ID);
    const item = await referenceEquipmentService.create(thermometer, manager);
    expect(item.status).toBe('VALID');
    expect(item.certificateNumber).toBe('CERT-2026-01');
    expect(item.expiryDate).toBe('2027-01-14');
  });

  it('stores equipment whose certificate has already expired as expired', async () => {
    const manager = await actorFor(MANAGER_ID);
    const item = await referenceEquipmentService.create(
      {
        ...thermometer,
        certificateNumber: 'CERT-2020-01',
        calibrationDate: '2019-01-01',
        expiryDate: '2020-01-01',
      },
      manager,
    );
    expect(item.status).toBe('EXPIRED');
  });

  it('rejects a duplicate certificate number', async () => {
    const manager = await actorFor(MANAGER_ID);
    await referenceEquipmentService.create(thermometer, manager);
    await expect(
      referenceEquipmentService.create({ ...thermometer, name: 'Second thermometer' }, manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('rejects an expiry date earlier than the calibration date', async () => {
    const manager = await actorFor(MANAGER_ID);
    await expect(
      referenceEquipmentService.create(
        { ...thermometer, calibrationDate: '2026-06-01', expiryDate: '2026-01-01' },
        manager,
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('requires a certificate number', async () => {
    const manager = await actorFor(MANAGER_ID);
    await expect(
      referenceEquipmentService.create({ ...thermometer, certificateNumber: '' }, manager),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it('takes an item out of service and returns it with a reason', async () => {
    const manager = await actorFor(MANAGER_ID);
    const item = await referenceEquipmentService.create(thermometer, manager);

    await expect(
      referenceEquipmentService.takeOutOfService(item.id, 'no', manager),
    ).rejects.toBeInstanceOf(ValidationError);
    const out = await referenceEquipmentService.takeOutOfService(
      item.id,
      'Probe damaged during use',
      manager,
    );
    expect(out.status).toBe('OUT_OF_SERVICE');
    await expect(
      referenceEquipmentService.takeOutOfService(item.id, 'Again', manager),
    ).rejects.toBeInstanceOf(ConflictError);

    const back = await referenceEquipmentService.returnToService(
      item.id,
      'Probe replaced and recalibrated',
      manager,
    );
    expect(back.status).toBe('VALID');
  });

  it('keeps the out-of-service state when the record is edited', async () => {
    const manager = await actorFor(MANAGER_ID);
    const item = await referenceEquipmentService.create(thermometer, manager);
    await referenceEquipmentService.takeOutOfService(item.id, 'Probe damaged', manager);

    const edited = await referenceEquipmentService.update(
      item.id,
      { ...thermometer, notes: 'Awaiting repair' },
      manager,
    );
    expect(edited.status).toBe('OUT_OF_SERVICE');
  });

  it('reports an expired certificate without rewriting the stored status', () => {
    expect(effectiveStatus({ status: 'VALID', expiryDate: '2026-01-01' }, '2026-12-04')).toBe(
      'EXPIRED',
    );
    expect(effectiveStatus({ status: 'VALID', expiryDate: '2027-01-01' }, '2026-12-04')).toBe(
      'VALID',
    );
    expect(effectiveStatus({ status: 'VALID', expiryDate: null }, '2026-12-04')).toBe('VALID');
    expect(
      effectiveStatus({ status: 'OUT_OF_SERVICE', expiryDate: '2027-01-01' }, '2026-12-04'),
    ).toBe('OUT_OF_SERVICE');
  });
});
