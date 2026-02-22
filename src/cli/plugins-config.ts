import type { GroupGokiConfig } from "../config/config.js";

export function setPluginEnabledInConfig(
  config: GroupGokiConfig,
  pluginId: string,
  enabled: boolean,
): GroupGokiConfig {
  return {
    ...config,
    plugins: {
      ...config.plugins,
      entries: {
        ...config.plugins?.entries,
        [pluginId]: {
          ...(config.plugins?.entries?.[pluginId] as object | undefined),
          enabled,
        },
      },
    },
  };
}
