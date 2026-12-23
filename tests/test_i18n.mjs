import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  SUPPORTED_LOCALES,
  MESSAGES,
  WEEKDAYS,
  MONTHS,
  normalizeLocale,
  resolveLocale,
  getLang,
  setLang,
  t,
  getWeekdayName,
  getMonthLabel,
  getServiceLabel,
  getServiceShortName,
  getServiceDesc,
  getLangToggleLabel,
} from '../public/js/i18n.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');

function extractPlaceholders(str) {
  const matches = String(str).match(/\{[a-zA-Z0-9_]+\}/g) || [];
  return [...new Set(matches)].sort();
}

test('i18n dictionaries have 100% key parity, non-empty values, identical placeholders, and zero stray Chinese in EN', () => {
  assert.deepEqual(SUPPORTED_LOCALES, ['zh-CN', 'en']);
  const zhKeys = Object.keys(MESSAGES['zh-CN']).sort();
  const enKeys = Object.keys(MESSAGES.en).sort();

  assert.ok(zhKeys.length >= 100, `Expected comprehensive dictionary, got ${zhKeys.length} keys`);
  assert.deepEqual(enKeys, zhKeys, 'zh-CN and en dictionaries must have identical key sets');

  for (const key of zhKeys) {
    const zhVal = MESSAGES['zh-CN'][key];
    const enVal = MESSAGES.en[key];
    assert.equal(typeof zhVal, 'string', `zh-CN[${key}] must be a string`);
    assert.equal(typeof enVal, 'string', `en[${key}] must be a string`);
    assert.ok(zhVal.trim().length > 0, `zh-CN[${key}] must not be empty`);
    assert.ok(enVal.trim().length > 0, `en[${key}] must not be empty`);

    assert.ok(
      !/[\u4e00-\u9fff]/.test(enVal),
      `en[${key}] must not contain Chinese characters: ${enVal}`
    );

    assert.deepEqual(
      extractPlaceholders(enVal),
      extractPlaceholders(zhVal),
      `Placeholder mismatch for "${key}": zh="${zhVal}" vs en="${enVal}"`
    );
  }
});

test('weekdays, months, and service catalog helpers cover both locales cleanly', () => {
  assert.equal(WEEKDAYS['zh-CN'].length, 7);
  assert.equal(WEEKDAYS.en.length, 7);
  assert.equal(MONTHS['zh-CN'].length, 12);
  assert.equal(MONTHS.en.length, 12);

  for (let i = 0; i < 7; i++) {
    assert.ok(!/[\u4e00-\u9fff]/.test(getWeekdayName(i, 'en')));
  }
  for (let m = 1; m <= 12; m++) {
    assert.ok(!/[\u4e00-\u9fff]/.test(getMonthLabel(m, 'en')));
    assert.ok(getMonthLabel(m, 'zh-CN').endsWith('月'));
  }

  const builtInIds = ['rustdesk-hbbr', 'rustdesk-hbbs', 'easytier', 'xray-intranet', 'ssh', 'other'];
  for (const id of builtInIds) {
    const enLabel = getServiceLabel({ id }, 'en');
    const enShort = getServiceShortName({ id }, 'en');
    const enDesc = getServiceDesc({ id }, 'en');
    const zhLabel = getServiceLabel({ id }, 'zh-CN');
    const zhDesc = getServiceDesc({ id }, 'zh-CN');

    assert.ok(enLabel && !/[\u4e00-\u9fff]/.test(enLabel), `EN label for ${id} leaked Chinese`);
    assert.ok(enShort && !/[\u4e00-\u9fff]/.test(enShort), `EN short for ${id} leaked Chinese`);
    assert.ok(enDesc && !/[\u4e00-\u9fff]/.test(enDesc), `EN desc for ${id} leaked Chinese`);
    assert.ok(zhLabel && zhDesc);
  }

  // Fallback for custom service IDs
  assert.equal(getServiceLabel({ id: 'custom-svc', label: 'Custom Proxy' }, 'en'), 'Custom Proxy');
  assert.equal(getServiceDesc({ id: 'custom-svc', desc: 'Custom description' }, 'en'), 'Custom description');
});

test('normalizeLocale and resolveLocale honor ?lang= > localStorage > navigator.language', () => {
  assert.equal(normalizeLocale('zh'), 'zh-CN');
  assert.equal(normalizeLocale('zh-CN'), 'zh-CN');
  assert.equal(normalizeLocale('zh_TW'), 'zh-CN');
  assert.equal(normalizeLocale('en'), 'en');
  assert.equal(normalizeLocale('en-US'), 'en');
  assert.equal(normalizeLocale('de-DE'), null);
  assert.equal(normalizeLocale(''), null);

  assert.equal(resolveLocale({ search: '?lang=en', stored: 'zh-CN', navigatorLang: 'zh-CN' }), 'en');
  assert.equal(resolveLocale({ search: '?foo=1&lang=zh-CN', stored: 'en', navigatorLang: 'en-US' }), 'zh-CN');
  assert.equal(resolveLocale({ search: '?lang=zh', stored: 'en', navigatorLang: 'en-US' }), 'zh-CN');
  assert.equal(resolveLocale({ search: '?lang=invalid', stored: 'zh-CN', navigatorLang: 'en-US' }), 'zh-CN');
  assert.equal(resolveLocale({ search: '', stored: 'en', navigatorLang: 'zh-CN' }), 'en');
  assert.equal(resolveLocale({ search: '', stored: null, navigatorLang: 'zh-CN' }), 'zh-CN');
  assert.equal(resolveLocale({ search: '', stored: null, navigatorLang: 'en-US' }), 'en');
  assert.equal(resolveLocale({ search: '', stored: null, navigatorLang: '' }), 'en');
});

test('single-button lang toggle label and t() interpolation work in both locales', () => {
  const prev = getLang();
  try {
    setLang('en');
    assert.equal(getLangToggleLabel(), '中文');
    assert.equal(t('kpi.liveTag', { mbps: 30 }), 'Cap 30 Mbps');
    assert.equal(t('header.statusLive'), 'Live');

    setLang('zh-CN');
    assert.equal(getLangToggleLabel(), 'EN');
    assert.equal(t('kpi.liveTag', { mbps: 30 }), '峰值 30 Mbps');
    assert.equal(t('header.statusLive'), '实时连接');
  } finally {
    setLang(prev);
  }
});

test('index.html references valid i18n keys and uses single-button lang & theme toggles', () => {
  const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g)) {
    keys.add(m[1]);
  }
  assert.ok(keys.size >= 30, `Expected >= 30 data-i18n attributes in index.html, found ${keys.size}`);
  for (const key of keys) {
    assert.ok(key in MESSAGES['zh-CN'], `Missing zh-CN key referenced in index.html: ${key}`);
    assert.ok(key in MESSAGES.en, `Missing en key referenced in index.html: ${key}`);
  }

  assert.match(html, /<button[^>]*id="langBtn"[^>]*>中文<\/button>/);
  assert.match(html, /<button[^>]*id="themeBtn"[^>]*>/);
  assert.ok(!html.includes('data-lang-opt='), 'Language toggle must be a single button, not segmented');
  assert.ok(!html.includes('data-theme-opt='), 'Theme toggle must be a single icon button, not segmented');
});
