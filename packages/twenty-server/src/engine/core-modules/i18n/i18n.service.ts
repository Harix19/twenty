import { Injectable, type OnModuleInit } from '@nestjs/common';

import {
  i18n,
  type I18n,
  type MessageOptions,
  type Messages,
  setupI18n,
} from '@lingui/core';
import { compileMessage } from '@lingui/message-utils/compileMessage';
import { type APP_LOCALES, SOURCE_LOCALE } from 'twenty-shared/translations';
import { isDefined } from 'twenty-shared/utils';

type LocaleCatalogModule = { messages: Messages };

// Explicit literal specifiers keep static analyzers (Knip, bundlers) aware of every catalog while loading non-source locales on demand.
const LOCALE_CATALOG_LOADERS: Record<
  keyof typeof APP_LOCALES,
  () => LocaleCatalogModule
> = {
  en: () => require('./locales/generated/en'),
  'pseudo-en': () => require('./locales/generated/pseudo-en'),
  'af-ZA': () => require('./locales/generated/af-ZA'),
  'ar-SA': () => require('./locales/generated/ar-SA'),
  'ca-ES': () => require('./locales/generated/ca-ES'),
  'cs-CZ': () => require('./locales/generated/cs-CZ'),
  'da-DK': () => require('./locales/generated/da-DK'),
  'de-DE': () => require('./locales/generated/de-DE'),
  'el-GR': () => require('./locales/generated/el-GR'),
  'es-ES': () => require('./locales/generated/es-ES'),
  'fa-IR': () => require('./locales/generated/fa-IR'),
  'fi-FI': () => require('./locales/generated/fi-FI'),
  'fr-FR': () => require('./locales/generated/fr-FR'),
  'he-IL': () => require('./locales/generated/he-IL'),
  'hu-HU': () => require('./locales/generated/hu-HU'),
  'hy-AM': () => require('./locales/generated/hy-AM'),
  'id-ID': () => require('./locales/generated/id-ID'),
  'it-IT': () => require('./locales/generated/it-IT'),
  'ja-JP': () => require('./locales/generated/ja-JP'),
  'ko-KR': () => require('./locales/generated/ko-KR'),
  'nl-NL': () => require('./locales/generated/nl-NL'),
  'no-NO': () => require('./locales/generated/no-NO'),
  'pl-PL': () => require('./locales/generated/pl-PL'),
  'pt-BR': () => require('./locales/generated/pt-BR'),
  'pt-PT': () => require('./locales/generated/pt-PT'),
  'ro-RO': () => require('./locales/generated/ro-RO'),
  'ru-RU': () => require('./locales/generated/ru-RU'),
  'sr-Cyrl': () => require('./locales/generated/sr-Cyrl'),
  'sr-Latn': () => require('./locales/generated/sr-Latn'),
  'sv-SE': () => require('./locales/generated/sv-SE'),
  'tr-TR': () => require('./locales/generated/tr-TR'),
  'uk-UA': () => require('./locales/generated/uk-UA'),
  'uz-UZ': () => require('./locales/generated/uz-UZ'),
  'vi-VN': () => require('./locales/generated/vi-VN'),
  'zh-CN': () => require('./locales/generated/zh-CN'),
  'zh-TW': () => require('./locales/generated/zh-TW'),
};

@Injectable()
export class I18nService implements OnModuleInit {
  private i18nInstancesMap: Partial<Record<keyof typeof APP_LOCALES, I18n>> =
    {};

  async loadTranslations() {
    const { messages: sourceMessages } =
      LOCALE_CATALOG_LOADERS[SOURCE_LOCALE]();

    // The global singleton backs server-side t`` with no compiled catalog, so it needs a runtime compiler; since lingui 5.9 it also throws unless a locale is active.
    i18n.setMessagesCompiler(compileMessage);
    i18n.load(SOURCE_LOCALE, sourceMessages);
    i18n.activate(SOURCE_LOCALE);

    this.registerLocaleInstance(SOURCE_LOCALE, sourceMessages);
  }

  getI18nInstance(locale: keyof typeof APP_LOCALES): I18n {
    const existing = this.i18nInstancesMap[locale];

    if (isDefined(existing)) {
      return existing;
    }

    const loader = LOCALE_CATALOG_LOADERS[locale];

    if (!isDefined(loader)) {
      return undefined as unknown as I18n;
    }

    const { messages } = loader();

    return this.registerLocaleInstance(locale, messages);
  }

  translateMessage({
    messageId,
    values,
    locale = SOURCE_LOCALE,
    options,
  }: {
    messageId: string;
    values?: Record<string, string>;
    locale?: keyof typeof APP_LOCALES;
    options?: MessageOptions;
  }) {
    const localeI18n = this.getI18nInstance(locale);

    return localeI18n._(messageId, values, options);
  }

  async onModuleInit() {
    await this.loadTranslations();
  }

  private registerLocaleInstance(
    locale: keyof typeof APP_LOCALES,
    messages: Messages,
  ): I18n {
    const localeI18n = setupI18n();

    localeI18n.setMessagesCompiler(compileMessage);
    localeI18n.load(locale, messages);
    localeI18n.activate(locale);

    this.i18nInstancesMap[locale] = localeI18n;

    return localeI18n;
  }
}
