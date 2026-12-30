import { Logger } from '@nestjs/common';

import RedisStore from 'connect-redis';
import { createClient } from 'redis';

import type session from 'express-session';

import { CacheStorageType } from 'src/engine/core-modules/cache-storage/types/cache-storage-type.enum';
import { buildNodeRedisClientOptions } from 'src/engine/core-modules/cache-storage/utils/build-node-redis-client-options.util';
import { resolveSessionCookieSecretsOrThrow } from 'src/engine/core-modules/secret-encryption/utils/resolve-session-cookie-secrets.util';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const sessionStorageLogger = new Logger('SessionStorage');

const createLazySessionRedisClient = (
  redisClient: ReturnType<typeof createClient>,
) => {
  let connectPromise: Promise<unknown> | null = null;

  const ensureConnected = async (): Promise<void> => {
    if (redisClient.isOpen) {
      return;
    }

    if (!connectPromise) {
      connectPromise = redisClient.connect().finally(() => {
        connectPromise = null;
      });
    }

    await connectPromise;
  };

  return {
    get: async (key: string) => {
      await ensureConnected();

      return redisClient.get(key);
    },
    set: async (key: string, value: string, options?: { EX?: number }) => {
      await ensureConnected();

      return redisClient.set(key, value, options);
    },
    del: async (keys: string | string[]) => {
      await ensureConnected();

      return redisClient.del(keys);
    },
    expire: async (key: string, ttl: number) => {
      await ensureConnected();

      return redisClient.expire(key, ttl);
    },
    mGet: async (keys: string[]) => {
      await ensureConnected();

      return redisClient.mGet(keys);
    },
    scanIterator: async function* (options?: {
      MATCH?: string;
      COUNT?: number;
    }) {
      await ensureConnected();

      for await (const keys of redisClient.scanIterator(options)) {
        yield keys;
      }
    },
  };
};

export const getSessionStorageOptions = (
  twentyConfigService: TwentyConfigService,
): session.SessionOptions => {
  const cacheStorageType = CacheStorageType.Redis;

  const SERVER_URL = twentyConfigService.get('SERVER_URL');

  const sessionSecrets = resolveSessionCookieSecretsOrThrow({
    twentyConfigService,
  });

  const sessionStorage: session.SessionOptions = {
    secret: sessionSecrets,
    resave: false,
    saveUninitialized: false,
    proxy: true,
    cookie: {
      secure: !!(SERVER_URL && SERVER_URL.startsWith('https')),
      httpOnly: true,
      sameSite: 'lax',
      maxAge: 1000 * 60 * 30, // 30 minutes
    },
  };

  switch (cacheStorageType) {
    case CacheStorageType.Redis: {
      const connectionString = twentyConfigService.get('REDIS_URL');

      if (!connectionString) {
        throw new Error(
          `${CacheStorageType.Redis} session storage requires REDIS_URL to be defined, check your .env file`,
        );
      }

      const redisClient = createClient(
        buildNodeRedisClientOptions({
          url: connectionString,
          twentyConfigService,
        }),
      );

      redisClient.on('error', (err) => {
        sessionStorageLogger.error('Redis session-store client error', err);
      });

      const isLazyConnect =
        twentyConfigService.get('REDIS_LAZY_CONNECT') === true;

      if (!isLazyConnect) {
        redisClient.connect().catch((err) => {
          throw new Error(`Redis connection failed: ${err}`);
        });
      }

      return {
        ...sessionStorage,
        store: new RedisStore({
          client: isLazyConnect
            ? createLazySessionRedisClient(redisClient)
            : redisClient,
          prefix: 'engine:session:',
        }),
      };
    }
    default:
      throw new Error(
        `Invalid session-storage (${cacheStorageType}), check your .env file`,
      );
  }
};
