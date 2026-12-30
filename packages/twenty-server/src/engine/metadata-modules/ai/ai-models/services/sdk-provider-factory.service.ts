import { Injectable, Logger } from '@nestjs/common';

import { type AnthropicProvider } from '@ai-sdk/anthropic';
import { type OpenAIProvider } from '@ai-sdk/openai';
import { type XaiProvider } from '@ai-sdk/xai';
import { isNonEmptyString } from '@sniptt/guards';
import {
  wrapLanguageModel,
  type LanguageModel,
  type LanguageModelMiddleware,
  type TranscriptionModel,
} from 'ai';
import { type AiSdkPackage } from 'twenty-shared/ai';
import { isDefined } from 'twenty-shared/utils';

import {
  AI_SDK_ANTHROPIC,
  AI_SDK_AZURE,
  AI_SDK_BEDROCK,
  AI_SDK_GOOGLE,
  AI_SDK_GROQ,
  AI_SDK_MISTRAL,
  AI_SDK_OPENAI,
  AI_SDK_OPENAI_COMPATIBLE,
  AI_SDK_TYPESAFE_AI,
  AI_SDK_XAI,
} from 'src/engine/metadata-modules/ai/ai-models/constants/ai-sdk-package.constant';
import { sanitizeGeminiToolResultRefsMiddleware } from 'src/engine/metadata-modules/ai/ai-models/middleware/sanitize-gemini-tool-result-refs.middleware';
import { type AiEvaluationModel } from 'src/engine/metadata-modules/ai/ai-models/types/ai-evaluation-model.type';
import { type AiProviderConfig } from 'src/engine/metadata-modules/ai/ai-models/types/ai-provider-config.type';
import { getEvaluationModelFactory } from 'src/engine/metadata-modules/ai/ai-models/utils/get-evaluation-model-factory.util';
import { getTranscriptionModelFactory } from 'src/engine/metadata-modules/ai/ai-models/utils/get-transcription-model-factory.util';

export type AiSdkProviderInstance = {
  createModel?: (modelId: string) => LanguageModel;
  createTranscriptionModel?: (modelId: string) => TranscriptionModel;
  createEvaluationModel?: (modelId: string) => AiEvaluationModel;
  rawProvider: unknown;
  sdkPackage: AiSdkPackage;
};

@Injectable()
export class SdkProviderFactoryService {
  private readonly logger = new Logger(SdkProviderFactoryService.name);
  private readonly providerInstances = new Map<string, AiSdkProviderInstance>();

  createProvider(
    providerName: string,
    config: AiProviderConfig,
  ): AiSdkProviderInstance {
    const cached = this.providerInstances.get(providerName);

    if (cached) {
      return cached;
    }

    const instance = this.buildProviderInstance(config);

    this.providerInstances.set(providerName, instance);

    return instance;
  }

  getRawProvider<T>(
    providerName: string,
    ...allowedPackages: string[]
  ): T | undefined {
    const instance = this.providerInstances.get(providerName);

    if (!instance || !allowedPackages.includes(instance.sdkPackage)) {
      return undefined;
    }

    return instance.rawProvider as T;
  }

  getRawAnthropicProvider(providerName: string): AnthropicProvider | undefined {
    return this.getRawProvider<AnthropicProvider>(
      providerName,
      AI_SDK_ANTHROPIC,
    );
  }

  getRawOpenAIProvider(providerName: string): OpenAIProvider | undefined {
    return this.getRawProvider<OpenAIProvider>(providerName, AI_SDK_OPENAI);
  }

  getRawXaiProvider(providerName: string): XaiProvider | undefined {
    return this.getRawProvider<XaiProvider>(providerName, AI_SDK_XAI);
  }

  clearCache(): void {
    this.providerInstances.clear();
  }

  private toProviderInstance(
    provider: unknown,
    sdkPackage: AiSdkPackage,
    createModel?: (modelId: string) => LanguageModel,
  ): AiSdkProviderInstance {
    const createTranscriptionModel = getTranscriptionModelFactory(provider);
    const createEvaluationModel = getEvaluationModelFactory(provider);

    return {
      ...(isDefined(createModel) && { createModel }),
      ...(isDefined(createTranscriptionModel) && { createTranscriptionModel }),
      ...(isDefined(createEvaluationModel) && { createEvaluationModel }),
      rawProvider: provider,
      sdkPackage,
    };
  }

  private buildProviderInstance(
    config: AiProviderConfig,
  ): AiSdkProviderInstance {
    switch (config.npm) {
      case AI_SDK_OPENAI: {
        const { createOpenAI } =
          require('@ai-sdk/openai') as typeof import('@ai-sdk/openai');

        return this.buildStandardProvider(config, createOpenAI);
      }
      case AI_SDK_ANTHROPIC: {
        const { createAnthropic } =
          require('@ai-sdk/anthropic') as typeof import('@ai-sdk/anthropic');

        return this.buildStandardProvider(config, createAnthropic);
      }
      case AI_SDK_GOOGLE: {
        const { createGoogleGenerativeAI } =
          require('@ai-sdk/google') as typeof import('@ai-sdk/google');

        return this.buildStandardProvider(config, createGoogleGenerativeAI, {
          middleware: sanitizeGeminiToolResultRefsMiddleware,
        });
      }
      case AI_SDK_GROQ: {
        const { createGroq } =
          require('@ai-sdk/groq') as typeof import('@ai-sdk/groq');

        return this.buildStandardProvider(config, createGroq);
      }
      case AI_SDK_MISTRAL: {
        const { createMistral } =
          require('@ai-sdk/mistral') as typeof import('@ai-sdk/mistral');

        return this.buildStandardProvider(config, createMistral);
      }
      case AI_SDK_XAI:
        return this.buildXaiProvider(config);
      case AI_SDK_BEDROCK:
        return this.buildBedrockProvider(config);
      case AI_SDK_OPENAI_COMPATIBLE:
        return this.buildOpenAiCompatibleProvider(config);
      case AI_SDK_AZURE:
        return this.buildAzureProvider(config);
      case AI_SDK_TYPESAFE_AI:
        return this.buildTypeSafeAiProvider(config);
      default:
        throw new Error(`Unsupported SDK package: ${config.npm}`);
    }
  }

  private buildStandardProvider(
    config: AiProviderConfig,
    factory: (opts: { apiKey?: string; baseURL?: string }) => CallableFunction,
    options?: { middleware?: LanguageModelMiddleware },
  ): AiSdkProviderInstance {
    const provider = factory({
      ...(config.apiKey && { apiKey: config.apiKey }),
      ...(config.baseUrl && { baseURL: config.baseUrl }),
    });

    return this.toProviderInstance(provider, config.npm, (modelId: string) => {
      const model = (provider as CallableFunction)(modelId);

      return options?.middleware
        ? wrapLanguageModel({ model, middleware: options.middleware })
        : model;
    });
  }

  private buildXaiProvider(config: AiProviderConfig): AiSdkProviderInstance {
    const { createXai } =
      require('@ai-sdk/xai') as typeof import('@ai-sdk/xai');
    const provider = createXai({
      ...(config.apiKey && { apiKey: config.apiKey }),
      ...(config.baseUrl && { baseURL: config.baseUrl }),
    });

    return this.toProviderInstance(provider, AI_SDK_XAI, (modelId: string) =>
      provider.responses(modelId),
    );
  }

  private buildBedrockProvider(
    config: AiProviderConfig,
  ): AiSdkProviderInstance {
    const { createAmazonBedrock } =
      require('@ai-sdk/amazon-bedrock') as typeof import('@ai-sdk/amazon-bedrock');
    const region = config.region ?? 'us-east-1';
    const useApiKey = isNonEmptyString(config.apiKey);
    const useRoleCredentials = !useApiKey && config.authType === 'role';
    const awsCredentialProvider = useRoleCredentials
      ? (
          require('@aws-sdk/credential-providers') as typeof import('@aws-sdk/credential-providers')
        ).fromNodeProviderChain({ clientConfig: { region } })
      : undefined;

    const provider = createAmazonBedrock({
      region,
      ...(useApiKey && { apiKey: config.apiKey }),
      ...(awsCredentialProvider && {
        credentialProvider: async () => {
          const credentials = await awsCredentialProvider();

          return {
            accessKeyId: credentials.accessKeyId,
            secretAccessKey: credentials.secretAccessKey,
            sessionToken: credentials.sessionToken,
          };
        },
      }),
      ...(!useApiKey &&
        !useRoleCredentials &&
        config.accessKeyId &&
        config.secretAccessKey && {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
          sessionToken: config.sessionToken,
        }),
    });

    return this.toProviderInstance(
      provider,
      AI_SDK_BEDROCK,
      (modelId: string) => provider(modelId),
    );
  }

  private buildOpenAiCompatibleProvider(
    config: AiProviderConfig,
  ): AiSdkProviderInstance {
    if (!config.baseUrl) {
      throw new Error('baseUrl is required for openai-compatible providers');
    }

    const { createOpenAICompatible } =
      require('@ai-sdk/openai-compatible') as typeof import('@ai-sdk/openai-compatible');
    const provider = createOpenAICompatible({
      name: config.name ?? 'openai-compatible',
      baseURL: config.baseUrl,
      includeUsage: true,
      ...(config.apiKey && { apiKey: config.apiKey }),
    });

    return this.toProviderInstance(
      provider,
      AI_SDK_OPENAI_COMPATIBLE,
      (modelId: string) => provider(modelId),
    );
  }

  // evaluation-only provider: no createModel, so the registry skips it for chat
  private buildTypeSafeAiProvider(
    config: AiProviderConfig,
  ): AiSdkProviderInstance {
    const { createTypeSafeAi } =
      require('@ai-sdk/typesafe-ai') as typeof import('@ai-sdk/typesafe-ai');
    const provider = createTypeSafeAi({
      ...(config.apiKey && { apiKey: config.apiKey }),
      ...(config.baseUrl && { baseURL: config.baseUrl }),
    });

    return this.toProviderInstance(provider, AI_SDK_TYPESAFE_AI);
  }

  private buildAzureProvider(config: AiProviderConfig): AiSdkProviderInstance {
    if (!config.baseUrl) {
      throw new Error('baseUrl is required for Azure OpenAI providers');
    }

    const { createAzure } =
      require('@ai-sdk/azure') as typeof import('@ai-sdk/azure');
    const provider = createAzure({
      baseURL: config.baseUrl,
      ...(config.apiKey && { apiKey: config.apiKey }),
    });

    return this.toProviderInstance(provider, AI_SDK_AZURE, (modelId: string) =>
      provider(modelId),
    );
  }
}
