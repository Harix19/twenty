import { SOURCE_LOCALE } from 'twenty-shared/translations';

import { I18nService } from 'src/engine/core-modules/i18n/i18n.service';

describe('I18nService', () => {
  it('loads only the source locale on init and lazily loads other locales on demand', async () => {
    const service = new I18nService();

    await service.onModuleInit();

    const loadedLocales = Object.keys(
      (service as unknown as { i18nInstancesMap: Record<string, unknown> })
        .i18nInstancesMap,
    );

    expect(loadedLocales).toEqual([SOURCE_LOCALE]);
    expect(service.getI18nInstance(SOURCE_LOCALE).locale).toBe(SOURCE_LOCALE);

    const frenchFirst = service.getI18nInstance('fr-FR');
    const frenchSecond = service.getI18nInstance('fr-FR');

    expect(frenchFirst).toBeDefined();
    expect(frenchFirst.locale).toBe('fr-FR');
    expect(frenchSecond).toBe(frenchFirst);
  });

  it('translates messages for both source and lazily loaded locales', async () => {
    const service = new I18nService();

    await service.onModuleInit();

    expect(service.translateMessage({ messageId: 'Hello', locale: 'en' })).toBe(
      'Hello',
    );
    expect(
      service.translateMessage({ messageId: 'Hello', locale: 'de-DE' }),
    ).toBe('Hello');
  });
});
