import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

export const tagAiChatStreamScope = ({
  streamId,
  turnId,
  threadId,
  workspaceId,
}: {
  streamId: string;
  turnId?: string | null;
  threadId: string;
  workspaceId: string;
}) => {
  getSentryIfEnabled()
    ?.getCurrentScope()
    .setTags({
      streamId,
      turnId: turnId ?? undefined,
      threadId,
      workspaceId,
    });
};
