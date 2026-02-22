import { callGatewayTool } from "../../../src/agents/tools/gateway.js";
import type { GroupGokiPluginService, GroupGokiPluginServiceContext } from "../../../src/plugins/types.js";
import { loadWatchlist, saveWatchlist, updateEntry } from "./store.js";
import type { FilingWatchEntry, FilingWatchlist, WatchStatus } from "./types.js";
import { cronJobName } from "./utils.js";

const CHECK_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes
const PRE_FILING_INTERVAL_MS = 5 * 60 * 1000; // 5 min cron
const IMMINENT_INTERVAL_MS = 1 * 60 * 1000; // 1 min cron
const PRE_FILING_THRESHOLD_MS = 24 * 60 * 60 * 1000; // 24 hours
const IMMINENT_THRESHOLD_MS = 2 * 60 * 60 * 1000; // 2 hours

type DesiredAction = {
  action: "none" | "create" | "escalate" | "remove";
  intervalMs?: number;
  newStatus?: WatchStatus;
};

export function resolveDesiredState(entry: FilingWatchEntry, nowMs?: number): DesiredAction {
  if (!entry.lockedAt) {
    return { action: "none" };
  }

  if (entry.status === "analyzed") {
    return entry.cronJobId ? { action: "remove" } : { action: "none" };
  }

  const target = entry.expectedTime ?? entry.expectedDate;
  if (!target) return { action: "none" };

  const targetMs = new Date(target).getTime();
  if (Number.isNaN(targetMs)) return { action: "none" };

  const ttf = targetMs - (nowMs ?? Date.now());

  // Filing date has passed - keep imminent monitoring until agent marks as analyzed
  if (ttf <= 0) {
    if (!entry.cronJobId) {
      return { action: "create", intervalMs: IMMINENT_INTERVAL_MS, newStatus: "imminent" };
    }
    return { action: "none" };
  }

  // > 24h: no cron needed, standard heartbeat
  if (ttf > PRE_FILING_THRESHOLD_MS) {
    return entry.cronJobId ? { action: "remove", newStatus: "watching" } : { action: "none" };
  }

  // 2h - 24h: pre-filing mode (5 min)
  if (ttf > IMMINENT_THRESHOLD_MS) {
    if (!entry.cronJobId) {
      return { action: "create", intervalMs: PRE_FILING_INTERVAL_MS, newStatus: "pre-filing" };
    }
    return { action: "none" };
  }

  // < 2h: imminent mode (1 min)
  if (entry.cronJobId && entry.status === "imminent") {
    return { action: "none" };
  }
  if (entry.cronJobId) {
    return { action: "escalate", intervalMs: IMMINENT_INTERVAL_MS, newStatus: "imminent" };
  }
  return { action: "create", intervalMs: IMMINENT_INTERVAL_MS, newStatus: "imminent" };
}

async function createMonitorCronJob(
  ticker: string,
  intervalMs: number,
  logger?: GroupGokiPluginServiceContext["logger"],
): Promise<string | undefined> {
  try {
    const job = {
      name: cronJobName(ticker),
      schedule: { kind: "every", everyMs: intervalMs },
      sessionTarget: "main",
      payload: {
        kind: "systemEvent",
        text:
          `[SEC Filing Monitor] Check if ${ticker} has filed a new document. ` +
          `Use sec_filing action=company ticker=${ticker} to check. ` +
          "If a new filing is found, analyze it immediately with the 10-K MECE framework. " +
          `Then use heartbeat_control action=deescalate ticker=${ticker}.`,
      },
      enabled: true,
    };

    const result = await callGatewayTool("cron.add", { timeoutMs: 30_000 }, { job });
    const res = result as Record<string, unknown> | undefined;
    return res?.id ? String(res.id) : res?.jobId ? String(res.jobId) : undefined;
  } catch (err) {
    logger?.warn(`quant-sec: failed to create cron job for ${ticker}: ${err}`);
    return undefined;
  }
}

async function updateMonitorCronJob(
  jobId: string,
  intervalMs: number,
  logger?: GroupGokiPluginServiceContext["logger"],
): Promise<void> {
  try {
    await callGatewayTool("cron.update", { timeoutMs: 30_000 }, {
      jobId,
      patch: { schedule: { kind: "every", everyMs: intervalMs } },
    });
  } catch (err) {
    logger?.warn(`quant-sec: failed to update cron job ${jobId}: ${err}`);
  }
}

async function removeMonitorCronJob(
  jobId: string,
  logger?: GroupGokiPluginServiceContext["logger"],
): Promise<void> {
  try {
    await callGatewayTool("cron.remove", { timeoutMs: 30_000 }, { jobId });
  } catch (err) {
    logger?.warn(`quant-sec: failed to remove cron job ${jobId}: ${err}`);
  }
}

async function checkEscalation(stateDir: string, logger?: GroupGokiPluginServiceContext["logger"]): Promise<void> {
  let watchlist: FilingWatchlist;
  try {
    watchlist = await loadWatchlist(stateDir);
  } catch (err) {
    logger?.error(`quant-sec: failed to load watchlist: ${err}`);
    return;
  }

  let updated = false;

  for (const entry of watchlist.entries) {
    const desired = resolveDesiredState(entry);

    if (desired.action === "none") continue;

    const ticker = entry.ticker;

    if (desired.action === "create" && desired.intervalMs) {
      logger?.info(
        `quant-sec: creating monitoring cron for ${ticker} (interval: ${desired.intervalMs / 1000}s)`,
      );
      const jobId = await createMonitorCronJob(ticker, desired.intervalMs, logger);
      if (jobId) {
        watchlist = updateEntry(watchlist, ticker, {
          cronJobId: jobId,
          status: desired.newStatus ?? entry.status,
        });
        updated = true;
      }
    }

    if (desired.action === "escalate" && entry.cronJobId && desired.intervalMs) {
      logger?.info(`quant-sec: escalating ${ticker} to ${desired.intervalMs / 1000}s interval`);
      await updateMonitorCronJob(entry.cronJobId, desired.intervalMs, logger);
      watchlist = updateEntry(watchlist, ticker, {
        status: desired.newStatus ?? entry.status,
      });
      updated = true;
    }

    if (desired.action === "remove" && entry.cronJobId) {
      logger?.info(`quant-sec: removing monitoring cron for ${ticker}`);
      await removeMonitorCronJob(entry.cronJobId, logger);
      watchlist = updateEntry(watchlist, ticker, {
        cronJobId: undefined,
        status: desired.newStatus ?? entry.status,
      });
      updated = true;
    }
  }

  if (updated) {
    try {
      await saveWatchlist(stateDir, watchlist);
    } catch (err) {
      logger?.error(`quant-sec: failed to save watchlist: ${err}`);
    }
  }
}

export function createFilingMonitorService(): GroupGokiPluginService {
  let timer: ReturnType<typeof setInterval> | undefined;

  return {
    id: "quant-sec-monitor",

    start: async (ctx: GroupGokiPluginServiceContext) => {
      const stateDir = ctx.stateDir;
      const logger = ctx.logger;

      logger.info("quant-sec: filing monitor service started");

      // Initial check
      await checkEscalation(stateDir, logger);

      // Periodic check
      timer = setInterval(() => {
        checkEscalation(stateDir, logger).catch((err) => {
          logger.error(`quant-sec: escalation check failed: ${err}`);
        });
      }, CHECK_INTERVAL_MS);
    },

    stop: async (ctx: GroupGokiPluginServiceContext) => {
      if (timer) {
        clearInterval(timer);
        timer = undefined;
      }
      ctx.logger.info("quant-sec: filing monitor service stopped");
    },
  };
}
