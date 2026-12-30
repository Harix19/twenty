import { CronRegisterAllCommand } from 'src/database/commands/cron-register-all.command';
import { type MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

const createCommandMock = () => ({
  run: jest.fn().mockResolvedValue(undefined),
});

const buildCommand = (configValues: Record<string, unknown>) => {
  const mocks = {
    messagingMessagesImport: createCommandMock(),
    messagingMessageListFetch: createCommandMock(),
    messagingOngoingStale: createCommandMock(),
    messagingRelaunchFailed: createCommandMock(),
    calendarEventListFetch: createCommandMock(),
    calendarEventsImport: createCommandMock(),
    calendarOngoingStale: createCommandMock(),
    calendarRelaunchFailed: createCommandMock(),
    webhookSubscriptionRenewal: createCommandMock(),
    emailingOngoingStale: createCommandMock(),
    reconcileCampaignStats: createCommandMock(),
    workflowHandleStaledRuns: createCommandMock(),
    workflowCleanWorkflowRuns: createCommandMock(),
    pendingWakeUpSweep: createCommandMock(),
    checkCustomDomainValidRecords: createCommandMock(),
    checkPublicDomainsValidRecords: createCommandMock(),
    checkEmailingDomainVerification: createCommandMock(),
    trigger: createCommandMock(),
    cleanSuspendedWorkspaces: createCommandMock(),
    cleanOnboardingWorkspaces: createCommandMock(),
    trashCleanup: createCommandMock(),
    eventLogCleanup: createCommandMock(),
    enterpriseKeyValidation: createCommandMock(),
    rotateSigningKeys: createCommandMock(),
    marketplaceCatalogSync: createCommandMock(),
    staleRegistrationCleanup: createCommandMock(),
    pendingFileCleanup: createCommandMock(),
    workspaceDataExportCleanup: createCommandMock(),
    deferredWorkspaceOperationRecovery: createCommandMock(),
    billingReminder: createCommandMock(),
    usageLimitInstanceOverrideExpiry: createCommandMock(),
    userSessionCleanup: createCommandMock(),
  };

  const removeCron = jest.fn().mockResolvedValue(undefined);
  const twentyConfigService = {
    get: jest.fn((key: string) => configValues[key]),
  } as unknown as TwentyConfigService;
  const cronMessageQueueService = {
    removeCron,
  } as unknown as MessageQueueService;

  const command = new CronRegisterAllCommand(
    mocks.messagingMessagesImport as never,
    mocks.messagingMessageListFetch as never,
    mocks.messagingOngoingStale as never,
    mocks.messagingRelaunchFailed as never,
    mocks.calendarEventListFetch as never,
    mocks.calendarEventsImport as never,
    mocks.calendarOngoingStale as never,
    mocks.calendarRelaunchFailed as never,
    mocks.webhookSubscriptionRenewal as never,
    mocks.emailingOngoingStale as never,
    mocks.reconcileCampaignStats as never,
    mocks.workflowHandleStaledRuns as never,
    mocks.workflowCleanWorkflowRuns as never,
    mocks.pendingWakeUpSweep as never,
    mocks.checkCustomDomainValidRecords as never,
    mocks.checkPublicDomainsValidRecords as never,
    mocks.checkEmailingDomainVerification as never,
    mocks.trigger as never,
    mocks.cleanSuspendedWorkspaces as never,
    mocks.cleanOnboardingWorkspaces as never,
    mocks.trashCleanup as never,
    mocks.eventLogCleanup as never,
    mocks.enterpriseKeyValidation as never,
    mocks.rotateSigningKeys as never,
    mocks.marketplaceCatalogSync as never,
    mocks.staleRegistrationCleanup as never,
    mocks.pendingFileCleanup as never,
    mocks.workspaceDataExportCleanup as never,
    mocks.deferredWorkspaceOperationRecovery as never,
    mocks.billingReminder as never,
    mocks.usageLimitInstanceOverrideExpiry as never,
    mocks.userSessionCleanup as never,
    twentyConfigService,
    cronMessageQueueService,
  );

  return { command, mocks, removeCron };
};

describe('CronRegisterAllCommand', () => {
  it('skips disabled feature crons and removes their stale schedulers', async () => {
    const { command, mocks, removeCron } = buildCommand({
      IS_IMAP_SMTP_CALDAV_ENABLED: false,
      MESSAGING_PROVIDER_GMAIL_ENABLED: false,
      MESSAGING_PROVIDER_MICROSOFT_ENABLED: false,
      CALENDAR_PROVIDER_GOOGLE_ENABLED: false,
      CALENDAR_PROVIDER_MICROSOFT_ENABLED: false,
      IS_CONNECTED_ACCOUNT_WEBHOOK_SUBSCRIPTION_ENABLED: false,
      CLOUDFLARE_API_KEY: '',
      CLICKHOUSE_URL: '',
      ENTERPRISE_KEY: '',
      MARKETPLACE_CATALOG_SYNC_CRON_ENABLED: false,
      IS_BILLING_ENABLED: false,
    });

    await command.run();

    expect(mocks.messagingMessagesImport.run).not.toHaveBeenCalled();
    expect(mocks.calendarEventsImport.run).not.toHaveBeenCalled();
    expect(mocks.webhookSubscriptionRenewal.run).not.toHaveBeenCalled();
    expect(mocks.checkCustomDomainValidRecords.run).not.toHaveBeenCalled();
    expect(mocks.eventLogCleanup.run).not.toHaveBeenCalled();
    expect(mocks.enterpriseKeyValidation.run).not.toHaveBeenCalled();
    expect(mocks.marketplaceCatalogSync.run).not.toHaveBeenCalled();
    expect(mocks.billingReminder.run).not.toHaveBeenCalled();

    expect(mocks.trashCleanup.run).toHaveBeenCalledTimes(1);
    expect(mocks.userSessionCleanup.run).toHaveBeenCalledTimes(1);

    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'MessagingMessagesImportCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'CalendarEventsImportCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'WebhookSubscriptionRenewalCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'CheckCustomDomainValidRecordsCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'EventLogCleanupCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'EnterpriseKeyValidationCronJob',
    });
    expect(removeCron).toHaveBeenCalledWith({
      jobName: 'MarketplaceCatalogSyncCronJob',
    });
  });

  it('registers feature crons when their providers are enabled', async () => {
    const { command, mocks } = buildCommand({
      IS_IMAP_SMTP_CALDAV_ENABLED: false,
      MESSAGING_PROVIDER_GMAIL_ENABLED: true,
      CALENDAR_PROVIDER_GOOGLE_ENABLED: true,
      IS_CONNECTED_ACCOUNT_WEBHOOK_SUBSCRIPTION_ENABLED: true,
      CLOUDFLARE_API_KEY: 'cf-key',
      CLICKHOUSE_URL: 'http://clickhouse:8123',
      ENTERPRISE_KEY: 'ent-key',
      MARKETPLACE_CATALOG_SYNC_CRON_ENABLED: true,
      IS_BILLING_ENABLED: true,
      SIGNING_KEY_ROTATION_DAYS: 30,
    });

    await command.run();

    expect(mocks.messagingMessagesImport.run).toHaveBeenCalledTimes(1);
    expect(mocks.calendarEventsImport.run).toHaveBeenCalledTimes(1);
    expect(mocks.webhookSubscriptionRenewal.run).toHaveBeenCalledTimes(1);
    expect(mocks.checkCustomDomainValidRecords.run).toHaveBeenCalledTimes(1);
    expect(mocks.checkPublicDomainsValidRecords.run).toHaveBeenCalledTimes(1);
    expect(mocks.eventLogCleanup.run).toHaveBeenCalledTimes(1);
    expect(mocks.enterpriseKeyValidation.run).toHaveBeenCalledTimes(1);
    expect(mocks.marketplaceCatalogSync.run).toHaveBeenCalledTimes(1);
    expect(mocks.billingReminder.run).toHaveBeenCalledTimes(1);
    expect(mocks.rotateSigningKeys.run).toHaveBeenCalledTimes(1);
  });
});
