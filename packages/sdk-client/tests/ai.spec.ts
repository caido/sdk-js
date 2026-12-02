import { describe, expect, it } from "vitest";

import { AIUserError } from "@/errors/index.js";
import {
  AIModelCapabilitySupport,
  AIModelSource,
  AIProviderAPI,
  AIProviderKind,
} from "@/types/index.js";

const unreachableUrl = "http://127.0.0.1:1/v1";

describe("AI", () => {
  it("should create, update, test and delete a provider", async () => {
    const created = await caido.ai.provider.create({
      kind: AIProviderKind.Custom,
      alias: "sdk-test-provider",
      api: AIProviderAPI.OpenAICompletion,
      url: unreachableUrl,
      apiKey: "sdk-test-key",
    });
    expect(created).toMatchObject({
      alias: "sdk-test-provider",
      kind: AIProviderKind.Custom,
      api: AIProviderAPI.OpenAICompletion,
      url: unreachableUrl,
    });
    await expect(caido.ai.provider.get(created.id)).resolves.toEqual(created);

    const moved = await caido.ai.provider.update(created.id, {
      url: "http://127.0.0.1:2/v1",
    });
    expect(moved).toMatchObject({
      api: AIProviderAPI.OpenAICompletion,
      url: "http://127.0.0.1:2/v1",
    });

    const renamed = await caido.ai.provider.update(created.id, {
      alias: "sdk-test-provider-renamed",
    });
    expect(renamed).toMatchObject({
      alias: "sdk-test-provider-renamed",
      url: "http://127.0.0.1:2/v1",
    });

    await expect(caido.ai.provider.test(created.id)).rejects.toThrow(
      AIUserError,
    );

    await caido.ai.provider.delete(created.id);
    await expect(caido.ai.provider.get(created.id)).resolves.toBeUndefined();
  });

  it("should create, update and delete a custom model", async () => {
    const provider = await caido.ai.provider.create({
      kind: AIProviderKind.Custom,
      alias: "sdk-test-model-provider",
      api: AIProviderAPI.OpenAIResponse,
      url: unreachableUrl,
    });

    const model = await caido.ai.model.create({
      providerId: provider.id,
      name: "sdk-test-model",
      displayName: "SDK Test Model",
      capabilities: {
        compaction: AIModelCapabilitySupport.Unknown,
        reasoning: AIModelCapabilitySupport.Supported,
        structuredOutput: AIModelCapabilitySupport.Unknown,
        temperature: AIModelCapabilitySupport.Unknown,
        toolCalling: AIModelCapabilitySupport.Supported,
      },
      limits: { context: 1000 },
    });
    expect(model).toMatchObject({
      source: AIModelSource.Custom,
      providerId: provider.id,
      limits: { context: 1000 },
    });
    await expect(
      caido.ai.model.list({ providerId: provider.id }),
    ).resolves.toEqual([model]);

    const updated = await caido.ai.model.update(model.id, {
      displayName: "SDK Test Model 2",
    });
    expect(updated).toMatchObject({
      displayName: "SDK Test Model 2",
      capabilities: model.capabilities,
      limits: { context: 1000 },
    });
    await expect(caido.ai.model.get(model.id)).resolves.toEqual(updated);

    await caido.ai.model.delete(model.id);
    await expect(caido.ai.model.get(model.id)).resolves.toBeUndefined();

    await caido.ai.provider.delete(provider.id);
  });
});
