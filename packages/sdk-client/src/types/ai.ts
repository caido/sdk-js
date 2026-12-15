import type { ID } from "./index.js";

/**
 * Why an AI request failed.
 * @category AI
 */
export const AIErrorReason = {
  InvalidAuthentication: "INVALID_AUTHENTICATION",
  KindTaken: "KIND_TAKEN",
  ProviderError: "PROVIDER_ERROR",
  RequestMalformed: "REQUEST_MALFORMED",
  SignInDenied: "SIGN_IN_DENIED",
  SignInExpired: "SIGN_IN_EXPIRED",
} as const;

export type AIErrorReason = (typeof AIErrorReason)[keyof typeof AIErrorReason];

/**
 * Kind of AI provider.
 * @category AI
 */
export const AIProviderKind = {
  Anthropic: "ANTHROPIC",
  Bedrock: "BEDROCK",
  ChatGPT: "CHATGPT",
  Custom: "CUSTOM",
  Gemini: "GEMINI",
  OpenAI: "OPENAI",
  OpenRouter: "OPENROUTER",
  Xai: "XAI",
} as const;

export type AIProviderKind =
  (typeof AIProviderKind)[keyof typeof AIProviderKind];

/**
 * API used to talk to an AI provider.
 * @category AI
 */
export const AIProviderAPI = {
  Anthropic: "ANTHROPIC",
  Bedrock: "BEDROCK",
  ChatGPTResponse: "CHATGPT_RESPONSE",
  Gemini: "GEMINI",
  OpenAICompletion: "OPENAI_COMPLETION",
  OpenAIResponse: "OPENAI_RESPONSE",
  OpenRouter: "OPENROUTER",
  XaiCompletion: "XAI_COMPLETION",
  XaiResponse: "XAI_RESPONSE",
} as const;

export type AIProviderAPI = (typeof AIProviderAPI)[keyof typeof AIProviderAPI];

/**
 * Whether the credentials of an AI provider were accepted.
 * @category AI
 */
export const AIProviderAuthStatus = {
  Invalid: "INVALID",
  Unverified: "UNVERIFIED",
  Valid: "VALID",
} as const;

export type AIProviderAuthStatus =
  (typeof AIProviderAuthStatus)[keyof typeof AIProviderAuthStatus];

/**
 * An AI provider configured on the instance. Credentials are never returned.
 * @category AI
 */
export type AIProvider = {
  id: ID;
  alias: string;
  kind: AIProviderKind;
  api: AIProviderAPI;
  url?: string;
  region?: string;
  authStatus: AIProviderAuthStatus;
  createdAt: Date;
  updatedAt: Date;
};

/**
 * How an AI provider authenticates.
 * @category AI
 */
export const AIProviderAuthKind = {
  ApiKey: "API_KEY",
  Aws: "AWS",
  AwsProfile: "AWS_PROFILE",
} as const;

export type AIProviderAuthKind =
  (typeof AIProviderAuthKind)[keyof typeof AIProviderAuthKind];

/**
 * API key of an AI provider.
 * @category AI
 */
export type AIProviderAPIKeyAuth = {
  kind: typeof AIProviderAuthKind.ApiKey;
  apiKey: string;
};

/**
 * AWS credentials and region of a Bedrock provider.
 * @category AI
 */
export type AIProviderAWSAuth =
  | {
      kind: typeof AIProviderAuthKind.Aws;
      region: string;
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken?: string;
    }
  | {
      kind: typeof AIProviderAuthKind.AwsProfile;
      region: string;
      /** Name of a profile in the AWS config of the machine running Caido */
      profile: string;
    };

/**
 * Credentials of an AI provider. Bedrock providers take AWS auth, every
 * other provider takes an API key.
 * @category AI
 */
export type AIProviderAuth = AIProviderAPIKeyAuth | AIProviderAWSAuth;

/**
 * @category AI
 */
export type AnthropicProviderDraft = {
  kind: typeof AIProviderKind.Anthropic;
  auth: AIProviderAPIKeyAuth;
  url?: string;
};

/**
 * @category AI
 */
export type BedrockProviderDraft = {
  kind: typeof AIProviderKind.Bedrock;
  auth: AIProviderAWSAuth;
  url?: string;
};

/**
 * Provider that serves one of the supported APIs from its own URL.
 * @category AI
 */
export type CustomProviderDraft = {
  kind: typeof AIProviderKind.Custom;
  api: Exclude<
    AIProviderAPI,
    typeof AIProviderAPI.Bedrock | typeof AIProviderAPI.ChatGPTResponse
  >;
  url: string;
  auth?: AIProviderAPIKeyAuth;
};

/**
 * @category AI
 */
export type GeminiProviderDraft = {
  kind: typeof AIProviderKind.Gemini;
  auth: AIProviderAPIKeyAuth;
  url?: string;
};

/**
 * @category AI
 */
export type OpenAIProviderDraft = {
  kind: typeof AIProviderKind.OpenAI;
  api:
    | typeof AIProviderAPI.OpenAICompletion
    | typeof AIProviderAPI.OpenAIResponse;
  auth: AIProviderAPIKeyAuth;
  url?: string;
};

/**
 * @category AI
 */
export type OpenRouterProviderDraft = {
  kind: typeof AIProviderKind.OpenRouter;
  auth: AIProviderAPIKeyAuth;
  url?: string;
};

/**
 * @category AI
 */
export type XaiProviderDraft = {
  kind: typeof AIProviderKind.Xai;
  api: typeof AIProviderAPI.XaiCompletion | typeof AIProviderAPI.XaiResponse;
  auth: AIProviderAPIKeyAuth;
  url?: string;
};

/**
 * Configuration and credentials of an AI provider, without its alias.
 * Caido checks the credentials with the provider before saving it.
 * @category AI
 */
export type AIProviderDraft =
  | AnthropicProviderDraft
  | BedrockProviderDraft
  | CustomProviderDraft
  | GeminiProviderDraft
  | OpenAIProviderDraft
  | OpenRouterProviderDraft
  | XaiProviderDraft;

/**
 * Options for creating an AI provider.
 * @category AI
 */
export type CreateAIProviderOptions = AIProviderDraft & {
  /** Unique name made of `a-z`, `0-9`, `-` and `_` */
  alias: string;
};

/**
 * Options for updating an AI provider. Fields left out keep their current value.
 * @category AI
 */
export type UpdateAIProviderOptions = {
  /** Unique name made of `a-z`, `0-9`, `-` and `_` */
  alias?: string;
  /** Bedrock providers take AWS auth, which also sets their region */
  auth?: AIProviderAuth;
  /** Only used by OpenAI, xAI and custom providers */
  api?: AIProviderAPI;
  url?: string;
};

/**
 * Where an AI model comes from.
 * @category AI
 */
export const AIModelSource = {
  Catalog: "CATALOG",
  Custom: "CUSTOM",
} as const;

export type AIModelSource = (typeof AIModelSource)[keyof typeof AIModelSource];

/**
 * Whether a model supports a capability.
 * @category AI
 */
export const AIModelCapabilitySupport = {
  Supported: "SUPPORTED",
  Unknown: "UNKNOWN",
  Unsupported: "UNSUPPORTED",
} as const;

export type AIModelCapabilitySupport =
  (typeof AIModelCapabilitySupport)[keyof typeof AIModelCapabilitySupport];

/**
 * Reasoning effort a model accepts.
 * @category AI
 */
export const AIReasoningEffort = {
  Minimal: "MINIMAL",
  Low: "LOW",
  Medium: "MEDIUM",
  High: "HIGH",
  XHigh: "XHIGH",
  Max: "MAX",
} as const;

export type AIReasoningEffort =
  (typeof AIReasoningEffort)[keyof typeof AIReasoningEffort];

/**
 * @category AI
 */
export type AIModelCapabilities = {
  compaction: AIModelCapabilitySupport;
  reasoning: AIModelCapabilitySupport;
  structuredOutput: AIModelCapabilitySupport;
  temperature: AIModelCapabilitySupport;
  toolCalling: AIModelCapabilitySupport;
};

/**
 * Token limits of a model.
 * @category AI
 */
export type AIModelLimits = {
  context?: number;
  output?: number;
};

type AIModelFields = {
  providerId: ID;
  name: string;
  displayName: string;
  capabilities: AIModelCapabilities;
  limits?: AIModelLimits;
  reasoningEfforts: AIReasoningEffort[];
};

/**
 * Model listed by the provider itself. It cannot be updated or deleted.
 * @category AI
 */
export type AICatalogModel = AIModelFields & {
  source: typeof AIModelSource.Catalog;
};

/**
 * Model added to a provider by a user.
 * @category AI
 */
export type AICustomModel = AIModelFields & {
  source: typeof AIModelSource.Custom;
  id: ID;
};

/**
 * @category AI
 */
export type AIModel = AICatalogModel | AICustomModel;

/**
 * Options for adding a custom model to a provider.
 * @category AI
 */
export type CreateAIModelOptions = {
  providerId: ID;
  /** Model name sent to the provider */
  name: string;
  displayName: string;
  capabilities: AIModelCapabilities;
  limits?: AIModelLimits;
  reasoningEfforts?: AIReasoningEffort[];
};

/**
 * Options for updating a custom model. Fields left out keep their current value.
 * @category AI
 */
export type UpdateAIModelOptions = {
  displayName?: string;
  capabilities?: AIModelCapabilities;
  limits?: AIModelLimits;
  reasoningEfforts?: AIReasoningEffort[];
};
