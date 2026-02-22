import type { CompanySubmissions, SecFiling } from "./types.js";

const EFTS_BASE = "https://efts.sec.gov/LATEST";
const SUBMISSIONS_BASE = "https://data.sec.gov/submissions";
const ARCHIVES_BASE = "https://www.sec.gov/Archives/edgar/data";

type RateLimiterState = {
  readonly tokens: number;
  readonly lastRefillMs: number;
};

function createRateLimiter(rps: number) {
  let state: RateLimiterState = { tokens: rps, lastRefillMs: Date.now() };
  // Serialize concurrent calls via promise chain to prevent race conditions
  let pending: Promise<void> = Promise.resolve();

  function consumeToken(): Promise<void> {
    const now = Date.now();
    const elapsed = now - state.lastRefillMs;
    const refill = Math.floor((elapsed / 1000) * rps);

    state = {
      tokens: Math.min(rps, state.tokens + refill),
      lastRefillMs: refill > 0 ? now : state.lastRefillMs,
    };

    if (state.tokens > 0) {
      state = { ...state, tokens: state.tokens - 1 };
      return Promise.resolve();
    }

    const waitMs = Math.ceil((1 / rps) * 1000);
    return new Promise((resolve) => {
      setTimeout(() => {
        const afterWait = Date.now();
        const waitElapsed = afterWait - state.lastRefillMs;
        const waitRefill = Math.floor((waitElapsed / 1000) * rps);
        state = {
          tokens: Math.min(rps, state.tokens + waitRefill) - 1,
          lastRefillMs: afterWait,
        };
        resolve();
      }, waitMs);
    });
  }

  return function acquire(): Promise<void> {
    pending = pending.then(() => consumeToken());
    return pending;
  };
}

function padCik(cik: string): string {
  const digits = cik.replace(/\D/g, "");
  return digits.padStart(10, "0");
}

function formatAccession(accession: string): string {
  return accession.replace(/-/g, "");
}

export type SecEdgarClientOptions = {
  readonly userAgent: string;
  readonly rateLimitRps?: number;
};

export class SecEdgarClient {
  private readonly userAgent: string;
  private readonly acquire: () => Promise<void>;

  constructor(options: SecEdgarClientOptions) {
    this.userAgent = options.userAgent;
    this.acquire = createRateLimiter(options.rateLimitRps ?? 8);
  }

  private async fetchJson<T>(url: string): Promise<T> {
    await this.acquire();
    const response = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      throw new Error(`SEC EDGAR API error: ${response.status} ${response.statusText} for ${url}`);
    }
    return response.json() as Promise<T>;
  }

  private async fetchText(url: string): Promise<string> {
    await this.acquire();
    const response = await fetch(url, {
      headers: {
        "User-Agent": this.userAgent,
        Accept: "text/html, application/xhtml+xml, text/plain",
      },
    });
    if (!response.ok) {
      throw new Error(`SEC EDGAR fetch error: ${response.status} ${response.statusText} for ${url}`);
    }
    return response.text();
  }

  async searchFilings(params: {
    query?: string;
    ticker?: string;
    forms?: readonly string[];
    dateFrom?: string;
    dateTo?: string;
  }): Promise<readonly SecFiling[]> {
    const searchParams = new URLSearchParams();

    const queryParts: string[] = [];
    if (params.query) queryParts.push(params.query);
    if (params.ticker) queryParts.push(`"${params.ticker}"`);
    if (queryParts.length > 0) searchParams.set("q", queryParts.join(" "));

    if (params.forms && params.forms.length > 0) {
      searchParams.set("forms", params.forms.join(","));
    }
    if (params.dateFrom || params.dateTo) {
      searchParams.set("dateRange", "custom");
      if (params.dateFrom) searchParams.set("startdt", params.dateFrom);
      if (params.dateTo) searchParams.set("enddt", params.dateTo);
    }

    const url = `${EFTS_BASE}/search-index?${searchParams.toString()}`;
    const data = await this.fetchJson<{
      hits?: { hits?: Array<{ _source?: Record<string, unknown> }> };
    }>(url);

    const hits = data.hits?.hits ?? [];
    return hits.map((hit) => {
      const src = hit._source ?? {};
      return {
        accessionNumber: String(src.file_num ?? src.accession_no ?? ""),
        filingDate: String(src.file_date ?? ""),
        reportDate: String(src.period_of_report ?? ""),
        form: String(src.form_type ?? ""),
        primaryDocument: String(src.file_description ?? ""),
        filingUrl: typeof src.file_url === "string" ? src.file_url : "",
        size: String(src.file_size ?? ""),
      };
    });
  }

  async getCompanySubmissions(cik: string): Promise<CompanySubmissions> {
    const paddedCik = padCik(cik);
    const url = `${SUBMISSIONS_BASE}/CIK${paddedCik}.json`;

    const data = await this.fetchJson<{
      name?: string;
      cik?: string;
      tickers?: string[];
      filings?: {
        recent?: {
          accessionNumber?: string[];
          filingDate?: string[];
          reportDate?: string[];
          form?: string[];
          primaryDocument?: string[];
          size?: string[];
        };
      };
    }>(url);

    const recent = data.filings?.recent ?? {};
    const count = recent.accessionNumber?.length ?? 0;
    const recentFilings: SecFiling[] = [];

    for (let i = 0; i < count; i++) {
      const accession = recent.accessionNumber?.[i] ?? "";
      recentFilings.push({
        accessionNumber: accession,
        filingDate: recent.filingDate?.[i] ?? "",
        reportDate: recent.reportDate?.[i] ?? "",
        form: recent.form?.[i] ?? "",
        primaryDocument: recent.primaryDocument?.[i] ?? "",
        filingUrl: `${ARCHIVES_BASE}/${paddedCik}/${formatAccession(accession)}/${recent.primaryDocument?.[i] ?? ""}`,
        size: recent.size?.[i] ?? "",
      });
    }

    return {
      name: data.name ?? "",
      cik: paddedCik,
      tickers: data.tickers ?? [],
      recentFilings,
    };
  }

  async fetchFilingDocument(url: string): Promise<string> {
    return this.fetchText(url);
  }

  async resolveTickerToCik(ticker: string): Promise<{ cik: string; name: string } | undefined> {
    const url = "https://www.sec.gov/files/company_tickers.json";
    const data = await this.fetchJson<
      Record<string, { cik_str?: number; ticker?: string; title?: string }>
    >(url);

    const upperTicker = ticker.toUpperCase();
    for (const entry of Object.values(data)) {
      if (entry.ticker?.toUpperCase() === upperTicker) {
        return {
          cik: padCik(String(entry.cik_str ?? "")),
          name: entry.title ?? "",
        };
      }
    }
    return undefined;
  }
}
