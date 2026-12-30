import {
  getSentryIfEnabled,
  getSentryNestModuleImports,
  isSentryEnabled,
  startNewSentryTrace,
  startSentrySpan,
  withSentryIsolationScope,
} from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

describe('sentry-runtime.util', () => {
  const originalDriver = process.env.EXCEPTION_HANDLER_DRIVER;

  afterEach(() => {
    if (originalDriver === undefined) {
      delete process.env.EXCEPTION_HANDLER_DRIVER;
    } else {
      process.env.EXCEPTION_HANDLER_DRIVER = originalDriver;
    }
  });

  it('skips loading Sentry and runs callbacks directly when driver is CONSOLE', () => {
    process.env.EXCEPTION_HANDLER_DRIVER = 'CONSOLE';

    expect(isSentryEnabled()).toBe(false);
    expect(getSentryIfEnabled()).toBeNull();
    expect(getSentryNestModuleImports()).toEqual([]);

    expect(
      startSentrySpan({ name: 'test', op: 'test' }, (span) => {
        expect(span).toBeUndefined();

        return 42;
      }),
    ).toBe(42);
    expect(withSentryIsolationScope(() => 'ok')).toBe('ok');
    expect(startNewSentryTrace(() => 'trace')).toBe('trace');
  });
});
