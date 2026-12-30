import process from 'process';

import { metrics as otelMetrics } from '@opentelemetry/api';
import { isNonEmptyString } from '@sniptt/guards';

import { NodeEnvironment } from 'src/engine/core-modules/twenty-config/interfaces/node-environment.interface';

import { ExceptionHandlerDriver } from 'src/engine/core-modules/exception-handler/interfaces';
import { removeAiContentFromSentryEvent } from 'src/engine/core-modules/exception-handler/utils/remove-ai-content-from-sentry-event.util';
import { POD_NAME } from 'src/engine/core-modules/metrics/constants/pod-name.constant';
import { MeterDriver } from 'src/engine/core-modules/metrics/types/meter-driver.type';
import { MeterTemporality } from 'src/engine/core-modules/metrics/types/meter-temporality.type';
import { getEnabledMeterDrivers } from 'src/engine/core-modules/metrics/utils/is-meter-driver-enabled.util';

const meterDrivers = getEnabledMeterDrivers();

const parseSampleRate = ({
  value,
  fallback,
}: {
  value: string | undefined;
  fallback: number;
}) => {
  if (!isNonEmptyString(value?.trim())) {
    return fallback;
  }

  const parsed = Number(value);

  return Number.isFinite(parsed) && parsed >= 0 && parsed <= 1
    ? parsed
    : fallback;
};

if (process.env.EXCEPTION_HANDLER_DRIVER === ExceptionHandlerDriver.SENTRY) {
  const Sentry = require('@sentry/node') as typeof import('@sentry/node');
  const { nodeProfilingIntegration } =
    require('@sentry/profiling-node') as typeof import('@sentry/profiling-node');

  const tracesSampleRate = parseSampleRate({
    value: process.env.SENTRY_TRACES_SAMPLE_RATE,
    fallback: 0.1,
  });

  Sentry.init({
    environment: process.env.SENTRY_ENVIRONMENT,
    release: process.env.APP_VERSION,
    dsn: process.env.SENTRY_DSN,
    defaultIntegrations: Sentry.getDefaultIntegrations({
      tracesSampleRate,
    }).filter((integration) => integration.name !== 'Modules'),
    integrations: [
      Sentry.extraErrorDataIntegration(),
      Sentry.redisIntegration(),
      Sentry.httpIntegration(),
      Sentry.expressIntegration(),
      Sentry.graphqlIntegration(),
      Sentry.postgresIntegration(),
      Sentry.nodeRuntimeMetricsIntegration({
        collectionIntervalMs: 30_000,
        collect: {
          cpuUtilization: false,
          memHeapUsed: false,
          memHeapTotal: false,
          memRss: false,
          eventLoopDelayP50: false,
          eventLoopDelayP99: true,
          eventLoopDelayMax: true,
          eventLoopUtilization: true,
          uptime: false,
        },
      }),
      Sentry.vercelAIIntegration(),
      nodeProfilingIntegration(),
    ],
    tracesSampleRate,
    tracesSampler: ({ name, inheritOrSampleWith }) =>
      name.startsWith('invoke_agent')
        ? 1
        : inheritOrSampleWith(tracesSampleRate),
    profileSessionSampleRate: parseSampleRate({
      value: process.env.SENTRY_PROFILES_SAMPLE_RATE,
      fallback: 0.01,
    }),
    profileLifecycle: 'trace',
    // Sentry 11 streams spans by default; keep sending transactions so beforeSendTransaction still runs
    traceLifecycle: 'static',
    maxValueLength: 8192,
    debug: process.env.NODE_ENV === NodeEnvironment.DEVELOPMENT,
    beforeSendSpan: Sentry.withStaticSpan((span) => {
      const twentyContext = Sentry.getIsolationScope().getScopeData().contexts
        ?.twenty as
        | {
            workspace_id?: string;
            user_workspace_id?: string;
          }
        | undefined;

      if (!twentyContext?.workspace_id) {
        return span;
      }

      span.data = {
        ...span.data,
        'twenty.workspace.id': twentyContext.workspace_id,
        ...(twentyContext.user_workspace_id && {
          'twenty.user_workspace.id': twentyContext.user_workspace_id,
        }),
      };

      return span;
    }),
    beforeSend: removeAiContentFromSentryEvent,
    beforeSendTransaction: (event) =>
      event.contexts?.trace?.op === 'gen_ai.invoke_agent'
        ? { ...event, spans: event.spans?.filter(({ op }) => op !== 'db') }
        : event,
  });
}

// @opentelemetry/api defaults to a no-op meter when no readers are configured.
if (meterDrivers.length > 0) {
  const { resourceFromAttributes } =
    require('@opentelemetry/resources') as typeof import('@opentelemetry/resources');
  const {
    AggregationTemporality,
    ConsoleMetricExporter,
    MeterProvider,
    PeriodicExportingMetricReader,
  } =
    require('@opentelemetry/sdk-metrics') as typeof import('@opentelemetry/sdk-metrics');

  const parsedExportInterval = Number(process.env.METER_EXPORT_INTERVAL_MS);

  const metricExportIntervalMillis =
    Number.isInteger(parsedExportInterval) && parsedExportInterval > 0
      ? parsedExportInterval
      : 30_000;

  const metricTemporality =
    process.env.METER_TEMPORALITY === MeterTemporality.Cumulative
      ? AggregationTemporality.CUMULATIVE
      : AggregationTemporality.DELTA;

  const readers = [];

  if (meterDrivers.includes(MeterDriver.Console)) {
    readers.push(
      new PeriodicExportingMetricReader({
        exporter: new ConsoleMetricExporter(),
        exportIntervalMillis: metricExportIntervalMillis,
      }),
    );
  }

  if (meterDrivers.includes(MeterDriver.OpenTelemetry)) {
    const { OTLPMetricExporter } =
      require('@opentelemetry/exporter-metrics-otlp-http') as typeof import('@opentelemetry/exporter-metrics-otlp-http');

    readers.push(
      new PeriodicExportingMetricReader({
        exporter: new OTLPMetricExporter({
          url: process.env.OTLP_COLLECTOR_METRICS_ENDPOINT_URL,
          temporalityPreference: metricTemporality,
        }),
        exportIntervalMillis: metricExportIntervalMillis,
      }),
    );
  }

  if (meterDrivers.includes(MeterDriver.Prometheus)) {
    const { PrometheusExporter } =
      require('@opentelemetry/exporter-prometheus') as typeof import('@opentelemetry/exporter-prometheus');

    readers.push(new PrometheusExporter({ port: 9464 }));
  }

  const meterProvider = new MeterProvider({
    resource: resourceFromAttributes({
      'service.name': process.env.OTEL_SERVICE_NAME ?? 'twenty-server',
      'k8s.pod.name': POD_NAME,
    }),
    readers,
  });

  otelMetrics.setGlobalMeterProvider(meterProvider);
}
