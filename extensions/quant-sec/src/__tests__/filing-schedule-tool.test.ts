import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Hoisted so available inside vi.mock factories ──
const { MockToolInputError, mockResolveTickerToCik } = vi.hoisted(() => {
  class MockToolInputError extends Error {
    readonly status = 400;
    constructor(message: string) {
      super(message);
      this.name = "ToolInputError";
    }
  }
  return { MockToolInputError, mockResolveTickerToCik: vi.fn() };
});

vi.mock("../../../../src/agents/schema/typebox.js", () => ({
  stringEnum: (_values: string[], opts?: Record<string, unknown>) => ({ type: "string", ...opts }),
  optionalStringEnum: (_values: string[], opts?: Record<string, unknown>) => ({
    type: "string",
    ...opts,
  }),
}));

vi.mock("../../../../src/agents/tools/common.js", () => ({
  ToolInputError: MockToolInputError,
  readStringParam: (
    params: Record<string, unknown>,
    key: string,
    opts?: { required?: boolean },
  ) => {
    const raw = params[key];
    if (typeof raw !== "string") {
      if (opts?.required) throw new MockToolInputError(`${key} required`);
      return undefined;
    }
    const value = raw.trim();
    if (!value) {
      if (opts?.required) throw new MockToolInputError(`${key} required`);
      return undefined;
    }
    return value;
  },
  readNumberParam: (params: Record<string, unknown>, key: string) => {
    const raw = params[key];
    return typeof raw === "number" ? raw : undefined;
  },
  jsonResult: (payload: unknown) => ({
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    details: payload,
  }),
}));

vi.mock("../sec-edgar-client.js", () => ({
  SecEdgarClient: class MockSecEdgarClient {
    resolveTickerToCik = mockResolveTickerToCik;
  },
}));

vi.mock("../store.js", () => ({
  loadWatchlist: vi.fn(),
  saveWatchlist: vi.fn(),
  addEntry: vi.fn(),
  removeEntry: vi.fn(),
  updateEntry: vi.fn(),
  getEntry: vi.fn(),
}));

vi.mock("../utils.js", () => ({
  resolveStateDir: () => "/mock/state",
}));

import type { GroupGokiPluginToolContext } from "../../../../src/plugins/types.js";
import type { FilingWatchEntry, FilingWatchlist } from "../types.js";
import { addEntry, getEntry, loadWatchlist, removeEntry, saveWatchlist, updateEntry } from "../store.js";
import { createFilingScheduleTool } from "../filing-schedule-tool.js";

const mockCtx = {} as GroupGokiPluginToolContext;
const pluginConfig = { userAgent: "TestCo test@test.com", rateLimitRps: 8 };

function emptyWatchlist(): FilingWatchlist {
  return { version: 1, entries: [], updatedAt: new Date().toISOString() };
}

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

describe("filing-schedule-tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadWatchlist).mockResolvedValue(emptyWatchlist());
  });

  describe("list", () => {
    it("returns empty list when no entries", async () => {
      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", { action: "list" });

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("list");
      expect(payload.count).toBe(0);
    });

    it("returns entries with timeUntilFiling", async () => {
      const futureDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString().slice(0, 10);
      vi.mocked(loadWatchlist).mockResolvedValue({
        version: 1,
        entries: [makeEntry({ expectedDate: futureDate })],
        updatedAt: new Date().toISOString(),
      });

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", { action: "list" });

      const payload = result.details as Record<string, unknown>;
      expect(payload.count).toBe(1);
      const entries = payload.entries as Array<Record<string, unknown>>;
      expect(entries[0].timeUntilFiling).toBeDefined();
      expect(entries[0].ticker).toBe("AAPL");
    });
  });

  describe("add", () => {
    it("resolves ticker to CIK and adds entry", async () => {
      mockResolveTickerToCik.mockResolvedValue({ cik: "0000320193", name: "Apple Inc." });
      vi.mocked(addEntry).mockReturnValue({
        version: 1,
        entries: [makeEntry()],
        updatedAt: new Date().toISOString(),
      });

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "add",
        ticker: "AAPL",
        filingType: "10-K",
        expectedDate: "2025-10-30",
      });

      expect(mockResolveTickerToCik).toHaveBeenCalledWith("AAPL");
      expect(addEntry).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({
          ticker: "AAPL",
          cik: "0000320193",
          companyName: "Apple Inc.",
          filingType: "10-K",
          expectedDate: "2025-10-30",
          status: "watching",
        }),
      );
      expect(saveWatchlist).toHaveBeenCalled();

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("add");
    });

    it("uses CIK directly when provided", async () => {
      vi.mocked(addEntry).mockReturnValue({
        version: 1,
        entries: [makeEntry()],
        updatedAt: new Date().toISOString(),
      });

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await tool.execute("call-1", {
        action: "add",
        ticker: "AAPL",
        cik: "0000320193",
        companyName: "Apple Inc.",
      });

      expect(mockResolveTickerToCik).not.toHaveBeenCalled();
    });

    it("throws when ticker cannot be resolved", async () => {
      mockResolveTickerToCik.mockResolvedValue(undefined);

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "add", ticker: "ZZZZZ" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("rejects invalid filingType", async () => {
      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", {
          action: "add",
          ticker: "AAPL",
          cik: "0000320193",
          filingType: "INVALID",
        }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("defaults filingType to 10-K", async () => {
      vi.mocked(addEntry).mockReturnValue({
        version: 1,
        entries: [makeEntry()],
        updatedAt: new Date().toISOString(),
      });

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await tool.execute("call-1", {
        action: "add",
        ticker: "AAPL",
        cik: "0000320193",
      });

      expect(addEntry).toHaveBeenCalledWith(
        expect.any(Object),
        expect.objectContaining({ filingType: "10-K" }),
      );
    });
  });

  describe("remove", () => {
    it("removes entry from watchlist", async () => {
      vi.mocked(removeEntry).mockReturnValue(emptyWatchlist());

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "remove",
        ticker: "AAPL",
      });

      expect(removeEntry).toHaveBeenCalledWith(expect.any(Object), "AAPL");
      expect(saveWatchlist).toHaveBeenCalled();

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("remove");
      expect(payload.ticker).toBe("AAPL");
    });
  });

  describe("update", () => {
    it("patches expectedDate and expectedTime", async () => {
      vi.mocked(updateEntry).mockReturnValue({
        version: 1,
        entries: [makeEntry({ expectedDate: "2025-11-01", expectedTime: "2025-11-01T16:00:00Z" })],
        updatedAt: new Date().toISOString(),
      });
      vi.mocked(getEntry).mockReturnValue(
        makeEntry({ expectedDate: "2025-11-01", expectedTime: "2025-11-01T16:00:00Z" }),
      );

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "update",
        ticker: "AAPL",
        expectedDate: "2025-11-01",
        expectedTime: "2025-11-01T16:00:00Z",
      });

      expect(updateEntry).toHaveBeenCalledWith(
        expect.any(Object),
        "AAPL",
        expect.objectContaining({
          expectedDate: "2025-11-01",
          expectedTime: "2025-11-01T16:00:00Z",
        }),
      );

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("update");
    });
  });

  describe("lock", () => {
    it("sets lockedAt and changes status to pre-filing", async () => {
      const entry = makeEntry({ expectedDate: "2025-10-30" });
      vi.mocked(getEntry).mockReturnValue(entry);
      vi.mocked(updateEntry).mockReturnValue({
        version: 1,
        entries: [{ ...entry, lockedAt: "2025-10-28T12:00:00Z", status: "pre-filing" as const }],
        updatedAt: new Date().toISOString(),
      });

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "lock",
        ticker: "AAPL",
      });

      expect(updateEntry).toHaveBeenCalledWith(
        expect.any(Object),
        "AAPL",
        expect.objectContaining({
          status: "pre-filing",
          lockedAt: expect.any(String),
        }),
      );
      expect(saveWatchlist).toHaveBeenCalled();

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("lock");
    });

    it("throws when ticker not on watchlist", async () => {
      vi.mocked(getEntry).mockReturnValue(undefined);

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "lock", ticker: "ZZZZZ" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("throws when no expected time available", async () => {
      vi.mocked(getEntry).mockReturnValue(makeEntry());

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "lock", ticker: "AAPL" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("uses provided expectedTime over existing entry time", async () => {
      vi.mocked(getEntry).mockReturnValue(makeEntry({ expectedDate: "2025-10-30" }));
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await tool.execute("call-1", {
        action: "lock",
        ticker: "AAPL",
        expectedTime: "2025-10-30T16:00:00Z",
      });

      expect(updateEntry).toHaveBeenCalledWith(
        expect.any(Object),
        "AAPL",
        expect.objectContaining({
          expectedTime: "2025-10-30T16:00:00Z",
        }),
      );
    });
  });

  describe("status", () => {
    it("returns entry info when found", async () => {
      vi.mocked(loadWatchlist).mockResolvedValue({
        version: 1,
        entries: [makeEntry({ expectedDate: "2025-10-30" })],
        updatedAt: new Date().toISOString(),
      });
      vi.mocked(getEntry).mockReturnValue(makeEntry({ expectedDate: "2025-10-30" }));

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "status",
        ticker: "AAPL",
      });

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("status");
      expect(payload.found).toBe(true);
    });

    it("returns not found when ticker missing", async () => {
      vi.mocked(getEntry).mockReturnValue(undefined);

      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "status",
        ticker: "ZZZZZ",
      });

      const payload = result.details as Record<string, unknown>;
      expect(payload.found).toBe(false);
    });
  });

  describe("error handling", () => {
    it("throws for unknown action", async () => {
      const tool = createFilingScheduleTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "unknown" }),
      ).rejects.toThrow(MockToolInputError);
    });
  });
});
