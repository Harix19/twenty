import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

type WorkspaceSentryFields = {
  workspaceId: string;
  userWorkspaceId?: string;
};

export const applyWorkspaceSentryFields = (
  fields: WorkspaceSentryFields,
): void => {
  const sentry = getSentryIfEnabled();

  if (!sentry) {
    return;
  }

  sentry.setUser({
    id: fields.userWorkspaceId ?? fields.workspaceId,
  });

  sentry.setTag('twenty.workspace.id', fields.workspaceId);
  if (fields.userWorkspaceId) {
    sentry.setTag('twenty.user_workspace.id', fields.userWorkspaceId);
  }

  sentry.setContext('twenty', {
    workspace_id: fields.workspaceId,
    ...(fields.userWorkspaceId && {
      user_workspace_id: fields.userWorkspaceId,
    }),
  });
};
