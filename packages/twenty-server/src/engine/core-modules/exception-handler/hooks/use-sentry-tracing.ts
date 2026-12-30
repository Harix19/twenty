import {
  handleStreamOrSingleExecutionResult,
  type Plugin,
  getDocumentString,
} from '@envelop/core';
import { type OperationDefinitionNode, Kind, print } from 'graphql';

import { type GraphQLContext } from 'src/engine/api/graphql/graphql-config/graphql-config.service';
import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

export const useSentryTracing = <
  PluginContext extends GraphQLContext,
>(): Plugin<PluginContext> => {
  return {
    onExecute({ args }) {
      const sentry = getSentryIfEnabled();

      if (!sentry) {
        return;
      }

      const transactionName = args.operationName || 'Anonymous Operation';
      const rootOperation = args.document.definitions.find(
        // @ts-expect-error legacy noImplicitAny
        (o) => o.kind === Kind.OPERATION_DEFINITION,
      ) as OperationDefinitionNode;
      const operationType = rootOperation.operation;

      const user = args.contextValue.user;
      const workspace = args.contextValue.workspace;
      const document = getDocumentString(args.document, print);

      sentry.setTags({
        operationName: transactionName,
        operation: operationType,
      });

      const scope = sentry.getCurrentScope();

      scope.setTransactionName(transactionName);

      if (user) {
        scope.setUser({
          id: user.id,
          workspaceId: workspace?.id,
        });
      }

      if (document) {
        scope.setExtra('document', document);
      }

      return {
        onExecuteDone(payload) {
          return handleStreamOrSingleExecutionResult(payload, () => {});
        },
      };
    },
  };
};
