import type { GroupGokiConfig } from "./config.js";

export function ensurePluginAllowlisted(cfg: GroupGokiConfig, pluginId: string): GroupGokiConfig {
  const allow = cfg.plugins?.allow;
  if (!Array.isArray(allow) || allow.includes(pluginId)) {
    return cfg;
  }
  return {
    ...cfg,
    plugins: {
      ...cfg.plugins,
      allow: [...allow, pluginId],
    },
  };
}
