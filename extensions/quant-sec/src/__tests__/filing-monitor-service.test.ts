import { describe, expect, it } from "vitest";
import type { FilingWatchEntry } from "../types.js";
import { resolveDesiredState } from "../filing-monitor-service.js";

function makeEntry(overrides: Partial<FilingWatchEntry> = {}): FilingWatchEntry {
  return {
    cik: "0000320193",
    ticker: "AAPL",
    companyName: "Apple Inc.",
    filingType: "10-K",
    status: "watching",
    ...overrides,
  };
}

const PRE_FILING_INTERVAL_MS = 5 * 60 * 1000;
const IMMINENT_INTERVAL_MS = 1 * 60 * 1000;

describe("filing-monitor escalation logic", () => {
  const NOW = new Date("2025-10-28T12:00:00Z").getTime();

  describe("unlocked entries", () => {
    it("takes no action for unlocked entries", () => {
      const entry = makeEntry({ expectedDate: "2025-10-30" });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });
  });

  describe("analyzed entries", () => {
    it("removes cron for analyzed entries with active cron", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        status: "analyzed",
        cronJobId: "job-123",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "remove" });
    });

    it("takes no action for analyzed entries without cron", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        status: "analyzed",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });
  });

  describe("> 24h to filing", () => {
    it("takes no action without cron", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedDate: "2025-11-01", // 4 days out
        status: "watching",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });

    it("removes cron if active (premature)", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedDate: "2025-11-01",
        status: "pre-filing",
        cronJobId: "job-123",
      });
      const result = resolveDesiredState(entry, NOW);
      expect(result.action).toBe("remove");
      expect(result.newStatus).toBe("watching");
    });
  });

  describe("2h - 24h to filing (pre-filing)", () => {
    it("creates 5min cron if no cron exists", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-29T00:00:00Z", // ~12h out
        status: "watching",
      });
      const result = resolveDesiredState(entry, NOW);
      expect(result.action).toBe("create");
      expect(result.intervalMs).toBe(PRE_FILING_INTERVAL_MS);
      expect(result.newStatus).toBe("pre-filing");
    });

    it("takes no action if cron already exists", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-29T00:00:00Z",
        status: "pre-filing",
        cronJobId: "job-123",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });
  });

  describe("< 2h to filing (imminent)", () => {
    it("creates 1min cron if no cron exists", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-28T13:30:00Z", // 1.5h out
        status: "watching",
      });
      const result = resolveDesiredState(entry, NOW);
      expect(result.action).toBe("create");
      expect(result.intervalMs).toBe(IMMINENT_INTERVAL_MS);
      expect(result.newStatus).toBe("imminent");
    });

    it("escalates existing cron to 1min", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-28T13:30:00Z",
        status: "pre-filing",
        cronJobId: "job-123",
      });
      const result = resolveDesiredState(entry, NOW);
      expect(result.action).toBe("escalate");
      expect(result.intervalMs).toBe(IMMINENT_INTERVAL_MS);
      expect(result.newStatus).toBe("imminent");
    });

    it("takes no action if already imminent with cron", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-28T13:30:00Z",
        status: "imminent",
        cronJobId: "job-123",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });
  });

  describe("filing date past (overdue)", () => {
    it("creates imminent cron if no cron exists (keep checking)", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-28T10:00:00Z", // 2h ago
        status: "pre-filing",
      });
      const result = resolveDesiredState(entry, NOW);
      expect(result.action).toBe("create");
      expect(result.intervalMs).toBe(IMMINENT_INTERVAL_MS);
    });

    it("takes no action if cron already running for overdue", () => {
      const entry = makeEntry({
        lockedAt: "2025-10-25T00:00:00Z",
        expectedTime: "2025-10-28T10:00:00Z",
        status: "imminent",
        cronJobId: "job-123",
      });
      expect(resolveDesiredState(entry, NOW)).toEqual({ action: "none" });
    });
  });
});
