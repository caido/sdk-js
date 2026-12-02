import { mapToInstanceSettings } from "@/convert/instanceSettings.js";
import type {
  GraphQLClient,
  SetInstanceSettingsInput as GraphQLSetInstanceSettingsInput,
} from "@/graphql/index.js";
import {
  InstanceSettingsDocument,
  SetInstanceSettingsDocument,
} from "@/graphql/index.js";
import type {
  InstanceSettings,
  SetAISettingsInput,
  SetAnalyticsSettingsInput,
  SetInstanceSettingsInput,
  SetOnboardingSettingsInput,
} from "@/types/index.js";

const AI_SETTINGS_REMOVED =
  "AI settings were removed from instance settings in Caido 0.59.0, use client.ai.provider instead";

/**
 * SDK for instance settings.
 */
export class InstanceSettingsSDK {
  constructor(private readonly graphql: GraphQLClient) {}

  /**
   * Get current instance settings.
   */
  async get(): Promise<InstanceSettings> {
    const result = await this.graphql.query(InstanceSettingsDocument);
    return mapToInstanceSettings(result.instanceSettings);
  }

  /**
   * Set an instance setting group.
   */
  async set(input: SetInstanceSettingsInput): Promise<InstanceSettings> {
    if ("ai" in input && input.ai !== undefined) {
      throw new Error(AI_SETTINGS_REMOVED);
    }

    if ("analytics" in input && input.analytics !== undefined) {
      return this.setRaw({
        analytics: input.analytics,
      });
    }

    if ("onboarding" in input && input.onboarding !== undefined) {
      return this.setRaw({
        onboarding: input.onboarding,
      });
    }

    throw new Error("Invalid instance settings input");
  }

  /**
   * @deprecated Removed in Caido 0.59.0, always throws. Use `client.ai.provider` instead.
   */
  async setAI(_input: SetAISettingsInput): Promise<InstanceSettings> {
    throw new Error(AI_SETTINGS_REMOVED);
  }

  /**
   * Set analytics settings.
   */
  async setAnalytics(
    input: SetAnalyticsSettingsInput,
  ): Promise<InstanceSettings> {
    return this.set({ analytics: input });
  }

  /**
   * Set onboarding settings.
   */
  async setOnboarding(
    input: SetOnboardingSettingsInput,
  ): Promise<InstanceSettings> {
    return this.set({ onboarding: input });
  }

  private async setRaw(
    input: GraphQLSetInstanceSettingsInput,
  ): Promise<InstanceSettings> {
    const result = await this.graphql.mutation(SetInstanceSettingsDocument, {
      input,
    });

    return mapToInstanceSettings(result.setInstanceSettings.settings);
  }
}
