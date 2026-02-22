import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../src/config/paths.js", () => ({
  STATE_DIR: "/mock/state/dir",
}));

import { CRON_JOB_PREFIX, cronJobName, resolveStateDir } from "../utils.js";

describe("utils", () => {
  describe("cronJobName", () => {
    it("builds name with prefix and uppercase ticker", () => {
      expect(cronJobName("aapl")).toBe("quant-sec:monitor:AAPL");
    });

    it("handles already-uppercase ticker", () => {
      expect(cronJobName("MSFT")).toBe("quant-sec:monitor:MSFT");
    });
  });

  describe("CRON_JOB_PREFIX", () => {
    it("has correct value", () => {
      expect(CRON_JOB_PREFIX).toBe("quant-sec:monitor:");
    });
  });

  describe("resolveStateDir", () => {
    it("returns STATE_DIR from config/paths", () => {
      expect(resolveStateDir()).toBe("/mock/state/dir");
    });
  });
});
