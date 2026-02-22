import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SecEdgarClient } from "../sec-edgar-client.js";

describe("SecEdgarClient", () => {
  it("constructs with required options", () => {
    const client = new SecEdgarClient({
      userAgent: "TestCo test@test.com",
      rateLimitRps: 8,
    });
    expect(client).toBeDefined();
  });

  it("constructs with default rate limit", () => {
    const client = new SecEdgarClient({
      userAgent: "TestCo test@test.com",
    });
    expect(client).toBeDefined();
  });
});

describe("SecEdgarClient (mocked fetch)", () => {
  let originalFetch: typeof globalThis.fetch;
  let client: SecEdgarClient;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn();
    // High rate limit to avoid delays in tests
    client = new SecEdgarClient({ userAgent: "TestCo test@test.com", rateLimitRps: 100 });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("searchFilings builds correct URL and parses EFTS response", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          hits: {
            hits: [
              {
                _source: {
                  file_num: "0001-23456",
                  file_date: "2024-01-15",
                  period_of_report: "2023-12-31",
                  form_type: "10-K",
                  file_description: "annual-report.htm",
                  file_url: "https://sec.gov/filing.htm",
                  file_size: "12345",
                },
              },
            ],
          },
        }),
    } as Response);

    const results = await client.searchFilings({
      ticker: "AAPL",
      forms: ["10-K"],
      dateFrom: "2024-01-01",
      dateTo: "2024-12-31",
    });

    expect(results).toHaveLength(1);
    expect(results[0].form).toBe("10-K");
    expect(results[0].filingDate).toBe("2024-01-15");
    expect(results[0].reportDate).toBe("2023-12-31");

    const callUrl = vi.mocked(globalThis.fetch).mock.calls[0][0] as string;
    expect(callUrl).toContain("search-index");
    expect(callUrl).toContain("AAPL");
    expect(callUrl).toContain("forms=10-K");
    expect(callUrl).toContain("dateRange=custom");
    expect(callUrl).toContain("startdt=2024-01-01");
    expect(callUrl).toContain("enddt=2024-12-31");
  });

  it("searchFilings handles empty hits gracefully", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({}),
    } as Response);

    const results = await client.searchFilings({ query: "test" });
    expect(results).toHaveLength(0);
  });

  it("getCompanySubmissions pads CIK and maps filings", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          name: "Apple Inc.",
          cik: "320193",
          tickers: ["AAPL"],
          filings: {
            recent: {
              accessionNumber: ["0000320193-24-000001"],
              filingDate: ["2024-01-15"],
              reportDate: ["2023-12-31"],
              form: ["10-K"],
              primaryDocument: ["annual-report.htm"],
              size: ["12345"],
            },
          },
        }),
    } as Response);

    const result = await client.getCompanySubmissions("320193");

    expect(result.name).toBe("Apple Inc.");
    expect(result.cik).toBe("0000320193");
    expect(result.tickers).toEqual(["AAPL"]);
    expect(result.recentFilings).toHaveLength(1);
    expect(result.recentFilings[0].form).toBe("10-K");
    expect(result.recentFilings[0].filingUrl).toContain("0000320193");

    const callUrl = vi.mocked(globalThis.fetch).mock.calls[0][0] as string;
    expect(callUrl).toContain("CIK0000320193.json");
  });

  it("fetchFilingDocument returns text content", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      text: () => Promise.resolve("<html>Filing content</html>"),
    } as Response);

    const content = await client.fetchFilingDocument("https://sec.gov/filing.htm");
    expect(content).toBe("<html>Filing content</html>");
  });

  it("resolveTickerToCik finds matching ticker (case-insensitive)", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
          "1": { cik_str: 789019, ticker: "MSFT", title: "Microsoft Corp" },
        }),
    } as Response);

    const result = await client.resolveTickerToCik("aapl");
    expect(result).toBeDefined();
    expect(result!.cik).toBe("0000320193");
    expect(result!.name).toBe("Apple Inc.");
  });

  it("resolveTickerToCik returns undefined for unknown ticker", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          "0": { cik_str: 320193, ticker: "AAPL", title: "Apple Inc." },
        }),
    } as Response);

    const result = await client.resolveTickerToCik("ZZZZZ");
    expect(result).toBeUndefined();
  });

  it("throws on HTTP error with status info", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 404,
      statusText: "Not Found",
    } as Response);

    await expect(client.searchFilings({ ticker: "AAPL" })).rejects.toThrow(
      "SEC EDGAR API error: 404 Not Found",
    );
  });

  it("throws on fetchText HTTP error", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: "Internal Server Error",
    } as Response);

    await expect(client.fetchFilingDocument("https://sec.gov/x")).rejects.toThrow(
      "SEC EDGAR fetch error: 500 Internal Server Error",
    );
  });

  it("sends correct User-Agent header for JSON requests", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ hits: { hits: [] } }),
    } as Response);

    await client.searchFilings({ ticker: "AAPL" });

    const headers = vi.mocked(globalThis.fetch).mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers["User-Agent"]).toBe("TestCo test@test.com");
    expect(headers.Accept).toBe("application/json");
  });

  it("sends correct Accept header for text requests", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue({
      ok: true,
      text: () => Promise.resolve("content"),
    } as Response);

    await client.fetchFilingDocument("https://sec.gov/filing");

    const headers = vi.mocked(globalThis.fetch).mock.calls[0][1]?.headers as Record<string, string>;
    expect(headers.Accept).toContain("text/html");
  });
});

// Live API tests (run with GROUPGOKI_LIVE_TEST=1)
const isLive = process.env.GROUPGOKI_LIVE_TEST === "1";

describe.skipIf(!isLive)("SecEdgarClient (live)", () => {
  const client = new SecEdgarClient({
    userAgent: process.env.SEC_USER_AGENT ?? "GroupGokiTest test@groupgoki.dev",
    rateLimitRps: 5,
  });

  it("resolves AAPL ticker to CIK", async () => {
    const result = await client.resolveTickerToCik("AAPL");
    expect(result).toBeDefined();
    expect(result!.cik).toBe("0000320193");
    expect(result!.name).toContain("Apple");
  }, 30_000);

  it("gets company submissions for Apple", async () => {
    const result = await client.getCompanySubmissions("0000320193");
    expect(result.name).toContain("Apple");
    expect(result.recentFilings.length).toBeGreaterThan(0);
  }, 30_000);

  it("searches for Apple 10-K filings", async () => {
    const results = await client.searchFilings({
      ticker: "AAPL",
      forms: ["10-K"],
    });
    expect(results.length).toBeGreaterThan(0);
  }, 30_000);

  it("returns undefined for nonexistent ticker", async () => {
    const result = await client.resolveTickerToCik("ZZZZZZZZZ");
    expect(result).toBeUndefined();
  }, 30_000);
});
