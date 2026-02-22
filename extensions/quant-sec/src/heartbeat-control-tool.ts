import { Type } from "@sinclair/typebox";
import { stringEnum } from "../../../src/agents/schema/typebox.js";
import {
  type AnyAgentTool,
  ToolInputError,
  jsonResult,
  readNumberParam,
  readStringParam,
} from "../../../src/agents/tools/common.js";
import {
  callGatewayTool,
  readGatewayCallOptions,
  type GatewayCallOptions,
} from "../../../src/agents/tools/gateway.js";
import { createSubsystemLogger } from "../../../src/logging/subsystem.js";
import type { GroupGokiPluginToolContext } from "../../../src/plugins/types.js";
import { getEntry, loadWatchlist, saveWatchlist, updateEntry } from "./store.js";
import { CRON_JOB_PREFIX, cronJobName, resolveStateDir } from "./utils.js";

const log = createSubsystemLogger("quant-sec:heartbeat");

const HB_ACTIONS = ["activate", "escalate", "deescalate", "status"] as const;

const HeartbeatControlToolSchema = Type.Object({
  action: stringEnum(HB_ACTIONS, {
    description:
      "activate: Start monitoring cron (5min interval). " +
      "escalate: Shorten interval to 1min. " +
      "deescalate: Remove monitoring cron. " +
      "status: Show active monitoring cron jobs.",
  }),
  ticker: Type.Optional(Type.String({ description: "Stock ticker symbol" })),
  intervalMinutes: Type.Optional(
    Type.Number({
      description: "Custom interval in minutes (default: 5 for activate, 1 for escalate)",
      minimum: 1,
      maximum: 60,
    }),
  ),
});

export function createHeartbeatControlTool(_ctx: GroupGokiPluginToolContext): AnyAgentTool {
  const stateDir = resolveStateDir();

  return {
    name: "heartbeat_control",
    label: "Heartbeat Control",
    ownerOnly: true,
    description:
      "Control SEC filing monitoring frequency by managing cron jobs. " +
      "activate: Start a recurring cron job to check SEC EDGAR (default 5min). " +
      "escalate: Shorten the check interval (default 1min) for imminent filings. " +
      "deescalate: Remove the monitoring cron job and reset to normal heartbeat. " +
      "status: List all active quant-sec monitoring jobs.",
    parameters: HeartbeatControlToolSchema,
    execute: async (_toolCallId, args) => {
      const params = args as Record<string, unknown>;
      const action = readStringParam(params, "action", { required: true });
      const gatewayOpts: GatewayCallOptions = {
        ...readGatewayCallOptions(params),
        timeoutMs: 60_000,
      };

      switch (action) {
        case "activate": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const intervalMinutes = readNumberParam(params, "intervalMinutes") ?? 5;
          const everyMs = intervalMinutes * 60 * 1000;
          const jobName = cronJobName(ticker);

          const job = {
            name: jobName,
            schedule: { kind: "every", everyMs },
            sessionTarget: "main",
            payload: {
              kind: "systemEvent",
              text:
                `[SEC Filing Monitor] Check if ${ticker.toUpperCase()} has filed a new document on SEC EDGAR. ` +
                `Use sec_filing action=company ticker=${ticker.toUpperCase()} to check for new filings. ` +
                "If a new filing is found, immediately fetch and analyze it using the 10-K MECE framework. " +
                `After analysis, use heartbeat_control action=deescalate ticker=${ticker.toUpperCase()} to stop monitoring.`,
            },
            enabled: true,
          };

          const result = await callGatewayTool("cron.add", gatewayOpts, { job });
          const jobId = (result as Record<string, unknown>)?.id ?? (result as Record<string, unknown>)?.jobId;

          // Update watchlist with cron job ID
          try {
            let watchlist = await loadWatchlist(stateDir);
            const entry = getEntry(watchlist, ticker);
            if (entry) {
              watchlist = updateEntry(watchlist, ticker, {
                cronJobId: String(jobId ?? ""),
                status: "pre-filing",
              });
              await saveWatchlist(stateDir, watchlist);
            }
          } catch (err) {
            log.warn(`watchlist update failed for ${ticker}: ${err}`);
          }

          return jsonResult({
            action: "activate",
            ticker: ticker.toUpperCase(),
            intervalMinutes,
            jobName,
            jobId,
            message: `Started SEC monitoring for ${ticker.toUpperCase()} every ${intervalMinutes} minutes`,
          });
        }

        case "escalate": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const intervalMinutes = readNumberParam(params, "intervalMinutes") ?? 1;
          const everyMs = intervalMinutes * 60 * 1000;

          // Find existing job
          const watchlist = await loadWatchlist(stateDir);
          const entry = getEntry(watchlist, ticker);
          const jobId = entry?.cronJobId;

          if (!jobId) {
            throw new ToolInputError(
              `No active monitoring cron for ${ticker}. Use activate first.`,
            );
          }

          const patch = {
            schedule: { kind: "every", everyMs },
          };

          await callGatewayTool("cron.update", gatewayOpts, { jobId, patch });

          // Update watchlist status
          try {
            let wl = await loadWatchlist(stateDir);
            wl = updateEntry(wl, ticker, { status: "imminent" });
            await saveWatchlist(stateDir, wl);
          } catch (err) {
            log.warn(`watchlist update failed for ${ticker}: ${err}`);
          }

          return jsonResult({
            action: "escalate",
            ticker: ticker.toUpperCase(),
            intervalMinutes,
            jobId,
            message: `Escalated ${ticker.toUpperCase()} monitoring to every ${intervalMinutes} minute(s)`,
          });
        }

        case "deescalate": {
          const ticker = readStringParam(params, "ticker", { required: true });

          const watchlist = await loadWatchlist(stateDir);
          const entry = getEntry(watchlist, ticker);
          const jobId = entry?.cronJobId;

          if (jobId) {
            try {
              await callGatewayTool("cron.remove", gatewayOpts, { jobId });
            } catch (err) {
              log.warn(`cron job removal failed for ${ticker} (${jobId}): ${err}`);
            }
          }

          // Update watchlist
          try {
            let wl = await loadWatchlist(stateDir);
            wl = updateEntry(wl, ticker, {
              cronJobId: undefined,
              status: entry?.status === "filed" ? "analyzed" : "watching",
            });
            await saveWatchlist(stateDir, wl);
          } catch (err) {
            log.warn(`watchlist update failed for ${ticker}: ${err}`);
          }

          return jsonResult({
            action: "deescalate",
            ticker: ticker.toUpperCase(),
            message: `Stopped SEC monitoring cron for ${ticker.toUpperCase()}. Reverted to standard heartbeat.`,
          });
        }

        case "status": {
          const listResult = await callGatewayTool<{ jobs?: Array<Record<string, unknown>> }>(
            "cron.list",
            gatewayOpts,
            { includeDisabled: true },
          );

          const allJobs = listResult?.jobs ?? [];
          const monitorJobs = allJobs.filter((job) => {
            const name = typeof job.name === "string" ? job.name : "";
            return name.startsWith(CRON_JOB_PREFIX);
          });

          return jsonResult({
            action: "status",
            activeMonitors: monitorJobs.length,
            jobs: monitorJobs.map((job) => ({
              name: job.name,
              id: job.id,
              enabled: job.enabled,
              schedule: job.schedule,
              state: job.state,
            })),
          });
        }

        default:
          throw new ToolInputError(
            `Unknown action: ${action}. Use: ${HB_ACTIONS.join(", ")}`,
          );
      }
    },
  };
}
