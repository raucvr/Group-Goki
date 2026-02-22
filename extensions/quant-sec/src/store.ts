import path from "node:path";
import {
  readJsonFileWithFallback,
  writeJsonFileAtomically,
} from "../../../src/plugin-sdk/json-store.js";
import type { FilingWatchEntry, FilingWatchlist } from "./types.js";

const STORE_DIR = "quant-sec";
const WATCHLIST_FILE = "watchlist.json";

function emptyWatchlist(): FilingWatchlist {
  return { version: 1, entries: [], updatedAt: new Date().toISOString() };
}

function watchlistPath(stateDir: string): string {
  return path.join(stateDir, STORE_DIR, WATCHLIST_FILE);
}

export async function loadWatchlist(stateDir: string): Promise<FilingWatchlist> {
  const filePath = watchlistPath(stateDir);
  const { value } = await readJsonFileWithFallback<FilingWatchlist>(filePath, emptyWatchlist());
  return value;
}

export async function saveWatchlist(
  stateDir: string,
  watchlist: FilingWatchlist,
): Promise<void> {
  const filePath = watchlistPath(stateDir);
  await writeJsonFileAtomically(filePath, watchlist);
}

export function addEntry(
  watchlist: FilingWatchlist,
  entry: FilingWatchEntry,
): FilingWatchlist {
  const existing = watchlist.entries.find(
    (e) => e.ticker.toUpperCase() === entry.ticker.toUpperCase(),
  );
  if (existing) {
    throw new Error(`Ticker ${entry.ticker} is already on the watchlist`);
  }
  return {
    ...watchlist,
    entries: [...watchlist.entries, entry],
    updatedAt: new Date().toISOString(),
  };
}

export function removeEntry(
  watchlist: FilingWatchlist,
  ticker: string,
): FilingWatchlist {
  const upperTicker = ticker.toUpperCase();
  return {
    ...watchlist,
    entries: watchlist.entries.filter((e) => e.ticker.toUpperCase() !== upperTicker),
    updatedAt: new Date().toISOString(),
  };
}

export function updateEntry(
  watchlist: FilingWatchlist,
  ticker: string,
  patch: Partial<FilingWatchEntry>,
): FilingWatchlist {
  const upperTicker = ticker.toUpperCase();
  const found = watchlist.entries.some((e) => e.ticker.toUpperCase() === upperTicker);
  if (!found) {
    throw new Error(`Ticker ${ticker} not found on watchlist`);
  }
  return {
    ...watchlist,
    entries: watchlist.entries.map((e) =>
      e.ticker.toUpperCase() === upperTicker ? { ...e, ...patch } : e,
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function getEntry(
  watchlist: FilingWatchlist,
  ticker: string,
): FilingWatchEntry | undefined {
  const upperTicker = ticker.toUpperCase();
  return watchlist.entries.find((e) => e.ticker.toUpperCase() === upperTicker);
}
