export const MAX_SYMBOLS = 50;

export const PRESETS = {
  'cn-index': ['sh000001', '399001.SZ', '399006.SZ'],
  'hk-index': ['HSI'],
  'us-index': ['IXIC', 'INX', 'DJI'],
  'global-index': ['sh000001', '399001.SZ', '399006.SZ', 'HSI', 'IXIC', 'INX', 'DJI'],
};

const INDEX_CODES = new Set(['sh000001','sz399001','sz399006','hkHSI','gb_ixic','gb_inx','gb_dji']);
const INDEX_ALIASES = {
  HSI: ['HSI.HK','HK','HKD','hkHSI'],
  IXIC: ['IXIC','US','USD','gb_ixic'],
  INX: ['INX','US','USD','gb_inx'],
  SPX: ['INX','US','USD','gb_inx'],
  DJI: ['DJI','US','USD','gb_dji'],
};

export function normalizeSymbols(input = {}) {
  const raw = [];
  const collect = (value) => {
    if (Array.isArray(value)) value.forEach(collect);
    else if (value != null) raw.push(...String(value).split(/[\s,;，；]+/));
  };
  const preset = typeof input.preset === 'string' ? input.preset.trim().toLowerCase() : null;
  if (preset && PRESETS[preset]) collect(PRESETS[preset]);
  collect(input.symbols);
  collect(input.symbol);

  const seen = new Set();
  const symbols = [];
  for (const item of raw) {
    const symbol = item.trim();
    if (!symbol) continue;
    const key = symbol.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    symbols.push(symbol);
  }
  return { symbols: symbols.slice(0, MAX_SYMBOLS), truncated: symbols.length > MAX_SYMBOLS, total: symbols.length, preset: preset && PRESETS[preset] ? preset : null, invalidPreset: preset && !PRESETS[preset] ? preset : null };
}

export function mapSymbol(inputSymbol) {
  const raw = String(inputSymbol).trim();
  const s = raw.toUpperCase();

  const suffix = s.match(/^(\d{1,6})\.(SH|SS|SZ|BJ|HK)$/);
  if (suffix && (suffix[2] === 'HK' || suffix[1].length === 6)) {
    const [, digits, exchange] = suffix;
    if (exchange === 'HK') return mapped(raw, digits.padStart(5, '0') + '.HK', 'HK', 'HKD', 'hk' + digits.padStart(5, '0'));
    const prefix = exchange === 'SS' ? 'sh' : exchange.toLowerCase();
    return mapped(raw, `${digits}.${exchange === 'SS' ? 'SH' : exchange}`, 'CN', 'CNY', prefix + digits);
  }

  const prefix = s.match(/^(SH|SZ|BJ)(\d{6})$/);
  if (prefix) return mapped(raw, `${prefix[2]}.${prefix[1]}`, 'CN', 'CNY', prefix[1].toLowerCase() + prefix[2]);

  const hkPrefix = s.match(/^HK(\d{4,5})$/);
  if (hkPrefix) return mapped(raw, hkPrefix[1].padStart(5, '0') + '.HK', 'HK', 'HKD', 'hk' + hkPrefix[1].padStart(5, '0'));

  if (/^\d{6}$/.test(s)) {
    // Beijing codes (43/83/87/88/920...) must be checked before the Shanghai 9xx rule.
    if (/^(4|8|92)/.test(s)) return mapped(raw, `${s}.BJ`, 'CN', 'CNY', 'bj' + s);
    if (/^[69]/.test(s)) return mapped(raw, `${s}.SH`, 'CN', 'CNY', 'sh' + s);
    return mapped(raw, `${s}.SZ`, 'CN', 'CNY', 'sz' + s);
  }

  if (/^\d{4,5}$/.test(s)) return mapped(raw, s.padStart(5, '0') + '.HK', 'HK', 'HKD', 'hk' + s.padStart(5, '0'));

  if (INDEX_ALIASES[s]) { const [n,m,c,code]=INDEX_ALIASES[s]; return mapped(raw,n,m,c,code); }
  if (/^[A-Z][A-Z0-9.-]{0,11}$/.test(s)) return mapped(raw, s, 'US', 'USD', 'gb_' + s.toLowerCase());

  return { input: raw, symbol: raw, normalizedSymbol: null, market: null, currency: null, code: null, instrumentType: null, error: `Unsupported symbol format: ${raw}` };
}

function mapped(input, normalizedSymbol, market, currency, code) {
  return { input, symbol: input, normalizedSymbol, market, currency, code, instrumentType: INDEX_CODES.has(code) ? 'index' : 'stock', error: null };
}

function num(value) {
  if (value == null || value === '' || value === '--') return null;
  const parsed = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : null;
}

function round(value, digits = 4) {
  return value == null ? null : Number(value.toFixed(digits));
}

function baseRecord(m, scrapedAt) {
  return {
    type: 'quote',
    status: 'ok',
    market: m.market,
    symbol: m.symbol,
    normalizedSymbol: m.normalizedSymbol,
    name: null,
    currency: m.currency,
    price: null,
    prevClose: null,
    change: null,
    changePct: null,
    open: null,
    high: null,
    low: null,
    volume: null,
    amount: null,
    instrumentType: m.instrumentType ?? null,
    priceLimitPct: null,
    limitUpPrice: null,
    limitDownPrice: null,
    isLimitUp: null,
    isLimitDown: null,
    isSuspended: null,
    tradingStatus: null,
    quoteDate: null,
    quoteTime: null,
    source: 'sina-finance',
    scrapedAt,
    delayNote: 'Quotes may be delayed; not investment advice.',
  };
}

export function errorRecord(m, scrapedAt, status, message) {
  return { ...baseRecord(m, scrapedAt), status, error: message };
}

export function parseQuote(m, fields, scrapedAt) {
  if (!fields?.length || !fields.some((field) => String(field).trim())) {
    return errorRecord(m, scrapedAt, 'not_found', `No quote returned for ${m.input}. Check the symbol and market suffix.`);
  }

  const record = baseRecord(m, scrapedAt);
  const f = fields;
  if (m.market === 'CN') {
    Object.assign(record, {
      name: f[0] || null, open: num(f[1]), prevClose: num(f[2]), price: num(f[3]),
      high: num(f[4]), low: num(f[5]), volume: num(f[8]), amount: num(f[9]),
      quoteDate: f[30] || null, quoteTime: f[31] || null,
    });
  } else if (m.market === 'HK') {
    Object.assign(record, {
      name: f[1] || f[0] || null, open: num(f[2]), prevClose: num(f[3]),
      high: num(f[4]), low: num(f[5]), price: num(f[6]),
      amount: num(f[11]), volume: num(f[12]),
      quoteDate: f[17] || null, quoteTime: f[18] || null,
    });
  } else if (m.market === 'US') {
    const stamp = String(f[3] || '').trim();
    const [datePart, timePart] = stamp.split(/\s+/);
    Object.assign(record, {
      name: f[0] || null, price: num(f[1]), changePct: num(f[2]),
      quoteDate: datePart || null, quoteTime: timePart || null,
      change: num(f[4]), open: num(f[5]), high: num(f[6]), low: num(f[7]),
      volume: num(f[10]), prevClose: num(f[26]),
    });
  }

  if (m.market === 'CN') {
    const statusCode = String(f[32] ?? '').trim();
    const suspended = statusCode !== '' && statusCode !== '00' ? true
      : (record.price === 0 && !num(f[6]) && !num(f[7]) && !record.volume ? true : false);
    record.isSuspended = record.instrumentType === 'index' ? false : suspended;
    record.tradingStatus = record.isSuspended ? 'suspended' : 'trading';
    if (record.instrumentType !== 'index' && record.prevClose) {
      const digits = m.normalizedSymbol.slice(0, 6);
      const pct = /ST/i.test(record.name || '') ? 5
        : digits.startsWith('688') || digits.startsWith('300') || digits.startsWith('301') ? 20
        : m.normalizedSymbol.endsWith('.BJ') ? 30 : 10;
      record.priceLimitPct = pct;
      record.limitUpPrice = round(record.prevClose * (1 + pct / 100), 2);
      record.limitDownPrice = round(record.prevClose * (1 - pct / 100), 2);
      if (record.price != null) {
        record.isLimitUp = record.price >= record.limitUpPrice - 0.005;
        record.isLimitDown = record.price <= record.limitDownPrice + 0.005;
      }
    }
  }
  if (record.price == null || !record.name || (record.price === 0 && !record.prevClose)) {
    return errorRecord(m, scrapedAt, 'not_found', `No usable quote returned for ${m.input}. Check the symbol and market suffix.`);
  }
  if (record.change == null && record.prevClose) record.change = round(record.price - record.prevClose);
  if (record.changePct == null && record.prevClose) {
    record.changePct = round(((record.price - record.prevClose) / record.prevClose) * 100, 2);
  } else {
    record.changePct = round(record.changePct, 2);
  }
  return record;
}

export function extractFields(text, code) {
  // The source echoes dotted US tickers with underscores in the variable name
  // (request gb_brk.b, response hq_str_gb_brk_b), so try both spellings.
  for (const candidate of [code, code.replace(/[.-]/g, '_')]) {
    const escaped = candidate.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = text.match(new RegExp(`hq_str_${escaped}="([^"]*)"`));
    if (match) return match[1].split(',');
  }
  return [];
}
