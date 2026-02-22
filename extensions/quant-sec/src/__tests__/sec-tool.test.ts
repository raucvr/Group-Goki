import { beforeEach, describe, expect, it, vi } from "vitest";

// ── Hoisted so available inside vi.mock factories ──
const { MockToolInputError, mockSearchFilings, mockGetCompanySubmissions, mockFetchFilingDocument, mockResolveTickerToCik } =
  vi.hoisted(() => {
    class MockToolInputError extends Error {
      readonly status = 400;
      constructor(message: string) {
        super(message);
        this.name = "ToolInputError";
      }
    }
    return {
      MockToolInputError,
      mockSearchFilings: vi.fn(),
      mockGetCompanySubmissions: vi.fn(),
      mockFetchFilingDocument: vi.fn(),
      mockResolveTickerToCik: vi.fn(),
    };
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

vi.mock("../sec-edgar-client.js", () => ({
  SecEdgarClient: class MockSecEdgarClient {
    searchFilings = mockSearchFilings;
    getCompanySubmissions = mockGetCompanySubmissions;
    fetchFilingDocument = mockFetchFilingDocument;
    resolveTickerToCik = mockResolveTickerToCik;
  },
}));

vi.mock("../sec-filing-parser.js", () => ({
  parse10KSections: vi.fn(() => [
    { itemNumber: "Item 1", name: "Business", content: "Company description" },
    { itemNumber: "Item 1A", name: "Risk Factors", content: "Risks here" },
    { itemNumber: "Item 7", name: "MD&A", content: "Revenue was $100B" },
    { itemNumber: "Item 8", name: "Financial Statements", content: "Balance sheet" },
  ]),
  extractKeySections: vi.fn((sections: unknown[]) => sections),
  extractFinancialHighlights: vi.fn(() => ({ revenue: "$100B", netIncome: "$50B" })),
}));

import type { GroupGokiPluginToolContext } from "../../../../src/plugins/types.js";
import { createSecTool } from "../sec-tool.js";

const mockCtx = {} as GroupGokiPluginToolContext;
const pluginConfig = { userAgent: "TestCo test@test.com", rateLimitRps: 8 };

describe("sec-tool", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("search", () => {
    it("calls searchFilings with params and returns results", async () => {
      mockSearchFilings.mockResolvedValue([
        {
          accessionNumber: "0001-23456",
          filingDate: "2024-01-15",
          reportDate: "2023-12-31",
          form: "10-K",
          primaryDocument: "report.htm",
          filingUrl: "https://sec.gov/filing",
          size: "12345",
        },
      ]);

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "search",
        ticker: "AAPL",
        form: "10-K",
        dateFrom: "2024-01-01",
        dateTo: "2024-12-31",
      });

      expect(mockSearchFilings).toHaveBeenCalledWith({
        ticker: "AAPL",
        query: undefined,
        forms: ["10-K"],
        dateFrom: "2024-01-01",
        dateTo: "2024-12-31",
      });

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("search");
      expect(payload.resultCount).toBe(1);
    });

    it("throws when neither ticker nor query provided", async () => {
      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "search" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("limits results to 20", async () => {
      mockSearchFilings.mockResolvedValue(
        Array.from({ length: 30 }, (_, i) => ({
          accessionNumber: `acc-${i}`,
          filingDate: "2024-01-01",
          reportDate: "2023-12-31",
          form: "10-K",
          primaryDocument: "doc.htm",
          filingUrl: "https://sec.gov/filing",
          size: "100",
        })),
      );

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "search",
        ticker: "AAPL",
      });

      const payload = result.details as Record<string, unknown>;
      expect(payload.resultCount).toBe(30);
      expect((payload.filings as unknown[]).length).toBe(20);
    });
  });

  describe("company", () => {
    it("resolves ticker to CIK and returns submissions", async () => {
      mockResolveTickerToCik.mockResolvedValue({ cik: "0000320193", name: "Apple Inc." });
      mockGetCompanySubmissions.mockResolvedValue({
        name: "Apple Inc.",
        cik: "0000320193",
        tickers: ["AAPL"],
        recentFilings: [
          {
            accessionNumber: "acc-1",
            filingDate: "2024-01-15",
            reportDate: "2023-12-31",
            form: "10-K",
            primaryDocument: "report.htm",
            filingUrl: "https://sec.gov/filing",
            size: "12345",
          },
        ],
      });

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "company",
        ticker: "AAPL",
      });

      expect(mockResolveTickerToCik).toHaveBeenCalledWith("AAPL");
      expect(mockGetCompanySubmissions).toHaveBeenCalledWith("0000320193");

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("company");
      expect(payload.name).toBe("Apple Inc.");
    });

    it("uses CIK directly when provided", async () => {
      mockGetCompanySubmissions.mockResolvedValue({
        name: "Apple Inc.",
        cik: "0000320193",
        tickers: ["AAPL"],
        recentFilings: [],
      });

      const tool = createSecTool(mockCtx, pluginConfig);
      await tool.execute("call-1", {
        action: "company",
        cik: "0000320193",
      });

      expect(mockResolveTickerToCik).not.toHaveBeenCalled();
      expect(mockGetCompanySubmissions).toHaveBeenCalledWith("0000320193");
    });

    it("throws when ticker cannot be resolved", async () => {
      mockResolveTickerToCik.mockResolvedValue(undefined);

      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "company", ticker: "ZZZZZ" }),
      ).rejects.toThrow(MockToolInputError);
    });

    it("throws when neither cik nor ticker provided", async () => {
      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "company" }),
      ).rejects.toThrow(MockToolInputError);
    });
  });

  describe("filing", () => {
    it("fetches document by URL and returns content", async () => {
      mockFetchFilingDocument.mockResolvedValue("<html>Filing</html>");

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "filing",
        url: "https://sec.gov/filing.htm",
      });

      expect(mockFetchFilingDocument).toHaveBeenCalledWith("https://sec.gov/filing.htm");

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("filing");
      expect(payload.content).toBe("<html>Filing</html>");
    });

    it("builds URL from accessionNumber + cik", async () => {
      mockFetchFilingDocument.mockResolvedValue("content");

      const tool = createSecTool(mockCtx, pluginConfig);
      await tool.execute("call-1", {
        action: "filing",
        accessionNumber: "0000320193-24-000001",
        cik: "0000320193",
      });

      const calledUrl = mockFetchFilingDocument.mock.calls[0][0] as string;
      expect(calledUrl).toContain("0000320193");
      expect(calledUrl).toContain("000032019324000001");
    });

    it("truncates content at 100K chars", async () => {
      const longContent = "x".repeat(150_000);
      mockFetchFilingDocument.mockResolvedValue(longContent);

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "filing",
        url: "https://sec.gov/filing.htm",
      });

      const payload = result.details as Record<string, unknown>;
      expect(payload.contentLength).toBe(150_000);
      expect((payload.content as string).length).toBeLessThan(150_000);
      expect(payload.content as string).toContain("[truncated at 100K chars]");
    });

    it("throws when no URL or accession+cik", async () => {
      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "filing" }),
      ).rejects.toThrow(MockToolInputError);
    });
  });

  describe("sections", () => {
    it("fetches, parses, and returns key sections with highlights", async () => {
      mockFetchFilingDocument.mockResolvedValue("<html>10-K content</html>");

      const tool = createSecTool(mockCtx, pluginConfig);
      const result = await tool.execute("call-1", {
        action: "sections",
        url: "https://sec.gov/10k.htm",
      });

      expect(mockFetchFilingDocument).toHaveBeenCalledWith("https://sec.gov/10k.htm");

      const payload = result.details as Record<string, unknown>;
      expect(payload.action).toBe("sections");
      expect(payload.totalSections).toBe(4);
      expect(payload.financialHighlights).toEqual({ revenue: "$100B", netIncome: "$50B" });
    });

    it("throws when url is missing", async () => {
      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "sections" }),
      ).rejects.toThrow("url required");
    });
  });

  describe("error handling", () => {
    it("throws for unknown action", async () => {
      const tool = createSecTool(mockCtx, pluginConfig);
      await expect(
        tool.execute("call-1", { action: "unknown" }),
      ).rejects.toThrow(MockToolInputError);
    });
  });
});
