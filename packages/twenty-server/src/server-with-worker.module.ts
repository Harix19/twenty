import { Module } from '@nestjs/common';

import { AppModule } from 'src/app.module';
import { JobsModule } from 'src/engine/core-modules/message-queue/jobs.module';
import { MessageQueueModule } from 'src/engine/core-modules/message-queue/message-queue.module';
import { WorkspaceEventEmitterModule } from 'src/engine/workspace-event-emitter/workspace-event-emitter.module';

// Separate from AppModule so CommandModule (CLI and migration commands) never
// boots BullMQ queue workers.
@Module({
  imports: [
    AppModule,
    MessageQueueModule.registerExplorer(),
    WorkspaceEventEmitterModule,
    JobsModule,
  ],
})
export class ServerWithWorkerModule {}
