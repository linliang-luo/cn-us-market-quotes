import { Actor } from 'apify';
import { MAX_SYMBOLS, errorRecord, extractFields, mapSymbol, normalizeSymbols, parseQuote } from './quote.js';

const CHUNK_SIZE = 20;
const TIMEOUT_MS = 10_000;
const MAX_ATTEMPTS = 3;

await Actor.init();
try {
  const input = (await Actor.getInput()) ?? {};
  const { symbols, truncated, total, invalidPreset } = normalizeSymbols(input);
  if (invalidPreset) throw new Error(`Unknown preset: ${invalidPreset}. Use cn-index, hk-index, us-index or global-index.`);
  if (!symbols.length) {
    throw new Error('Provide symbols or preset, e.g. {"symbols":["600519","00700","AAPL"]} or {"preset":"global-index"}');
  }
  if (truncated) console.warn(`Received ${total} unique symbols; only the first ${MAX_SYMBOLS} will be processed.`);

  const mapped = symbols.map(mapSymbol);
  const scrapedAt = new Date().toISOString();
  const records = new Map();

  for (const item of mapped) {
    if (item.error) records.set(item.input, errorRecord(item, scrapedAt, 'invalid_symbol', item.error));
  }

  const valid = mapped.filter((item) => !item.error);
  let successfulChunks = 0;
  for (let start = 0; start < valid.length; start += CHUNK_SIZE) {
    const chunk = valid.slice(start, start + CHUNK_SIZE);
    try {
      const text = await fetchQuotes(chunk);
      successfulChunks += 1;
      for (const item of chunk) records.set(item.input, parseQuote(item, extractFields(text, item.code), scrapedAt));
    } catch (error) {
      console.error(`Quote request failed for ${chunk.map((item) => item.input).join(', ')}: ${error.message}`);
      for (const item of chunk) {
        records.set(item.input, errorRecord(item, scrapedAt, 'source_error', 'Quote source request failed after retries. Please run again later.'));
      }
    }
  }

  if (valid.length && successfulChunks === 0) {
    throw new Error('Quote source is unavailable after retries. Please run again later.');
  }

  const ordered = mapped.map((item) => records.get(item.input));
  await Actor.pushData(ordered);
  const ok = ordered.filter((record) => record.status === 'ok').length;
  console.log(`Pushed ${ordered.length} rows (${ok} ok, ${ordered.length - ok} with status errors).`);
} finally {
  await Actor.exit();
}

async function fetchQuotes(chunk) {
  const url = 'https://hq.sinajs.cn/list=' + chunk.map((item) => item.code).join(',');
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Referer: 'https://finance.sina.com.cn', 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`quote source HTTP ${response.status}`);
      return new TextDecoder('gbk').decode(await response.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (attempt < MAX_ATTEMPTS) await sleep(500 * attempt);
    }
  }
  throw lastError;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
