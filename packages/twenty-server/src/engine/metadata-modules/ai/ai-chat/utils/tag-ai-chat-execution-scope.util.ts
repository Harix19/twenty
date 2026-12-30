import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

export const tagAiChatExecutionScope = ({
  functionId,
  modelId,
}: {
  functionId: string;
  modelId: string;
}) => {
  getSentryIfEnabled()?.getCurrentScope().setTags({
    chatKind: functionId,
    modelId,
  });
};
