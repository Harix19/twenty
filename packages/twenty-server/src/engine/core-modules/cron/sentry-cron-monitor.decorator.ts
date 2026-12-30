import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

const DEFAULT_MAX_RUNTIME_IN_MINUTES = 5;

// A schedule function receives the job's arguments, for schedules chosen at
// registration time.
export function SentryCronMonitor<TArgs extends unknown[] = unknown[]>(
  monitorSlug: string,
  schedule: string | ((...args: TArgs) => string),
  {
    maxRuntimeInMinutes = DEFAULT_MAX_RUNTIME_IN_MINUTES,
  }: { maxRuntimeInMinutes?: number } = {},
) {
  return function (
    _target: object,
    _propertyKey: string,
    descriptor: PropertyDescriptor,
  ) {
    const originalMethod = descriptor.value;

    descriptor.value = async function (...args: TArgs) {
      const sentry = getSentryIfEnabled();

      if (!sentry?.isInitialized()) {
        return await originalMethod.apply(this, args);
      }

      let checkInId: string | undefined;

      try {
        checkInId = sentry.captureCheckIn(
          {
            monitorSlug,
            status: 'in_progress',
          },
          {
            schedule: {
              type: 'crontab',
              value:
                typeof schedule === 'function' ? schedule(...args) : schedule,
            },
            checkinMargin: 1,
            maxRuntime: maxRuntimeInMinutes,
            timezone: 'UTC',
          },
        );
        const result = await originalMethod.apply(this, args);

        sentry.captureCheckIn({
          checkInId,
          monitorSlug,
          status: 'ok',
        });

        return result;
      } catch (error) {
        sentry.captureCheckIn({
          checkInId,
          monitorSlug,
          status: 'error',
        });
        throw error;
      }
    };

    return descriptor;
  };
}
