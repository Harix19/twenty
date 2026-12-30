import { buildNodeRedisClientOptions } from 'src/engine/core-modules/cache-storage/utils/build-node-redis-client-options.util';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const createConfigMock = (values: Record<string, unknown>) =>
  ({
    get: (key: string) => values[key],
  }) as unknown as TwentyConfigService;

describe('buildNodeRedisClientOptions', () => {
  it('uses default keepAlive and pingInterval when unset', () => {
    const options = buildNodeRedisClientOptions({
      url: 'redis://localhost:6379',
      twentyConfigService: createConfigMock({}),
    });

    expect(options).toEqual({
      url: 'redis://localhost:6379',
      socket: { keepAlive: 5_000 },
      pingInterval: 60_000,
    });
  });

  it('disables TCP keepAlive and omits pingInterval when both are set to 0', () => {
    const options = buildNodeRedisClientOptions({
      url: 'redis://localhost:6379',
      twentyConfigService: createConfigMock({
        REDIS_KEEP_ALIVE_MS: 0,
        REDIS_PING_INTERVAL_MS: 0,
      }),
    });

    expect(options).toEqual({
      url: 'redis://localhost:6379',
      socket: { keepAlive: false },
    });
    expect('pingInterval' in options).toBe(false);
  });

  it('forwards custom positive keepAlive and pingInterval values', () => {
    const options = buildNodeRedisClientOptions({
      url: 'redis://localhost:6379',
      twentyConfigService: createConfigMock({
        REDIS_KEEP_ALIVE_MS: 15_000,
        REDIS_PING_INTERVAL_MS: 120_000,
      }),
    });

    expect(options).toEqual({
      url: 'redis://localhost:6379',
      socket: { keepAlive: 15_000 },
      pingInterval: 120_000,
    });
  });
});
