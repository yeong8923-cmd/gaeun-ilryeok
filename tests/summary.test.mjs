import test from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../public/js/manseryeok.js';
import { analyzeFree } from '../public/js/analysis.js';
import { buildLocalSummary } from '../public/js/summary.js';
import * as R from '../public/js/render.js';
import { buildShareText, buildShareUrl } from '../public/js/share-card.js';

test('브라우저 무료 요약(buildLocalSummary): 잠금 화면 렌더에 undefined 없음', () => {
  const variants = [
    { cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23', name: '미리보기' },
    { cal: 'lunar', y: 2025, m: 6, d: 15, leap: true, hour: null, minute: null, longCorr: false, jasi: '23', name: '' },
    { cal: 'solar', y: 1967, m: 11, d: 30, hour: 23, minute: 10, longCorr: true, jasi: '00', name: '가나다' }
  ];
  for (const v of variants) {
    const chart = buildChart(v);
    const free = analyzeFree(chart, v.name);
    const summary = buildLocalSummary(chart, free, v.name);
    const ctx = { mode: 'paid_toss', adfitUnitIds: {}, coupangLinks: {} };
    const html = [R.topHTML(summary, ctx), R.freeHTML(summary, ctx), R.lockedHTML(summary), R.shareSectionHTML(summary, ctx), R.footHTML(summary)].join('\n');
    assert.equal(/undefined|NaN|\[object /.test(html), false, `${v.y}-${v.m}-${v.d}`);
    const text = buildShareText(summary, buildShareUrl('https://gaeun-ilryeok.pages.dev', summary.typeKey));
    assert.equal(/undefined|NaN/.test(text), false);
    // 서버 리포트와 무료 필드 일치 확인용 핵심 필드
    assert.ok(summary.zodiac && typeof summary.zodiac.bestName === 'string');
    assert.ok(summary.dm && summary.dm.title && summary.dm.desc);
    assert.ok(summary.freeRoutine && summary.freeRoutine.title);
    assert.equal(summary.chart.pillars.length, chart.hasTime ? 4 : 3);
  }
});
