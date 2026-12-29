# A-Share HK US Quotes in One Schema for AI Agents — 中文名

**One run, three markets, one schema, Chinese names.** A-share, Hong Kong and US quote snapshots returned as one row per symbol in a single structured JSON schema — built for AI agents that need deterministic, MCP-ready market data without three parsers. A股港股美股行情 API，统一字段，带中文公司名，无需登录。

Built for LLM agents, dashboards, spreadsheets and quant hobby projects that need the same fields across three markets without maintaining three parsers.

输入股票代码，一次拿到 A 股、港股、美股的统一字段行情快照，带中文公司名。

## Quick start

```json
{
  "symbols": ["600519", "000001", "00700", "AAPL", "NVDA"]
}
```

You can also pass a comma- or space-separated string through the API:

```json
{ "symbols": "600519, 00700, AAPL" }
```

## Symbol formats

| Market | Accepted examples | Notes |
|---|---|---|
| China A-shares | `600519`, `000001`, `600519.SH`, `000001.SZ`, `sh000001` | Bare 6-digit codes are routed by prefix. Use `sh000001` for the SSE Composite Index; bare `000001` means Ping An Bank. Beijing codes such as `920001` are supported. |
| Hong Kong | `00700`, `700.HK`, `hk00700` | Codes are normalized to five digits. |
| US | `AAPL`, `NVDA` | Tickers are case-insensitive. Dotted class tickers such as `BRK.B` are accepted as input but the source may return `not_found` for them. |

Limits: **50 unique symbols per run**. Duplicates are removed and input order is preserved.

## Output

One dataset row per requested symbol:

```json
{
  "type": "quote",
  "status": "ok",
  "market": "CN",
  "symbol": "600519",
  "normalizedSymbol": "600519.SH",
  "name": "贵州茅台",
  "currency": "CNY",
  "price": 1512,
  "prevClose": 1490,
  "change": 22,
  "changePct": 1.48,
  "open": 1500,
  "high": 1520,
  "low": 1495,
  "volume": 12345,
  "amount": 18600000,
  "quoteDate": "2026-12-17",
  "quoteTime": "15:00:00",
  "source": "sina-finance",
  "scrapedAt": "2026-12-17T07:00:00.000Z",
  "delayNote": "Quotes may be delayed; not investment advice."
}
```

| Field | Meaning |
|---|---|
| `status` | `ok`, `not_found`, `invalid_symbol` or `source_error` |
| `market` / `currency` | `CN`/`CNY`, `HK`/`HKD`, or `US`/`USD` |
| `symbol` / `normalizedSymbol` | Your input, plus the canonical form such as `00700.HK` |
| `name` | Chinese company name from the source |
| `price` / `prevClose` | Latest snapshot price and previous close |
| `change` / `changePct` | Absolute and percentage change versus previous close |
| `open` / `high` / `low` | Session range |
| `volume` / `amount` | Traded volume and turnover where the source provides them; otherwise `null` |
| `quoteDate` / `quoteTime` | Timestamp reported by the source, in the market's local convention |
| `scrapedAt` | Run timestamp in UTC (ISO 8601) |
| `instrumentType` | `stock` or `index` |
| `priceLimitPct` / `limitUpPrice` / `limitDownPrice` | A-share daily price-limit band (main board 10%, ST 5%, STAR/ChiNext 20%, Beijing 30%), computed from previous close; `null` for HK/US/index rows |
| `isLimitUp` / `isLimitDown` | Whether the snapshot price is at the limit |
| `isSuspended` / `tradingStatus` | A-share suspension flag from the source status code; `null` outside CN |
| `error` | Present only when `status` is not `ok` |

Unknown or malformed symbols do not fail the whole run. They come back as their own row with a clear `status` and `error`, while the remaining symbols still return normally. Numeric fields are numbers or `null`, never `NaN`.

## Good fits

- An agent that needs a quick cross-market watchlist snapshot
- A daily spreadsheet or dashboard refresh for CN + HK + US holdings
- Normalizing mixed symbol lists before loading them into your own system

## Why not a single-market scraper? / 与单市场工具的区别

| Capability | This Actor | Typical single-market scrapers |
|---|---|---|
| Markets in one run | A-shares + HK + US together | One market per Actor |
| Output schema | One unified schema for all three | Different fields per market |
| Chinese company names | Yes, on every row | Often missing for HK/US |
| Bad symbol handling | Per-row `status`, run never fails wholesale | Whole run can fail |
| Symbol format tolerance | `600519`, `600519.SH`, `hk00700`, `700.HK`, Beijing codes | Strict single format |
| Agent-ready | Structured JSON, numbers or `null`, never `NaN` | Varies |

## Scenario packs / 场景示例

Cross-market watchlist — Nasdaq tech + HK tech + A-share consumer in one call:

```json
{ "symbols": ["NVDA", "AAPL", "MSFT", "00700", "09988", "600519", "000858"] }
```

Index presets — one click, no symbol hunting:

```json
{ "preset": "global-index" }
```

| Preset | Returns |
|---|---|
| `cn-index` | SSE Composite 上证指数, SZSE Component 深证成指, ChiNext 创业板指 |
| `hk-index` | Hang Seng 恒生指数 |
| `us-index` | Nasdaq 纳斯达克, S&P 500 标普500, Dow 道琼斯 |
| `global-index` | All of the above in one run |

Presets can be combined with extra `symbols` in the same run. Index aliases `HSI`, `IXIC`, `INX`/`SPX`, `DJI` also work as plain symbols.

## Notes and limits

- This is a snapshot tool, not a streaming feed and not a historical-data API.
- Quotes may be delayed depending on the market and source. Check `quoteDate`/`quoteTime` before using a row.
- Prices are in each market's local currency; no FX conversion is applied.
- Corporate actions, suspensions and source outages can make a row stale or unavailable.
- Data only — not investment advice.

## FAQ

**Why did `000001` return a bank instead of an index?**
Bare `000001` is Ping An Bank (Shenzhen). For the SSE Composite Index, pass `sh000001` or `000001.SH`.

**What happens with more than 50 symbols?**
The first 50 unique symbols are processed and a warning is written to the run log. Split larger watchlists into multiple runs.

**Can I schedule it?**
Yes. Use Apify schedules or call the Actor from your own code and read the default dataset as JSON, CSV or Excel.

## Changelog

- 2026-12-18: v0.3.0 — index presets (cn/hk/us/global), A-share limit-up/down prices and suspension flags.
- 2026-12-18: README rewritten — differentiation first, comparison table and scenario packs added.
