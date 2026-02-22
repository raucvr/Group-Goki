import type {
  AnyAgentTool,
  GroupGokiPluginApi,
  GroupGokiPluginToolFactory,
} from "../../src/plugins/types.js";
import { createLobsterTool } from "./src/lobster-tool.js";

export default function register(api: GroupGokiPluginApi) {
  api.registerTool(
    ((ctx) => {
      if (ctx.sandboxed) {
        return null;
      }
      return createLobsterTool(api) as AnyAgentTool;
    }) as GroupGokiPluginToolFactory,
    { optional: true },
  );
}
