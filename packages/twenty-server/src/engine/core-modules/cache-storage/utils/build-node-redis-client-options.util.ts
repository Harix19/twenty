import { type RedisClientOptions } from 'redis';

import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const DEFAULT_REDIS_KEEP_ALIVE_MS = 5_000;
const DEFAULT_REDIS_PING_INTERVAL_MS = 60_000;

const readNonNegativeNumber = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : fallback;

export const buildNodeRedisClientOptions = ({
  url,
  twentyConfigService,
}: {
  url: string;
  twentyConfigService: TwentyConfigService;
}): RedisClientOptions => {
  const keepAliveMs = readNonNegativeNumber(
    twentyConfigService.get('REDIS_KEEP_ALIVE_MS'),
    DEFAULT_REDIS_KEEP_ALIVE_MS,
  );
  const pingIntervalMs = readNonNegativeNumber(
    twentyConfigService.get('REDIS_PING_INTERVAL_MS'),
    DEFAULT_REDIS_PING_INTERVAL_MS,
  );

  return {
    url,
    socket: {
      keepAlive: keepAliveMs > 0 ? keepAliveMs : false,
    },
    ...(pingIntervalMs > 0 ? { pingInterval: pingIntervalMs } : {}),
  };
};
