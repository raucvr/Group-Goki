import type { GroupGokiPluginApi } from "groupgoki/plugin-sdk";
import { emptyPluginConfigSchema } from "groupgoki/plugin-sdk";
import { createDiagnosticsOtelService } from "./src/service.js";

const plugin = {
  id: "diagnostics-otel",
  name: "Diagnostics OpenTelemetry",
  description: "Export diagnostics events to OpenTelemetry",
  configSchema: emptyPluginConfigSchema(),
  register(api: GroupGokiPluginApi) {
    api.registerService(createDiagnosticsOtelService());
  },
};

export default plugin;
