import Dexie from 'dexie';
import { DB_NAME } from '@/core/config/app';
import { SCHEMA_V1, type DatabaseTables } from './schema';

/**
 * The application database.
 *
 * A single Dexie instance is shared by every repository. All writes that touch more
 * than one table must run inside `db.transaction(...)` so that data and its audit
 * record are committed atomically.
 */
export class LabCalibrationDatabase extends Dexie implements DatabaseTables {
  devices!: DatabaseTables['devices'];
  calibration_sessions!: DatabaseTables['calibration_sessions'];
  calibration_tests!: DatabaseTables['calibration_tests'];
  raw_readings!: DatabaseTables['raw_readings'];
  calculated_results!: DatabaseTables['calculated_results'];
  calibration_graphs!: DatabaseTables['calibration_graphs'];
  acceptance_criteria!: DatabaseTables['acceptance_criteria'];
  reference_documents!: DatabaseTables['reference_documents'];
  calibration_methods!: DatabaseTables['calibration_methods'];
  users!: DatabaseTables['users'];
  roles!: DatabaseTables['roles'];
  permissions!: DatabaseTables['permissions'];
  approval_records!: DatabaseTables['approval_records'];
  audit_events!: DatabaseTables['audit_events'];
  reference_equipment!: DatabaseTables['reference_equipment'];
  attachments!: DatabaseTables['attachments'];
  application_settings!: DatabaseTables['application_settings'];
  database_migrations!: DatabaseTables['database_migrations'];
  backup_records!: DatabaseTables['backup_records'];

  constructor(databaseName: string = DB_NAME) {
    super(databaseName);

    this.version(1).stores(SCHEMA_V1);

    // Future schema versions are added here, for example:
    // this.version(2).stores({ ... }).upgrade(async (tx) => { ... });
  }
}

export const db = new LabCalibrationDatabase();
