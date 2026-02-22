export type FilingType = "10-K" | "10-Q" | "8-K";

export type WatchStatus = "watching" | "pre-filing" | "imminent" | "filed" | "analyzed";

export type HeartbeatMode = "normal" | "pre-filing" | "imminent" | "post-analysis";

export type FilingWatchEntry = {
  readonly cik: string;
  readonly ticker: string;
  readonly companyName: string;
  readonly filingType: FilingType;
  readonly expectedDate?: string;
  readonly expectedTime?: string;
  readonly lockedAt?: string;
  readonly status: WatchStatus;
  readonly lastCheckedAt?: string;
  readonly lastFilingAccession?: string;
  readonly cronJobId?: string;
};

export type FilingWatchlist = {
  readonly version: 1;
  readonly entries: readonly FilingWatchEntry[];
  readonly updatedAt: string;
};

export type SecFiling = {
  readonly accessionNumber: string;
  readonly filingDate: string;
  readonly reportDate: string;
  readonly form: string;
  readonly primaryDocument: string;
  readonly filingUrl: string;
  readonly size: string;
};

export type CompanySubmissions = {
  readonly name: string;
  readonly cik: string;
  readonly tickers: readonly string[];
  readonly recentFilings: readonly SecFiling[];
};

export type FilingSection = {
  readonly name: string;
  readonly itemNumber: string;
  readonly content: string;
};

export type QuantSecPluginConfig = {
  readonly userAgent: string;
  readonly rateLimitRps?: number;
  readonly deliveryChannel?: string;
  readonly deliveryTo?: string;
};
