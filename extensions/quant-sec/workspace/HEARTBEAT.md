# Quant SEC Heartbeat

## Filing Watchlist Check

1. Use `filing_schedule list` to review current watchlist state
2. For each entry with status "watching" or "pre-filing" or "imminent":
   - Use `sec_filing action=company ticker=<TICKER>` to check for new filings
   - Compare the latest filing accession number against the stored `lastFilingAccession`
   - If a NEW filing is found:
     a. Fetch the filing: `sec_filing action=sections url=<filing_url>`
     b. Analyze using the 10-K MECE framework from AGENTS.md
     c. Deliver the report to the configured channel
     d. Deescalate: `heartbeat_control action=deescalate ticker=<TICKER>`
     e. Update status: `filing_schedule action=update ticker=<TICKER>`
3. For entries approaching their locked expected date without a cron job:
   - Use `heartbeat_control action=activate ticker=<TICKER>` to start monitoring

If nothing needs attention, reply HEARTBEAT_OK.
