import { Type } from "@sinclair/typebox";
import { stringEnum } from "../../../src/agents/schema/typebox.js";
import {
  type AnyAgentTool,
  ToolInputError,
  jsonResult,
  readStringParam,
} from "../../../src/agents/tools/common.js";
import type { GroupGokiPluginToolContext } from "../../../src/plugins/types.js";
import { resolvePluginConfig } from "./config.js";
import { SecEdgarClient } from "./sec-edgar-client.js";
import { extractFinancialHighlights, extractKeySections, parse10KSections } from "./sec-filing-parser.js";

const SEC_ACTIONS = ["search", "company", "filing", "sections"] as const;

const SecToolSchema = Type.Object({
  action: stringEnum(SEC_ACTIONS, {
    description:
      "search: Search EDGAR for filings. company: Get recent filings for a company. " +
      "filing: Fetch a filing document. sections: Parse 10-K into key sections.",
  }),
  ticker: Type.Optional(Type.String({ description: "Stock ticker symbol (e.g. AAPL)" })),
  cik: Type.Optional(Type.String({ description: "SEC CIK number" })),
  query: Type.Optional(Type.String({ description: "Search query for EFTS" })),
  form: Type.Optional(Type.String({ description: 'Filing form type (e.g. "10-K", "10-Q", "8-K")' })),
  accessionNumber: Type.Optional(Type.String({ description: "Filing accession number" })),
  url: Type.Optional(Type.String({ description: "Direct URL to filing document" })),
  dateFrom: Type.Optional(Type.String({ description: "Start date filter (YYYY-MM-DD)" })),
  dateTo: Type.Optional(Type.String({ description: "End date filter (YYYY-MM-DD)" })),
});

export function createSecTool(
  _ctx: GroupGokiPluginToolContext,
  pluginConfig?: Record<string, unknown>,
): AnyAgentTool {
  // Client cache scoped to this tool instance (not module-level)
  let cachedClient: { userAgent: string; client: SecEdgarClient } | undefined;

  function getClient(): SecEdgarClient {
    const cfg = resolvePluginConfig(pluginConfig);
    if (cachedClient && cachedClient.userAgent === cfg.userAgent) {
      return cachedClient.client;
    }
    const client = new SecEdgarClient({
      userAgent: cfg.userAgent,
      rateLimitRps: cfg.rateLimitRps,
    });
    cachedClient = { userAgent: cfg.userAgent, client };
    return client;
  }

  return {
    name: "sec_filing",
    label: "SEC EDGAR",
    description:
      "Search and retrieve SEC EDGAR filings. Actions: " +
      "search (find filings by ticker/query/form), " +
      "company (get recent submissions for a company by CIK or ticker), " +
      "filing (fetch full filing document), " +
      "sections (parse 10-K into key sections: Business, Risk Factors, MD&A, Financial Statements).",
    parameters: SecToolSchema,
    execute: async (_toolCallId, args) => {
      const params = args as Record<string, unknown>;
      const action = readStringParam(params, "action", { required: true });
      const client = getClient();

      switch (action) {
        case "search": {
          const ticker = readStringParam(params, "ticker");
          const query = readStringParam(params, "query");
          const form = readStringParam(params, "form");
          const dateFrom = readStringParam(params, "dateFrom");
          const dateTo = readStringParam(params, "dateTo");

          if (!ticker && !query) {
            throw new ToolInputError("Either ticker or query is required for search");
          }

          const filings = await client.searchFilings({
            ticker,
            query,
            forms: form ? [form] : undefined,
            dateFrom,
            dateTo,
          });

          return jsonResult({
            action: "search",
            resultCount: filings.length,
            filings: filings.slice(0, 20),
          });
        }

        case "company": {
          let cik = readStringParam(params, "cik");
          const ticker = readStringParam(params, "ticker");

          if (!cik && ticker) {
            const resolved = await client.resolveTickerToCik(ticker);
            if (!resolved) {
              throw new ToolInputError(`Could not resolve ticker ${ticker} to CIK`);
            }
            cik = resolved.cik;
          }

          if (!cik) {
            throw new ToolInputError("Either cik or ticker is required");
          }

          const submissions = await client.getCompanySubmissions(cik);
          return jsonResult({
            action: "company",
            name: submissions.name,
            cik: submissions.cik,
            tickers: submissions.tickers,
            recentFilings: submissions.recentFilings.slice(0, 20),
          });
        }

        case "filing": {
          const url = readStringParam(params, "url");
          const accessionNumber = readStringParam(params, "accessionNumber");
          const cik = readStringParam(params, "cik");

          let filingUrl = url;
          if (!filingUrl && accessionNumber && cik) {
            const formatted = accessionNumber.replace(/-/g, "");
            filingUrl = `https://www.sec.gov/Archives/edgar/data/${cik}/${formatted}/`;
          }

          if (!filingUrl) {
            throw new ToolInputError("Either url or (accessionNumber + cik) is required");
          }

          const content = await client.fetchFilingDocument(filingUrl);
          const truncated =
            content.length > 100_000
              ? `${content.slice(0, 100_000)}\n... [truncated at 100K chars]`
              : content;

          return jsonResult({
            action: "filing",
            url: filingUrl,
            contentLength: content.length,
            content: truncated,
          });
        }

        case "sections": {
          const url = readStringParam(params, "url", { required: true });
          const content = await client.fetchFilingDocument(url);
          const allSections = parse10KSections(content);
          const keySections = extractKeySections(allSections);
          const highlights = extractFinancialHighlights(allSections);

          return jsonResult({
            action: "sections",
            url,
            totalSections: allSections.length,
            keySections: keySections.map((s) => ({
              itemNumber: s.itemNumber,
              name: s.name,
              contentLength: s.content.length,
              content:
                s.content.length > 30_000
                  ? `${s.content.slice(0, 30_000)}... [truncated]`
                  : s.content,
            })),
            financialHighlights: highlights,
          });
        }

        default:
          throw new ToolInputError(`Unknown action: ${action}. Use: ${SEC_ACTIONS.join(", ")}`);
      }
    },
  };
}
