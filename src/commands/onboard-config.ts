import type { GroupGokiConfig } from "../config/config.js";

export function applyOnboardingLocalWorkspaceConfig(
  baseConfig: GroupGokiConfig,
  workspaceDir: string,
): GroupGokiConfig {
  return {
    ...baseConfig,
    agents: {
      ...baseConfig.agents,
      defaults: {
        ...baseConfig.agents?.defaults,
        workspace: workspaceDir,
      },
    },
    gateway: {
      ...baseConfig.gateway,
      mode: "local",
    },
  };
}
