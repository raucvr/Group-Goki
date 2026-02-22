---
name: quant-trading
description: "SEC EDGAR filing monitor with minute-level 10-K analysis. Use when: monitoring SEC filings, analyzing 10-K/10-Q/8-K documents, or tracking company filing schedules. Requires quant-sec extension."
metadata:
  {
    "openclaw":
      {
        "emoji": "📊",
        "requires": { "extensions": ["quant-sec"] },
      },
  }
---

# Quant Trading Skill

Monitor SEC EDGAR filings and generate MBB-grade investment analysis reports with minute-level response time.

## When to Use

- "Watch AAPL for their next 10-K filing"
- "Analyze the latest Tesla 10-K"
- "Set up filing alerts for my portfolio"
- "What's in Microsoft's latest risk factors?"
- "Lock Apple's 10-K expected date to October 30"

## When NOT to Use

- Real-time stock price monitoring (use a market data tool)
- Options pricing or derivatives analysis
- Intraday trading signals
- Non-SEC regulatory filings (use browser for foreign regulators)

## Setup

### 1. Configure the quant-sec extension

Add to your OpenClaw config:

```yaml
plugins:
  quant-sec:
    userAgent: "YourCompany admin@yourcompany.com"  # Required by SEC
    rateLimitRps: 8
    deliveryChannel: telegram   # or discord, slack, etc.
    deliveryTo: "your-chat-id"
```

Or set the environment variable:
```bash
export SEC_USER_AGENT="YourCompany admin@yourcompany.com"
```

### 2. Add the quant-sec agent

```yaml
agents:
  list:
    - id: quant-sec
      name: "Quant SEC Analyst"
      workspace: ~/.openclaw/agents/quant-sec/workspace
      model:
        primary: anthropic/claude-sonnet-4-20250514
      heartbeat:
        every: "30m"
        activeHours:
          start: "06:00"
          end: "22:00"
          timezone: "America/New_York"
        target: last
```

### 3. Copy workspace files

Copy the workspace files from `extensions/quant-sec/workspace/` to your agent workspace:
```bash
cp -r extensions/quant-sec/workspace/ ~/.openclaw/agents/quant-sec/workspace/
```

## Usage

### Add a company to your watchlist
> "Add AAPL to my SEC watchlist for their 10-K filing"

### Set an expected filing date
> "Update AAPL expected filing date to 2025-10-30"

### Lock the filing time (starts escalation)
> "Lock AAPL's 10-K expected release to 2025-10-30T16:00:00-04:00"

### Check watchlist status
> "What's the status of my SEC watchlist?"

### Analyze a specific filing
> "Analyze the latest Apple 10-K filing from SEC EDGAR"

### Manual monitoring control
> "Start checking AAPL every 2 minutes"
> "Stop the AAPL monitoring cron"

## How It Works

1. **Add companies** to the watchlist with expected filing dates
2. **Lock the date** when you're confident about the timing
3. **Auto-escalation**: The filing monitor service automatically increases check frequency:
   - \>24h: Standard 30-minute heartbeat
   - 2-24h: Creates a cron job checking every 5 minutes
   - \<2h: Escalates cron to every 1 minute
4. **Detection**: When a new filing appears on EDGAR, the agent immediately fetches and parses it
5. **Analysis**: The agent applies the MECE framework to generate a structured investment report
6. **Delivery**: Report is sent to your configured channel
7. **Cooldown**: Monitoring cron is removed, reverts to normal heartbeat

## SEC EDGAR Rate Limits

SEC requires:
- Max 10 requests/second (we default to 8 for safety)
- User-Agent header in format: `"CompanyName admin@company.com"`
- Fair use: do not hammer the API
