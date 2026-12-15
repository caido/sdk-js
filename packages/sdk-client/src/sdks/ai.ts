import { mapToAIModel, mapToAIProvider } from "@/convert/ai.js";
import {
  InvalidInputError,
  NotFoundUserError,
  OtherUserError,
} from "@/errors/index.js";
import {
  type AIModelFullFragment,
  type AIProviderAuthInput,
  type AIProviderConfigurationInput,
  AIProviderModelsByIdDocument,
  AIProviderModelsDocument,
  AIProvidersDocument,
  CreateAIModelDocument,
  CreateAIProviderDocument,
  CustomAIProviderAPI,
  DeleteAIModelDocument,
  DeleteAIProviderDocument,
  type GraphQLClient,
  OpenAIProviderAPI,
  TestAIProviderDocument,
  UpdateAIModelDocument,
  UpdateAIProviderDocument,
  XaiProviderAPI,
} from "@/graphql/index.js";
import {
  type AICustomModel,
  type AIModel,
  AIModelSource,
  type AIProvider,
  AIProviderAPI,
  type AIProviderAuth,
  AIProviderAuthKind,
  type AIProviderDraft,
  AIProviderKind,
  type CreateAIModelOptions,
  type CreateAIProviderOptions,
  type ID,
  type UpdateAIModelOptions,
  type UpdateAIProviderOptions,
} from "@/types/index.js";
import { handleGraphQLError } from "@/utils/errors.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

/**
 * SDK for AI providers and models.
 */
export class AISDK {
  readonly provider: AIProviderSDK;
  readonly model: AIModelSDK;

  constructor(graphql: GraphQLClient) {
    this.provider = new AIProviderSDK(graphql);
    this.model = new AIModelSDK(graphql);
  }
}

/**
 * SDK for AI providers.
 */
export class AIProviderSDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * List all AI providers.
   */
  async list(): Promise<AIProvider[]> {
    const result = await this.graphql.query(AIProvidersDocument);
    return result.aiProviders.map(mapToAIProvider);
  }

  /**
   * Get an AI provider by ID.
   * @returns The provider, or undefined if it does not exist.
   */
  async get(id: ID): Promise<AIProvider | undefined> {
    const providers = await this.list();
    return providers.find((provider) => provider.id === id);
  }

  /**
   * Create an AI provider.
   * @example
   * const provider = await client.ai.provider.create({
   *   kind: AIProviderKind.OpenAI,
   *   alias: "work",
   *   api: AIProviderAPI.OpenAIResponse,
   *   auth: { kind: AIProviderAuthKind.ApiKey, apiKey: "sk-..." },
   * });
   */
  async create(options: CreateAIProviderOptions): Promise<AIProvider> {
    const result = await this.graphql.mutation(CreateAIProviderDocument, {
      input: {
        alias: options.alias,
        auth: toAuthInput(options.auth),
        configuration: toConfigurationInput(options.kind, {
          ...options,
          region: toRegion(options.auth),
        }),
      },
    });

    const payload = result.createAIProvider;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    if (isAbsent(payload.provider)) {
      throw new OtherUserError(
        "INTERNAL",
        "createAIProvider returned no provider",
      );
    }
    return mapToAIProvider(payload.provider);
  }

  /**
   * Update an AI provider. Fields left out keep their current value.
   * @example
   * await client.ai.provider.update(provider.id, {
   *   auth: { kind: AIProviderAuthKind.ApiKey, apiKey: "sk-..." },
   * });
   */
  async update(id: ID, options: UpdateAIProviderOptions): Promise<AIProvider> {
    const current = await this.get(id);
    if (isAbsent(current)) {
      throw new NotFoundUserError();
    }
    assertUpdateFits(current, options);

    const region = toRegion(options.auth);
    const changesConfiguration =
      isPresent(options.api) || isPresent(options.url) || isPresent(region);

    const result = await this.graphql.mutation(UpdateAIProviderDocument, {
      id,
      input: {
        alias: options.alias ?? current.alias,
        auth: toAuthInput(options.auth),
        configuration: changesConfiguration
          ? toConfigurationInput(current.kind, {
              api: options.api ?? current.api,
              url: options.url ?? current.url,
              region: region ?? current.region,
            })
          : undefined,
      },
    });

    const payload = result.updateAIProvider;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    if (isAbsent(payload.provider)) {
      throw new OtherUserError(
        "INTERNAL",
        "updateAIProvider returned no provider",
      );
    }
    return mapToAIProvider(payload.provider);
  }

  /**
   * Delete an AI provider and its custom models.
   */
  async delete(id: ID): Promise<void> {
    const result = await this.graphql.mutation(DeleteAIProviderDocument, {
      id,
    });

    const error = result.deleteAIProvider.error;
    if (isPresent(error)) {
      handleGraphQLError(error);
    }
  }

  /**
   * Check that a provider accepts its credentials, either a saved provider or
   * a draft that is not saved yet.
   * @throws AIUserError with the reason when the provider rejects the request
   */
  async test(target: ID | AIProviderDraft): Promise<void> {
    const input =
      typeof target === "string"
        ? { id: target }
        : {
            draft: {
              auth: toAuthInput(target.auth),
              configuration: toConfigurationInput(target.kind, {
                ...target,
                region: toRegion(target.auth),
              }),
            },
          };

    const result = await this.graphql.mutation(TestAIProviderDocument, {
      input,
    });

    const payload = result.testAIProvider;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    if (payload.success !== true) {
      throw new OtherUserError("INTERNAL", "testAIProvider did not succeed");
    }
  }
}

/**
 * SDK for AI models.
 */
export class AIModelSDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * List the models of every provider, or of one provider.
   */
  async list(options?: { providerId?: ID }): Promise<AIModel[]> {
    const providerId = options?.providerId;
    if (isPresent(providerId)) {
      const result = await this.graphql.query(AIProviderModelsByIdDocument, {
        providerId,
      });
      return result.aiProviderModelsById?.models.map(mapToAIModel) ?? [];
    }

    const result = await this.graphql.query(AIProviderModelsDocument);
    return result.aiProviderModels.flatMap((provider) =>
      provider.models.map(mapToAIModel),
    );
  }

  /**
   * Get a custom model by ID.
   * @returns The model, or undefined if it does not exist.
   */
  async get(id: ID): Promise<AICustomModel | undefined> {
    const models = await this.list();
    return models.find(
      (model): model is AICustomModel =>
        model.source === AIModelSource.Custom && model.id === id,
    );
  }

  /**
   * Add a custom model to a provider.
   */
  async create(options: CreateAIModelOptions): Promise<AICustomModel> {
    const result = await this.graphql.mutation(CreateAIModelDocument, {
      input: {
        providerId: options.providerId,
        name: options.name,
        displayName: options.displayName,
        capabilities: options.capabilities,
        limits: options.limits,
        reasoningEfforts: options.reasoningEfforts,
      },
    });

    const payload = result.createAIModel;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    return toCustomModel(payload.model, "createAIModel");
  }

  /**
   * Update a custom model. Fields left out keep their current value.
   */
  async update(id: ID, options: UpdateAIModelOptions): Promise<AICustomModel> {
    const result = await this.graphql.mutation(UpdateAIModelDocument, {
      id,
      input: {
        displayName: options.displayName,
        capabilities: options.capabilities,
        limits: options.limits,
        reasoningEfforts: options.reasoningEfforts,
      },
    });

    const payload = result.updateAIModel;
    if (isPresent(payload.error)) {
      handleGraphQLError(payload.error);
    }
    return toCustomModel(payload.model, "updateAIModel");
  }

  /**
   * Delete a custom model.
   */
  async delete(id: ID): Promise<void> {
    const result = await this.graphql.mutation(DeleteAIModelDocument, { id });

    const error = result.deleteAIModel.error;
    if (isPresent(error)) {
      handleGraphQLError(error);
    }
  }
}

const toCustomModel = (
  node: AIModelFullFragment | undefined | null,
  operation: string,
): AICustomModel => {
  if (isAbsent(node)) {
    throw new OtherUserError("INTERNAL", `${operation} returned no model`);
  }
  const model = mapToAIModel(node);
  if (model.source !== AIModelSource.Custom) {
    throw new OtherUserError(
      "INTERNAL",
      `${operation} returned a catalog model`,
    );
  }
  return model;
};

const toAuthInput = (
  auth: AIProviderAuth | undefined,
): AIProviderAuthInput | undefined => {
  if (isAbsent(auth)) {
    return undefined;
  }
  switch (auth.kind) {
    case AIProviderAuthKind.ApiKey:
      return { apiKey: { apiKey: auth.apiKey } };
    case AIProviderAuthKind.Aws:
      return {
        aws: {
          accessKeyId: auth.accessKeyId,
          secretAccessKey: auth.secretAccessKey,
          sessionToken: auth.sessionToken,
        },
      };
    case AIProviderAuthKind.AwsProfile:
      return { awsProfile: { profile: auth.profile } };
  }
};

const toRegion = (auth: AIProviderAuth | undefined): string | undefined => {
  return isPresent(auth) && auth.kind !== AIProviderAuthKind.ApiKey
    ? auth.region
    : undefined;
};

const toConfigurationInput = (
  kind: AIProviderKind,
  fields: { api?: AIProviderAPI; url?: string; region?: string },
): AIProviderConfigurationInput => {
  switch (kind) {
    case AIProviderKind.Anthropic:
      return { anthropic: { url: fields.url } };
    case AIProviderKind.Gemini:
      return { gemini: { url: fields.url } };
    case AIProviderKind.OpenRouter:
      return { openRouter: { url: fields.url } };
    case AIProviderKind.OpenAI:
      return {
        openAI: {
          api: toCompletionOrResponse(
            fields.api,
            AIProviderAPI.OpenAICompletion,
            AIProviderAPI.OpenAIResponse,
            OpenAIProviderAPI,
          ),
          url: fields.url,
        },
      };
    case AIProviderKind.Xai:
      return {
        xai: {
          api: toCompletionOrResponse(
            fields.api,
            AIProviderAPI.XaiCompletion,
            AIProviderAPI.XaiResponse,
            XaiProviderAPI,
          ),
          url: fields.url,
        },
      };
    case AIProviderKind.Bedrock:
      if (isAbsent(fields.region)) {
        throw new InvalidInputError("Bedrock providers need a region");
      }
      return { bedrock: { region: fields.region, url: fields.url } };
    case AIProviderKind.Custom:
      if (isAbsent(fields.url)) {
        throw new InvalidInputError("Custom providers need a url");
      }
      return { custom: { api: toCustomAPI(fields.api), url: fields.url } };
    case AIProviderKind.ChatGPT:
      throw new InvalidInputError(
        "ChatGPT providers can only be configured in Caido",
      );
  }
};

const toCompletionOrResponse = <T>(
  api: AIProviderAPI | undefined,
  completion: AIProviderAPI,
  response: AIProviderAPI,
  values: { Completion: T; Response: T },
): T => {
  if (api === completion) {
    return values.Completion;
  }
  if (api === response) {
    return values.Response;
  }
  throw new InvalidInputError(`Use ${completion} or ${response} as the api`);
};

const toCustomAPI = (api: AIProviderAPI | undefined): CustomAIProviderAPI => {
  const custom = Object.values(CustomAIProviderAPI).find(
    (value) => value === api,
  );
  if (isAbsent(custom)) {
    throw new InvalidInputError(`Custom providers cannot use the ${api} api`);
  }
  return custom;
};

const assertUpdateFits = (
  provider: AIProvider,
  options: UpdateAIProviderOptions,
): void => {
  const takesAwsAuth = provider.kind === AIProviderKind.Bedrock;
  const isAwsAuth =
    isPresent(options.auth) && options.auth.kind !== AIProviderAuthKind.ApiKey;
  if (isPresent(options.auth) && takesAwsAuth !== isAwsAuth) {
    throw new InvalidInputError(
      takesAwsAuth
        ? "Bedrock providers take AWS auth"
        : "Only Bedrock providers take AWS auth",
    );
  }
  const takesApi =
    provider.kind === AIProviderKind.OpenAI ||
    provider.kind === AIProviderKind.Xai ||
    provider.kind === AIProviderKind.Custom;
  if (isPresent(options.api) && !takesApi) {
    throw new InvalidInputError(
      "api only applies to OpenAI, xAI and custom providers",
    );
  }
};
