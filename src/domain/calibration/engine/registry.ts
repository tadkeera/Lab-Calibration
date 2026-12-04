import type { TestCode } from '../testDefinitions';
import { hplc01 } from './modules/hplc01';
import { hplc02 } from './modules/hplc02';
import { hplc03 } from './modules/hplc03';
import { hplc04 } from './modules/hplc04';
import { hplc05 } from './modules/hplc05';
import { hplc06 } from './modules/hplc06';
import { hplc07 } from './modules/hplc07';
import { hplc08 } from './modules/hplc08';
import { hplc09 } from './modules/hplc09';
import type { TestModule } from './types';

/**
 * The nine independent calculation modules.
 *
 * "Lamp Reference Energy" is intentionally not part of the engine: the authoritative
 * reference defines exactly nine tests.
 */
export const TEST_MODULES: Readonly<Record<TestCode, TestModule>> = {
  'HPLC-01': hplc01,
  'HPLC-02': hplc02,
  'HPLC-03': hplc03,
  'HPLC-04': hplc04,
  'HPLC-05': hplc05,
  'HPLC-06': hplc06,
  'HPLC-07': hplc07,
  'HPLC-08': hplc08,
  'HPLC-09': hplc09,
};

export function getTestModule(code: TestCode): TestModule {
  return TEST_MODULES[code];
}
