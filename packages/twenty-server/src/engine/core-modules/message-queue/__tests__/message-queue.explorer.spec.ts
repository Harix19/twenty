import { DiscoveryModule } from '@nestjs/core';
import { Test } from '@nestjs/testing';

import { ExceptionHandlerService } from 'src/engine/core-modules/exception-handler/exception-handler.service';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { SyncDriver } from 'src/engine/core-modules/message-queue/drivers/sync.driver';
import { type MessageQueueJobProgressContext } from 'src/engine/core-modules/message-queue/interfaces/message-queue-job.interface';
import { MessageQueueMetadataAccessor } from 'src/engine/core-modules/message-queue/message-queue-metadata.accessor';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueExplorer } from 'src/engine/core-modules/message-queue/message-queue.explorer';
import { EventLoopStallMonitorService } from 'src/engine/core-modules/message-queue/services/event-loop-stall-monitor.service';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { getQueueToken } from 'src/engine/core-modules/message-queue/utils/get-queue-token.util';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';

@Processor(MessageQueue.workspaceQueue)
class ProgressProcessor {
  @Process('progress-job')
  async handle(
    data: { total: number },
    context: MessageQueueJobProgressContext,
  ) {
    await context.updateProgress({ completed: data.total, total: data.total });
  }
}

@Processor(MessageQueue.campaignQueue)
class HighConcurrencyProcessor {
  @Process('campaign-job')
  async handle() {}
}

describe('MessageQueueExplorer progress context', () => {
  it('lets a decorated processor publish progress through its context', async () => {
    const queue = new MessageQueueService(
      new SyncDriver(),
      MessageQueue.workspaceQueue,
    );
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        ProgressProcessor,
        MessageQueueExplorer,
        MessageQueueMetadataAccessor,
        {
          provide: getQueueToken(MessageQueue.workspaceQueue),
          useValue: queue,
        },
        { provide: TwentyConfigService, useValue: { get: () => [] } },
        {
          provide: ExceptionHandlerService,
          useValue: { captureExceptions: jest.fn() },
        },
        {
          provide: EventLoopStallMonitorService,
          useValue: { registerJobStart: jest.fn(), registerJobEnd: jest.fn() },
        },
      ],
    }).compile();

    try {
      await module.init();
      const {
        jobs: [{ jobId: id }],
      } = await queue.bulkAdd('progress-job', [
        { data: { total: 10 }, isSystemJob: true },
      ]);

      expect((await queue.getJobs([id]))[id]).toMatchObject({
        state: 'completed',
        progress: { completed: 10, total: 10 },
      });
    } finally {
      await module.close();
    }
  });

  it('caps worker concurrency when WORKER_MAX_CONCURRENCY_PER_QUEUE is set', async () => {
    const work = jest.fn();
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        HighConcurrencyProcessor,
        MessageQueueExplorer,
        MessageQueueMetadataAccessor,
        {
          provide: getQueueToken(MessageQueue.campaignQueue),
          useValue: { work },
        },
        {
          provide: TwentyConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'WORKER_MAX_CONCURRENCY_PER_QUEUE') {
                return 2;
              }

              return [];
            },
          },
        },
        {
          provide: ExceptionHandlerService,
          useValue: { captureExceptions: jest.fn() },
        },
        {
          provide: EventLoopStallMonitorService,
          useValue: { registerJobStart: jest.fn(), registerJobEnd: jest.fn() },
        },
      ],
    }).compile();

    try {
      await module.init();
      expect(work).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ concurrency: 2 }),
      );
    } finally {
      await module.close();
    }
  });

  it('defaults concurrency cap to 4 when RUN_WORKER_IN_SERVER is enabled without raising lower queue limits', async () => {
    const campaignWork = jest.fn();
    const workspaceWork = jest.fn();
    const module = await Test.createTestingModule({
      imports: [DiscoveryModule],
      providers: [
        HighConcurrencyProcessor,
        ProgressProcessor,
        MessageQueueExplorer,
        MessageQueueMetadataAccessor,
        {
          provide: getQueueToken(MessageQueue.campaignQueue),
          useValue: { work: campaignWork },
        },
        {
          provide: getQueueToken(MessageQueue.workspaceQueue),
          useValue: { work: workspaceWork },
        },
        {
          provide: TwentyConfigService,
          useValue: {
            get: (key: string) => {
              if (key === 'RUN_WORKER_IN_SERVER') {
                return true;
              }

              if (key === 'WORKER_MAX_CONCURRENCY_PER_QUEUE') {
                return undefined;
              }

              return [];
            },
          },
        },
        {
          provide: ExceptionHandlerService,
          useValue: { captureExceptions: jest.fn() },
        },
        {
          provide: EventLoopStallMonitorService,
          useValue: { registerJobStart: jest.fn(), registerJobEnd: jest.fn() },
        },
      ],
    }).compile();

    try {
      await module.init();
      expect(campaignWork).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ concurrency: 4 }),
      );
      expect(workspaceWork).toHaveBeenCalledWith(
        expect.any(Function),
        expect.objectContaining({ concurrency: 1 }),
      );
    } finally {
      await module.close();
    }
  });
});
