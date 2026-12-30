describe('typeORMCoreModuleOptions', () => {
  const originalPoolMaxConnections = process.env.PG_POOL_MAX_CONNECTIONS;
  const originalAllowExitOnIdle = process.env.PG_POOL_ALLOW_EXIT_ON_IDLE;

  afterEach(() => {
    if (originalPoolMaxConnections === undefined) {
      delete process.env.PG_POOL_MAX_CONNECTIONS;
    } else {
      process.env.PG_POOL_MAX_CONNECTIONS = originalPoolMaxConnections;
    }
    if (originalAllowExitOnIdle === undefined) {
      delete process.env.PG_POOL_ALLOW_EXIT_ON_IDLE;
    } else {
      process.env.PG_POOL_ALLOW_EXIT_ON_IDLE = originalAllowExitOnIdle;
    }
    jest.resetModules();
  });

  it('uses the configured maximum pool size', async () => {
    process.env.PG_POOL_MAX_CONNECTIONS = '40';

    const { typeORMCoreModuleOptions } =
      await import('src/database/typeorm/core/core.datasource');

    expect(typeORMCoreModuleOptions.poolSize).toBe(40);
  });

  it('omits legacy migrations at runtime while keeping them on connectionSource', async () => {
    const { typeORMCoreModuleOptions, connectionSource } =
      await import('src/database/typeorm/core/core.datasource');

    expect(typeORMCoreModuleOptions.migrations).toEqual([]);
    expect(
      (connectionSource.options.migrations as string[]).length,
    ).toBeGreaterThan(0);
  });

  it('defaults allowExitOnIdle to true unless explicitly disabled', async () => {
    delete process.env.PG_POOL_ALLOW_EXIT_ON_IDLE;

    const { typeORMCoreModuleOptions: defaultOptions } =
      await import('src/database/typeorm/core/core.datasource');

    expect(defaultOptions.extra.allowExitOnIdle).toBe(true);

    jest.resetModules();
    process.env.PG_POOL_ALLOW_EXIT_ON_IDLE = 'false';

    const { typeORMCoreModuleOptions: disabledOptions } =
      await import('src/database/typeorm/core/core.datasource');

    expect(disabledOptions.extra.allowExitOnIdle).toBe(false);
  });
});
