import type { GroupGokiPluginApi } from "../../src/plugins/types.js";
import { createSecTool } from "./src/sec-tool.js";
import { createFilingScheduleTool } from "./src/filing-schedule-tool.js";
import { createHeartbeatControlTool } from "./src/heartbeat-control-tool.js";
import { createFilingMonitorService } from "./src/filing-monitor-service.js";

export default function register(api: GroupGokiPluginApi) {
  const pluginConfig = api.pluginConfig;

  api.registerTool(
    (ctx) => createSecTool(ctx, pluginConfig),
    { optional: true },
  );
  api.registerTool(
    (ctx) => createFilingScheduleTool(ctx, pluginConfig),
    { optional: true },
  );
  api.registerTool(
    (ctx) => createHeartbeatControlTool(ctx),
    { optional: true },
  );
  api.registerService(createFilingMonitorService());
}
