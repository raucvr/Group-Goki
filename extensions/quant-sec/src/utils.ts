import { STATE_DIR } from "../../../src/config/paths.js";

export const CRON_JOB_PREFIX = "quant-sec:monitor:";

export function cronJobName(ticker: string): string {
  return `${CRON_JOB_PREFIX}${ticker.toUpperCase()}`;
}

/**
 * Returns the canonical state directory for quant-sec persistence.
 * Uses STATE_DIR to match the service context's stateDir, ensuring
 * tools and the filing monitor service read/write the same watchlist.
 */
export function resolveStateDir(): string {
  return STATE_DIR;
}
