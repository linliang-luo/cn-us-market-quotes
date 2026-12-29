import assert from 'node:assert/strict';
import test from 'node:test';
import { extractFields, mapSymbol, normalizeSymbols, parseQuote } from '../src/quote.js';

const now = '2026-12-17T00:00:00.000Z';

test('normalizes string input, separators and duplicates', () => {
  assert.deepEqual(normalizeSymbols({ symbols: '600519, AAPL;600519 00700' }).symbols, ['600519', 'AAPL', '00700']);
  assert.deepEqual(normalizeSymbols({ symbol: 'NVDA' }).symbols, ['NVDA']);
});

test('maps CN, HK, US and explicit exchange formats', () => {
  assert.equal(mapSymbol('600519').code, 'sh600519');
  assert.equal(mapSymbol('000001').normalizedSymbol, '000001.SZ');
  assert.equal(mapSymbol('sh000001').normalizedSymbol, '000001.SH');
  assert.equal(mapSymbol('920001').normalizedSymbol, '920001.BJ');
  assert.equal(mapSymbol('700.HK').code, 'hk00700');
  assert.equal(mapSymbol('brk.b').code, 'gb_brk.b');
  assert.equal(mapSymbol('???').error.startsWith('Unsupported'), true);
});

test('parses a CN quote into the unified schema', () => {
  const fields = Array(32).fill('');
  Object.assign(fields, { 0: '贵州茅台', 1: '1500', 2: '1490', 3: '1512', 4: '1520', 5: '1495', 8: '12345', 9: '18600000', 30: '2026-12-17', 31: '15:00:00' });
  const record = parseQuote(mapSymbol('600519'), fields, now);
  assert.equal(record.status, 'ok');
  assert.equal(record.currency, 'CNY');
  assert.equal(record.change, 22);
  assert.equal(record.changePct, 1.48);
});

test('parses HK and US quotes and preserves source timestamps', () => {
  const hk = Array(19).fill('');
  Object.assign(hk, { 0: 'TENCENT', 1: '腾讯控股', 2: '340', 3: '338', 4: '345', 5: '339', 6: '343', 11: '1000000', 12: '3000', 17: '2026/12/17', 18: '16:08:00' });
  assert.equal(parseQuote(mapSymbol('00700'), hk, now).currency, 'HKD');

  const us = Array(27).fill('');
  Object.assign(us, { 0: '苹果', 1: '326.57', 2: '1.25', 3: '2026-12-16 16:00:00', 4: '4.03', 5: '323', 6: '328', 7: '322', 10: '50000000', 26: '322.54' });
  const record = parseQuote(mapSymbol('AAPL'), us, now);
  assert.equal(record.quoteDate, '2026-12-16');
  assert.equal(record.quoteTime, '16:00:00');
  assert.equal(record.prevClose, 322.54);
});

test('returns not_found instead of NaN fields and extracts dotted codes', () => {
  const record = parseQuote(mapSymbol('ZZZZ'), [''], now);
  assert.equal(record.status, 'not_found');
  assert.equal(record.price, null);
  assert.deepEqual(extractFields('var hq_str_gb_brk_b="伯克希尔,1";', 'gb_brk.b'), ['伯克希尔', '1']);
});

test('presets expand and index aliases map', () => {
  assert.deepEqual(normalizeSymbols({ preset: 'cn-index' }).symbols, ['sh000001', '399001.SZ', '399006.SZ']);
  assert.equal(normalizeSymbols({ preset: 'global-index', symbols: ['AAPL'] }).symbols.length, 8);
  assert.equal(normalizeSymbols({ preset: 'nope' }).invalidPreset, 'nope');
  assert.equal(mapSymbol('HSI').code, 'hkHSI');
  assert.equal(mapSymbol('IXIC').instrumentType, 'index');
  assert.equal(mapSymbol('sh000001').instrumentType, 'index');
});

test('CN limit prices, limit-up flag and suspension', () => {
  const f = Array(33).fill('0');
  Object.assign(f, { 0: '平安银行', 1: '11', 2: '10', 3: '11', 4: '11', 5: '10', 6: '11', 7: '11', 8: '100', 9: '1100', 30: '2026-12-18', 31: '15:00:00', 32: '00' });
  const r = parseQuote(mapSymbol('000001'), f, now);
  assert.equal(r.priceLimitPct, 10);
  assert.equal(r.limitUpPrice, 11);
  assert.equal(r.limitDownPrice, 9);
  assert.equal(r.isLimitUp, true);
  assert.equal(r.isSuspended, false);
  const g = Array(33).fill('0');
  Object.assign(g, { 0: '停牌股', 2: '10', 30: '2026-12-18', 31: '15:00:00', 32: '01' });
  const sr = parseQuote(mapSymbol('600000'), g, now);
  assert.equal(sr.isSuspended, true);
  assert.equal(sr.tradingStatus, 'suspended');
  const idx = Array(33).fill('0');
  Object.assign(idx, { 0: '上证指数', 1: '3600', 2: '3590', 3: '3611', 8: '100', 30: '2026-12-18', 31: '15:00:00', 32: '00' });
  const ir = parseQuote(mapSymbol('sh000001'), idx, now);
  assert.equal(ir.instrumentType, 'index');
  assert.equal(ir.limitUpPrice, null);
});
