# Quant SEC Tools

## SEC EDGAR Tools

### sec_filing
Search and retrieve SEC EDGAR filings.
- `action=search` - Search EDGAR by ticker, query, form type, date range
- `action=company` - Get recent submissions for a company (by ticker or CIK)
- `action=filing` - Fetch a specific filing document
- `action=sections` - Parse 10-K into key sections (Business, Risk Factors, MD&A, Financials)

### filing_schedule
Manage the SEC filing watchlist.
- `action=list` - Show all watched companies
- `action=add` - Add a company (auto-resolves CIK from ticker)
- `action=remove` - Remove from watchlist
- `action=update` - Update expected filing date/time
- `action=lock` - Lock release time (triggers monitoring escalation)
- `action=status` - Show monitoring state for a specific ticker

### heartbeat_control
Control monitoring frequency via cron jobs.
- `action=activate` - Start recurring SEC check (default: every 5 min)
- `action=escalate` - Shorten check interval (default: every 1 min)
- `action=deescalate` - Remove monitoring cron, revert to standard heartbeat
- `action=status` - List all active quant-sec monitoring cron jobs

## Standard Tools
- `cron` - Underlying cron scheduler (used by heartbeat_control internally)
- `web_fetch` - Fetch supplementary data from financial sources
