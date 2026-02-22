import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resolvePluginConfig } from "../config.js";

describe("resolvePluginConfig", () => {
  let savedEnv: string | undefined;

  beforeEach(() => {
    savedEnv = process.env.SEC_USER_AGENT;
    delete process.env.SEC_USER_AGENT;
  });

  afterEach(() => {
    if (savedEnv !== undefined) {
      process.env.SEC_USER_AGENT = savedEnv;
    } else {
      delete process.env.SEC_USER_AGENT;
    }
  });

  it("returns valid config from raw input", () => {
    const cfg = resolvePluginConfig({ userAgent: "TestCo admin@test.com" });
    expect(cfg.userAgent).toBe("TestCo admin@test.com");
    expect(cfg.rateLimitRps).toBe(8);
  });

  it("throws when userAgent is missing and no env var", () => {
    expect(() => resolvePluginConfig(undefined)).toThrow("userAgent is required");
    expect(() => resolvePluginConfig({})).toThrow("userAgent is required");
  });

  it("falls back to SEC_USER_AGENT env var", () => {
    process.env.SEC_USER_AGENT = "EnvCo env@test.com";
    const cfg = resolvePluginConfig({});
    expect(cfg.userAgent).toBe("EnvCo env@test.com");
  });

  it("trims whitespace from userAgent", () => {
    const cfg = resolvePluginConfig({ userAgent: "  TestCo admin@test.com  " });
    expect(cfg.userAgent).toBe("TestCo admin@test.com");
  });

  it("rejects empty/whitespace-only userAgent", () => {
    expect(() => resolvePluginConfig({ userAgent: "   " })).toThrow("userAgent is required");
  });

  it("defaults rateLimitRps to 8", () => {
    const cfg = resolvePluginConfig({ userAgent: "TestCo admin@test.com" });
    expect(cfg.rateLimitRps).toBe(8);
  });

  it("clamps rateLimitRps to max 10", () => {
    const cfg = resolvePluginConfig({ userAgent: "TestCo admin@test.com", rateLimitRps: 20 });
    expect(cfg.rateLimitRps).toBe(10);
  });

  it("uses provided rateLimitRps when valid", () => {
    const cfg = resolvePluginConfig({ userAgent: "TestCo admin@test.com", rateLimitRps: 5 });
    expect(cfg.rateLimitRps).toBe(5);
  });

  it("ignores invalid rateLimitRps (zero, negative, non-number)", () => {
    const cfg1 = resolvePluginConfig({ userAgent: "TestCo admin@test.com", rateLimitRps: 0 });
    expect(cfg1.rateLimitRps).toBe(8);

    const cfg2 = resolvePluginConfig({ userAgent: "TestCo admin@test.com", rateLimitRps: -1 });
    expect(cfg2.rateLimitRps).toBe(8);

    const cfg3 = resolvePluginConfig({ userAgent: "TestCo admin@test.com", rateLimitRps: "fast" });
    expect(cfg3.rateLimitRps).toBe(8);
  });

  it("parses deliveryChannel and deliveryTo", () => {
    const cfg = resolvePluginConfig({
      userAgent: "TestCo admin@test.com",
      deliveryChannel: "telegram",
      deliveryTo: "123456",
    });
    expect(cfg.deliveryChannel).toBe("telegram");
    expect(cfg.deliveryTo).toBe("123456");
  });

  it("returns undefined for empty/missing delivery fields", () => {
    const cfg = resolvePluginConfig({ userAgent: "TestCo admin@test.com" });
    expect(cfg.deliveryChannel).toBeUndefined();
    expect(cfg.deliveryTo).toBeUndefined();

    const cfg2 = resolvePluginConfig({ userAgent: "TestCo admin@test.com", deliveryChannel: "" });
    expect(cfg2.deliveryChannel).toBeUndefined();
  });
});
