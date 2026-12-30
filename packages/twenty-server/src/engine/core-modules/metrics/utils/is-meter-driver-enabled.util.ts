import { MeterDriver } from 'src/engine/core-modules/metrics/types/meter-driver.type';
import { parseArrayEnvVar } from 'src/utils/parse-array-env-var';

export const getEnabledMeterDrivers = (): MeterDriver[] =>
  parseArrayEnvVar(process.env.METER_DRIVER, Object.values(MeterDriver), []);

export const isMeterDriverEnabled = (): boolean =>
  getEnabledMeterDrivers().length > 0;
