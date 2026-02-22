import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Hoisted so available inside vi.mock factories ──
const { MockToolInputError } = vi.hoisted(() => {
  class MockToolInputError extends Error {
    readonly status = 400;
    constructor(message: string) {
      super(message);
      this.name = "ToolInputError";
    }
  }
  return { MockToolInputError };
});

vi.mock("../../../../src/agents/schema/typebox.js", () => ({
  stringEnum: (_values: string[], opts?: Record<string, unknown>) => ({ type: "string", ...opts }),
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

vi.mock("../../../../src/agents/tools/gateway.js", () => ({
  callGatewayTool: vi.fn(),
  readGatewayCallOptions: vi.fn(() => ({})),
}));

vi.mock("../store.js", () => ({
  loadWatchlist: vi.fn(),
  saveWatchlist: vi.fn(),
  getEntry: vi.fn(),
  updateEntry: vi.fn(),
  addEntry: vi.fn(),
  removeEntry: vi.fn(),
}));

vi.mock("../utils.js", () => ({
  CRON_JOB_PREFIX: "quant-sec:monitor:",
  cronJobName: (ticker: string) => `quant-sec:monitor:${ticker.toUpperCase()}`,
  resolveStateDir: () => "/mock/state",
}));

vi.mock("../../../../src/logging/subsystem.js", () => ({
  createSubsystemLogger: () => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  }),
}));

import { callGatewayTool } from "../../../../src/agents/tools/gateway.js";
import type { GroupGokiPluginToolContext } from "../../../../src/plugins/types.js";
import { getEntry, loadWatchlist, saveWatchlist, updateEntry } from "../store.js";
import { createHeartbeatControlTool } from "../heartbeat-control-tool.js";

const mockCtx = {} as GroupGokiPluginToolContext;

function emptyWatchlist() {
  return { version: 1 as const, entries: [] as const, updatedAt: new Date().toISOString() };
}

describe("heartbeat-control-tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(loadWatchlist).mockResolvedValue(emptyWatchlist());
  });

  describe("activate", () => {
    it("calls cron.add with correct job shape and returns result", async () => {
      vi.mocked(callGatewayTool).mockResolvedValue({ id: "job-123" });
      vi.mocked(getEntry).mockReturnValue(undefined);

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", {
        action: "activate",
        ticker: "AAPL",
        intervalMinutes: 5,
      });

      expect(callGatewayTool).toHaveBeenCalledWith(
        "cron.add",
        expect.any(Object),
        expect.objectContaining({
          job: expect.objectContaining({
            name: "quant-sec:monitor:AAPL",
            schedule: { kind: "every", everyMs: 300_000 },
            enabled: true,
          }),
        }),
      );

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("activate");
      expect(payload.jobName).toBe("quant-sec:monitor:AAPL");
      expect(payload.jobId).toBe("job-123");
      expect(payload.intervalMinutes).toBe(5);
    });

    it("defaults intervalMinutes to 5", async () => {
      vi.mocked(callGatewayTool).mockResolvedValue({ id: "job-1" });
      vi.mocked(getEntry).mockReturnValue(undefined);

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", {
        action: "activate",
        ticker: "MSFT",
      });

      expect(callGatewayTool).toHaveBeenCalledWith(
        "cron.add",
        expect.any(Object),
        expect.objectContaining({
          job: expect.objectContaining({
            schedule: { kind: "every", everyMs: 300_000 },
          }),
        }),
      );

      const payload = result.details as Record<string, unknown>;
      expect(payload.intervalMinutes).toBe(5);
    });

    it("updates watchlist with cron job ID when entry exists", async () => {
      vi.mocked(callGatewayTool).mockResolvedValue({ id: "job-456" });
      const mockEntry = {
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "watching" as const,
      };
      vi.mocked(getEntry).mockReturnValue(mockEntry);
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createHeartbeatControlTool(mockCtx);
      await tool.execute("call-1", { action: "activate", ticker: "AAPL" });

      expect(updateEntry).toHaveBeenCalledWith(
        expect.any(Object),
        "AAPL",
        expect.objectContaining({ cronJobId: "job-456", status: "pre-filing" }),
      );
      expect(saveWatchlist).toHaveBeenCalled();
    });
  });

  describe("escalate", () => {
    it("calls cron.update with shortened interval", async () => {
      const mockEntry = {
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "pre-filing" as const,
        cronJobId: "job-123",
      };
      vi.mocked(getEntry).mockReturnValue(mockEntry);
      vi.mocked(callGatewayTool).mockResolvedValue({});
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", {
        action: "escalate",
        ticker: "AAPL",
        intervalMinutes: 1,
      });

      expect(callGatewayTool).toHaveBeenCalledWith(
        "cron.update",
        expect.any(Object),
        expect.objectContaining({
          jobId: "job-123",
          patch: { schedule: { kind: "every", everyMs: 60_000 } },
        }),
      );

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("escalate");
      expect(payload.intervalMinutes).toBe(1);
    });

    it("throws when no active cron exists", async () => {
      vi.mocked(getEntry).mockReturnValue({
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "watching" as const,
      });

      const tool = createHeartbeatControlTool(mockCtx);
      await expect(
        tool.execute("call-1", { action: "escalate", ticker: "AAPL" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("throws when entry has no cronJobId", async () => {
      vi.mocked(getEntry).mockReturnValue(undefined);

      const tool = createHeartbeatControlTool(mockCtx);
      await expect(
        tool.execute("call-1", { action: "escalate", ticker: "AAPL" }),
      ).rejects.toThrow("No active monitoring cron");
    });
  });

  describe("deescalate", () => {
    it("removes cron job and clears watchlist entry", async () => {
      const mockEntry = {
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "pre-filing" as const,
        cronJobId: "job-123",
      };
      vi.mocked(getEntry).mockReturnValue(mockEntry);
      vi.mocked(callGatewayTool).mockResolvedValue({});
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", { action: "deescalate", ticker: "AAPL" });

      expect(callGatewayTool).toHaveBeenCalledWith(
        "cron.remove",
        expect.any(Object),
        expect.objectContaining({ jobId: "job-123" }),
      );

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("deescalate");
    });

    it("skips cron.remove when no jobId exists", async () => {
      vi.mocked(getEntry).mockReturnValue({
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "watching" as const,
      });
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createHeartbeatControlTool(mockCtx);
      await tool.execute("call-1", { action: "deescalate", ticker: "AAPL" });

      expect(callGatewayTool).not.toHaveBeenCalled();
    });

    it("sets status to analyzed when entry was filed", async () => {
      vi.mocked(getEntry).mockReturnValue({
        cik: "0000320193",
        ticker: "AAPL",
        companyName: "Apple Inc.",
        filingType: "10-K" as const,
        status: "filed" as const,
        cronJobId: "job-123",
      });
      vi.mocked(callGatewayTool).mockResolvedValue({});
      vi.mocked(updateEntry).mockReturnValue(emptyWatchlist());

      const tool = createHeartbeatControlTool(mockCtx);
      await tool.execute("call-1", { action: "deescalate", ticker: "AAPL" });

      expect(updateEntry).toHaveBeenCalledWith(
        expect.any(Object),
        "AAPL",
        expect.objectContaining({ status: "analyzed" }),
      );
    });
  });

  describe("status", () => {
    it("filters jobs by quant-sec prefix", async () => {
      vi.mocked(callGatewayTool).mockResolvedValue({
        jobs: [
          { name: "quant-sec:monitor:AAPL", id: "j1", enabled: true, schedule: {}, state: "active" },
          { name: "other-job", id: "j2", enabled: true, schedule: {}, state: "active" },
          { name: "quant-sec:monitor:MSFT", id: "j3", enabled: false, schedule: {}, state: "paused" },
        ],
      });

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", { action: "status" });

      const payload = result.details as Record<string, unknown>;
      expect(payload.activeMonitors).toBe(2);
      expect(payload.jobs).toHaveLength(2);
    });

    it("handles empty job list", async () => {
      vi.mocked(callGatewayTool).mockResolvedValue({ jobs: [] });

      const tool = createHeartbeatControlTool(mockCtx);
      const result = await tool.execute("call-1", { action: "status" });

      const payload = result.details as Record<string, unknown>;
      expect(payload.activeMonitors).toBe(0);
    });
  });

  describe("error handling", () => {
    it("throws for unknown action", async () => {
      const tool = createHeartbeatControlTool(mockCtx);
      await expect(
        tool.execute("call-1", { action: "unknown" }),
      ).rejects.toThrow(MockToolInputError);
    });
  });
});
