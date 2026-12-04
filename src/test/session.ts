import { devicesService } from '@/domain/devices/devicesService';
import { sessionsService } from '@/domain/calibration/sessionsService';
import type { CalibrationSession } from '@/domain/calibration/types';
import { ENGINEER_ID, actorFor } from './database';

/** Instrument used by the service tests. */
export const hplc = {
  name: 'HPLC',
  instrumentType: 'HPLC',
  manufacturer: 'PerkinElmer',
  model: '',
  serialNumber: '',
  idNumber: '',
  sopNumber: 'SOP-HPLC-01',
};

export const environment = {
  temperatureC: 22.4,
  relativeHumidityPct: 48,
  ambientPressureHpa: 1008,
  notes: '',
};

/**
 * Creates an instrument and a session whose steps 1–3 are complete, so that raw data
 * can be entered (step 4).
 */
export async function createSessionAtStep4(): Promise<{
  session: CalibrationSession;
  deviceId: string;
}> {
  const engineer = await actorFor(ENGINEER_ID);
  const device = await devicesService.create(hplc, engineer);
  const session = await sessionsService.create(device.id, engineer);
  await sessionsService.completeInstrumentVerification(
    session.id,
    { referenceEquipmentIds: [], note: '' },
    engineer,
  );
  await sessionsService.saveEnvironment(session.id, environment, engineer);
  const confirmed = await sessionsService.confirmTests(session.id, engineer);
  return { session: confirmed, deviceId: device.id };
}
