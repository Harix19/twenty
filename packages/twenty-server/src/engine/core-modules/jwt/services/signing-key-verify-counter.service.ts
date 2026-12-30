import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';

import { InjectCacheStorage } from 'src/engine/core-modules/cache-storage/decorators/cache-storage.decorator';
import { CacheStorageService } from 'src/engine/core-modules/cache-storage/services/cache-storage.service';
import { CacheStorageNamespace } from 'src/engine/core-modules/cache-storage/types/cache-storage-namespace.enum';

const WINDOW_DAYS = 7;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const BUCKET_TTL_MS = (WINDOW_DAYS + 1) * ONE_DAY_MS;
const FLUSH_INTERVAL_MS = 30 * 1000;
const REDIS_KEY_PREFIX = 'signing-key-verifies';
const LEGACY_BUCKET_ID = 'legacy';

export type SigningKeyUsage = {
  byKid: Record<string, number>;
  legacyCount: number;
  windowDays: number;
};

@Injectable()
export class SigningKeyVerifyCounterService implements OnModuleDestroy {
  private readonly logger = new Logger(SigningKeyVerifyCounterService.name);

  private pendingCounts = new Map<string, number>();
  private flushTimerHandle: NodeJS.Timeout | null = null;
  private isStopping = false;

  constructor(
    @InjectCacheStorage(CacheStorageNamespace.EngineMetrics)
    private readonly cacheStorage: CacheStorageService,
  ) {}

  async onModuleDestroy() {
    this.isStopping = true;
    this.clearFlushTimer();

    await this.flush();
  }

  private scheduleFlush(): void {
    if (this.isStopping || isDefined(this.flushTimerHandle)) {
      return;
    }

    this.flushTimerHandle = setTimeout(() => {
      this.flushTimerHandle = null;
      void this.flush();
    }, FLUSH_INTERVAL_MS);

    if (isDefined(this.flushTimerHandle.unref)) {
      this.flushTimerHandle.unref();
    }
  }

  private clearFlushTimer(): void {
    if (!isDefined(this.flushTimerHandle)) {
      return;
    }

    clearTimeout(this.flushTimerHandle);
    this.flushTimerHandle = null;
  }

  recordKidVerify(kid: string): void {
    this.increment(kid);
  }

  recordLegacyVerify(): void {
    this.increment(LEGACY_BUCKET_ID);
  }

  async getUsageInWindow(kids: string[]): Promise<SigningKeyUsage> {
    await this.flush();

    const bucketIds = [...kids, LEGACY_BUCKET_ID];
    const keysByBucket = bucketIds.map((bucketId) =>
      this.buildBucketKeysInWindow(bucketId),
    );

    let valuesByBucket: (number | undefined)[][];

    try {
      const flatValues = await this.cacheStorage.mget<number>(
        keysByBucket.flat(),
      );

      valuesByBucket = bucketIds.map((_, bucketIndex) =>
        flatValues.slice(
          bucketIndex * WINDOW_DAYS,
          (bucketIndex + 1) * WINDOW_DAYS,
        ),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to read signing key verify counts: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );

      valuesByBucket = bucketIds.map(() => []);
    }

    const sumWindow = (windowValues: (number | undefined)[]): number =>
      windowValues.reduce<number>(
        (total, value) =>
          isDefined(value) && Number.isFinite(value) ? total + value : total,
        0,
      );

    return {
      byKid: Object.fromEntries(
        kids.map((kid, kidIndex) => [kid, sumWindow(valuesByBucket[kidIndex])]),
      ),
      legacyCount: sumWindow(valuesByBucket[bucketIds.length - 1]),
      windowDays: WINDOW_DAYS,
    };
  }

  private increment(bucketId: string): void {
    const key = this.buildBucketKey(bucketId, Date.now());

    this.pendingCounts.set(key, (this.pendingCounts.get(key) ?? 0) + 1);
    this.scheduleFlush();
  }

  private async flush(): Promise<void> {
    this.clearFlushTimer();

    if (this.pendingCounts.size === 0) {
      return;
    }

    const snapshot = this.pendingCounts;

    this.pendingCounts = new Map();

    const entries = Array.from(snapshot.entries());
    const incrResults = await Promise.allSettled(
      entries.map(([key, increment]) =>
        this.cacheStorage.incrBy(key, increment),
      ),
    );

    const incrementedKeys: string[] = [];
    let failedCount = 0;

    for (let index = 0; index < entries.length; index++) {
      const [key, increment] = entries[index];

      if (incrResults[index].status === 'rejected') {
        this.pendingCounts.set(
          key,
          (this.pendingCounts.get(key) ?? 0) + increment,
        );
        failedCount++;
        continue;
      }

      incrementedKeys.push(key);
    }

    await Promise.allSettled(
      incrementedKeys.map((key) =>
        this.cacheStorage.expire(key, BUCKET_TTL_MS),
      ),
    );

    if (failedCount > 0) {
      this.logger.warn(
        `Failed to flush ${failedCount}/${entries.length} signing key verify bucket(s); re-buffered for next flush`,
      );
      this.scheduleFlush();
    }
  }

  private buildBucketKey(bucketId: string, timestamp: number): string {
    const bucketStart = Math.floor(timestamp / ONE_DAY_MS) * ONE_DAY_MS;

    return `${REDIS_KEY_PREFIX}:${bucketId}:${bucketStart}`;
  }

  private buildBucketKeysInWindow(bucketId: string): string[] {
    const currentBucketStart = Math.floor(Date.now() / ONE_DAY_MS) * ONE_DAY_MS;

    return Array.from(
      { length: WINDOW_DAYS },
      (_, index) =>
        `${REDIS_KEY_PREFIX}:${bucketId}:${currentBucketStart - index * ONE_DAY_MS}`,
    );
  }
}
