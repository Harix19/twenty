import { isDefined } from 'twenty-shared/utils';

import { getSentryIfEnabled } from 'src/engine/core-modules/sentry/utils/sentry-runtime.util';

export type RequestTraceContext = {
  traceId: string;
  spanId: string;
  sampled: boolean;
};

const INVALID_TRACE_ID = '0'.repeat(32);
const INVALID_SPAN_ID = '0'.repeat(16);

export const computeRequestTraceContext = ():
  | RequestTraceContext
  | undefined => {
  const span = getSentryIfEnabled()?.getActiveSpan();

  if (!isDefined(span)) {
    return undefined;
  }

  const { traceId, spanId, traceFlags } = span.spanContext();

  if (traceId === INVALID_TRACE_ID || spanId === INVALID_SPAN_ID) {
    return undefined;
  }

  return { traceId, spanId, sampled: (traceFlags & 1) === 1 };
};
