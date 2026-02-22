import type { QuantSecPluginConfig } from "./types.js";

const DEFAULT_RATE_LIMIT_RPS = 8;

export function resolvePluginConfig(
  raw: Record<string, unknown> | undefined,
): QuantSecPluginConfig {
  const userAgent =
    typeof raw?.userAgent === "string" && raw.userAgent.trim()
      ? raw.userAgent.trim()
      : (process.env.SEC_USER_AGENT ?? "");

  if (!userAgent) {
    throw new Error(
      "quant-sec: userAgent is required. Set plugins.quant-sec.userAgent or SEC_USER_AGENT env var. " +
        'Format: "CompanyName admin@company.com"',
    );
  }

  const rateLimitRps =
    typeof raw?.rateLimitRps === "number" && raw.rateLimitRps > 0
      ? Math.min(raw.rateLimitRps, 10)
      : DEFAULT_RATE_LIMIT_RPS;

  const deliveryChannel =
    typeof raw?.deliveryChannel === "string" ? raw.deliveryChannel.trim() || undefined : undefined;

  const deliveryTo =
    typeof raw?.deliveryTo === "string" ? raw.deliveryTo.trim() || undefined : undefined;

  return { userAgent, rateLimitRps, deliveryChannel, deliveryTo };
}
