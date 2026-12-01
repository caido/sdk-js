import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { InstanceSettings } from "@/types/index.js";

describe("Instance", () => {
  let original: InstanceSettings;

  beforeEach(async () => {
    original = await caido.instance.settings.get();
  });

  afterEach(async () => {
    await caido.instance.settings.setAnalytics({
      enabled: original.analytics.local,
    });
    await caido.instance.settings.setOnboarding({
      analytic: original.onboarding.analytic,
    });
  });

  // `enabled` is `local && cloud`, so only `local` reflects this write.
  it("should read and update instance settings", async () => {
    expect(original.analytics.local).toBeTypeOf("boolean");
    expect(original.onboarding.analytic).toBeTypeOf("boolean");

    const nextAnalytics = !original.analytics.local;
    const nextOnboarding = !original.onboarding.analytic;

    const analyticsUpdated = await caido.instance.settings.setAnalytics({
      enabled: nextAnalytics,
    });
    expect(analyticsUpdated.analytics.local).toBe(nextAnalytics);

    const onboardingUpdated = await caido.instance.settings.setOnboarding({
      analytic: nextOnboarding,
    });
    expect(onboardingUpdated.onboarding.analytic).toBe(nextOnboarding);
  });

  it("should throw when setting AI settings", async () => {
    await expect(
      caido.instance.settings.setAI({ openai: "sdk-test-key" }),
    ).rejects.toThrow("AI settings were removed");
  });
});
