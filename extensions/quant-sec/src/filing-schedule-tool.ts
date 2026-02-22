import { Type } from "@sinclair/typebox";
import { stringEnum, optionalStringEnum } from "../../../src/agents/schema/typebox.js";
import {
  type AnyAgentTool,
  ToolInputError,
  jsonResult,
  readStringParam,
} from "../../../src/agents/tools/common.js";
import type { GroupGokiPluginToolContext } from "../../../src/plugins/types.js";
import { resolvePluginConfig } from "./config.js";
import { SecEdgarClient } from "./sec-edgar-client.js";
import { addEntry, getEntry, loadWatchlist, removeEntry, saveWatchlist, updateEntry } from "./store.js";
import type { FilingType, FilingWatchEntry } from "./types.js";
import { resolveStateDir } from "./utils.js";

const SCHEDULE_ACTIONS = ["list", "add", "remove", "update", "lock", "status"] as const;
const FILING_TYPES: readonly FilingType[] = ["10-K", "10-Q", "8-K"] as const;

const FilingScheduleToolSchema = Type.Object({
  action: stringEnum(SCHEDULE_ACTIONS, {
    description:
      "list: Show watchlist. add: Add company. remove: Remove company. " +
      "update: Update expected date. lock: Lock release time (starts escalation). " +
      "status: Show monitoring state for a ticker.",
  }),
  ticker: Type.Optional(Type.String({ description: "Stock ticker symbol (e.g. AAPL)" })),
  cik: Type.Optional(Type.String({ description: "SEC CIK number" })),
  companyName: Type.Optional(Type.String({ description: "Company name" })),
  filingType: optionalStringEnum(FILING_TYPES, {
    description: 'Filing type to watch (default: "10-K")',
  }),
  expectedDate: Type.Optional(
    Type.String({ description: "Expected filing date (YYYY-MM-DD)" }),
  ),
  expectedTime: Type.Optional(
    Type.String({ description: "Expected filing datetime (ISO 8601, e.g. 2025-10-30T16:00:00-04:00)" }),
  ),
});

function isValidFilingType(value: string): value is FilingType {
  return (FILING_TYPES as readonly string[]).includes(value);
}

function timeUntilFiling(entry: FilingWatchEntry): string {
  const target = entry.expectedTime ?? entry.expectedDate;
  if (!target) return "unknown";

  const targetMs = new Date(target).getTime();
  const nowMs = Date.now();
  const diffMs = targetMs - nowMs;

  if (diffMs <= 0) return "overdue";

  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));

  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    return `${days}d ${hours % 24}h`;
  }
  return `${hours}h ${minutes}m`;
}

export function createFilingScheduleTool(
  _ctx: GroupGokiPluginToolContext,
  pluginConfig?: Record<string, unknown>,
): AnyAgentTool {
  const stateDir = resolveStateDir();

  return {
    name: "filing_schedule",
    label: "Filing Schedule",
    description:
      "Manage SEC filing watchlist. Track expected filing dates for companies, " +
      "lock release times to trigger monitoring escalation. " +
      "Actions: list, add, remove, update, lock, status.",
    parameters: FilingScheduleToolSchema,
    execute: async (_toolCallId, args) => {
      const params = args as Record<string, unknown>;
      const action = readStringParam(params, "action", { required: true });

      switch (action) {
        case "list": {
          const watchlist = await loadWatchlist(stateDir);
          return jsonResult({
            action: "list",
            count: watchlist.entries.length,
            entries: watchlist.entries.map((e) => ({
              ...e,
              timeUntilFiling: timeUntilFiling(e),
            })),
          });
        }

        case "add": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const rawFilingType = readStringParam(params, "filingType") ?? "10-K";
          if (!isValidFilingType(rawFilingType)) {
            throw new ToolInputError(
              `Invalid filingType: ${rawFilingType}. Use: ${FILING_TYPES.join(", ")}`,
            );
          }
          const filingType: FilingType = rawFilingType;
          const expectedDate = readStringParam(params, "expectedDate");
          const expectedTime = readStringParam(params, "expectedTime");
          let cik = readStringParam(params, "cik");
          let companyName = readStringParam(params, "companyName");

          if (!cik) {
            const cfg = resolvePluginConfig(pluginConfig);
            const client = new SecEdgarClient({
              userAgent: cfg.userAgent,
              rateLimitRps: cfg.rateLimitRps,
            });
            const resolved = await client.resolveTickerToCik(ticker);
            if (!resolved) {
              throw new ToolInputError(
                `Could not resolve ticker ${ticker} to CIK. Provide cik manually.`,
              );
            }
            cik = resolved.cik;
            companyName = companyName ?? resolved.name;
          }

          const entry: FilingWatchEntry = {
            cik,
            ticker: ticker.toUpperCase(),
            companyName: companyName ?? ticker.toUpperCase(),
            filingType,
            expectedDate,
            expectedTime,
            status: "watching",
            lastCheckedAt: undefined,
            lastFilingAccession: undefined,
            cronJobId: undefined,
            lockedAt: undefined,
          };

          let watchlist = await loadWatchlist(stateDir);
          watchlist = addEntry(watchlist, entry);
          await saveWatchlist(stateDir, watchlist);

          return jsonResult({
            action: "add",
            entry: { ...entry, timeUntilFiling: timeUntilFiling(entry) },
            message: `Added ${ticker} (${companyName}) to watchlist for ${filingType} filing`,
          });
        }

        case "remove": {
          const ticker = readStringParam(params, "ticker", { required: true });
          let watchlist = await loadWatchlist(stateDir);
          watchlist = removeEntry(watchlist, ticker);
          await saveWatchlist(stateDir, watchlist);

          return jsonResult({
            action: "remove",
            ticker: ticker.toUpperCase(),
            message: `Removed ${ticker} from watchlist`,
          });
        }

        case "update": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const expectedDate = readStringParam(params, "expectedDate");
          const expectedTime = readStringParam(params, "expectedTime");

          const patch: Partial<FilingWatchEntry> = {};
          if (expectedDate) patch.expectedDate = expectedDate;
          if (expectedTime) patch.expectedTime = expectedTime;

          let watchlist = await loadWatchlist(stateDir);
          watchlist = updateEntry(watchlist, ticker, patch);
          await saveWatchlist(stateDir, watchlist);

          const updated = getEntry(watchlist, ticker);
          return jsonResult({
            action: "update",
            entry: updated ? { ...updated, timeUntilFiling: timeUntilFiling(updated) } : null,
            message: `Updated expected filing date for ${ticker}`,
          });
        }

        case "lock": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const expectedTime = readStringParam(params, "expectedTime");
          const expectedDate = readStringParam(params, "expectedDate");

          let watchlist = await loadWatchlist(stateDir);
          const existing = getEntry(watchlist, ticker);
          if (!existing) {
            throw new ToolInputError(`Ticker ${ticker} not on watchlist. Add it first.`);
          }

          const lockTime = expectedTime ?? expectedDate ?? existing.expectedTime ?? existing.expectedDate;
          if (!lockTime) {
            throw new ToolInputError(
              "No expected filing time available. Provide expectedTime or expectedDate.",
            );
          }

          watchlist = updateEntry(watchlist, ticker, {
            expectedTime: expectedTime ?? existing.expectedTime,
            expectedDate: expectedDate ?? existing.expectedDate,
            lockedAt: new Date().toISOString(),
            status: "pre-filing",
          });
          await saveWatchlist(stateDir, watchlist);

          const locked = getEntry(watchlist, ticker);
          return jsonResult({
            action: "lock",
            entry: locked ? { ...locked, timeUntilFiling: timeUntilFiling(locked) } : null,
            message:
              `Locked filing time for ${ticker}. ` +
              "The filing monitor service will auto-escalate heartbeat frequency as the date approaches. " +
              "Use heartbeat_control to manually adjust if needed.",
          });
        }

        case "status": {
          const ticker = readStringParam(params, "ticker", { required: true });
          const watchlist = await loadWatchlist(stateDir);
          const entry = getEntry(watchlist, ticker);

          if (!entry) {
            return jsonResult({
              action: "status",
              ticker: ticker.toUpperCase(),
              found: false,
              message: `${ticker} is not on the watchlist`,
            });
          }

          return jsonResult({
            action: "status",
            found: true,
            entry: { ...entry, timeUntilFiling: timeUntilFiling(entry) },
          });
        }

        default:
          throw new ToolInputError(
            `Unknown action: ${action}. Use: ${SCHEDULE_ACTIONS.join(", ")}`,
          );
      }
    },
  };
}
