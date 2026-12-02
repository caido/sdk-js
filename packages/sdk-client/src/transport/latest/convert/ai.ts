import type {
  AIModelFullFragment,
  AIProviderFullFragment,
} from "@/graphql/index.js";
import {
  type AIModel,
  type AIModelLimits,
  AIModelSource,
  type AIProvider,
} from "@/types/index.js";
import { isAbsent, isPresent } from "@/utils/optional.js";

export const mapToAIProvider = (node: AIProviderFullFragment): AIProvider => {
  return {
    id: node.id,
    alias: node.alias,
    kind: node.kind,
    api: node.api,
    url: node.url ?? undefined,
    region: node.region ?? undefined,
    authStatus: node.authStatus,
    createdAt: new Date(node.createdAt),
    updatedAt: new Date(node.updatedAt),
  };
};

export const mapToAIModel = (node: AIModelFullFragment): AIModel => {
  const fields = {
    providerId: node.providerId,
    name: node.name,
    displayName: node.displayName,
    capabilities: node.capabilities,
    limits: mapToAIModelLimits(node.limits),
    reasoningEfforts: node.reasoningEfforts ?? [],
  };

  if (node.source === AIModelSource.Custom && isPresent(node.id)) {
    return { ...fields, source: AIModelSource.Custom, id: node.id };
  }
  return { ...fields, source: AIModelSource.Catalog };
};

const mapToAIModelLimits = (
  limits: AIModelFullFragment["limits"],
): AIModelLimits | undefined => {
  if (isAbsent(limits)) {
    return undefined;
  }
  return {
    context: limits.context ?? undefined,
    output: limits.output ?? undefined,
  };
};
