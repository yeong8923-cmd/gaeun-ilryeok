import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildChart } from '../public/js/manseryeok.js';
import { analyzeFree } from '../public/js/analysis.js';
import { buildLocalSummary } from '../public/js/summary.js';
import { TOPICS, topicByKey, analyzeTopic, analyzeCompat } from '../public/js/topics.js';
import * as R from '../public/js/render.js';

const rawA = { cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0, leap: false, longCorr: false, jasi: '23' };
const rawB = { cal: 'solar', y: 1997, m: 7, d: 2, hour: null, minute: null, leap: false, longCorr: false, jasi: '23' };

function setup(raw, name) {
  const chart = buildChart(raw);
  const free = analyzeFree(chart, name);
  return { chart, free, summary: buildLocalSummary(chart, free, name) };
}

test('통합 운세 메뉴: 신년·연애·재물·직업·궁합 5개, 가격 990~1,900원', () => {
  assert.deepEqual(TOPICS.map(t => t.key), ['newyear', 'love', 'wealth', 'career', 'compat']);
  TOPICS.forEach(t => assert.ok(t.price >= 990 && t.price <= 1900, t.key));
  const html = R.topicMenuHTML('love');
  TOPICS.forEach(t => assert.ok(html.includes('data-topic="' + t.key + '"'), t.key));
  assert.ok(html.includes('기본 무료'));
});

test('주제별 분석: 기존 4영역 점수를 재사용하고 근거 문구가 있다', () => {
  const { chart, free } = setup(rawA, '테스트');
  const map = { love: '애정운', wealth: '재물운', career: '일·학업운' };
  for (const [key, catKey] of Object.entries(map)) {
    const res = analyzeTopic(chart, free, key);
    assert.equal(res.score, free.cats.find(c => c.key === catKey).sc, key);
    assert.ok(res.line.length > 5, key);
    assert.ok(res.points.length >= 2, key);
  }
});

test('궁합: 상대 차트와 비교해 점수·근거를 만들고 결정론적이다', () => {
  const a = setup(rawA, '나');
  const b = setup(rawB, '상대');
  const res = analyzeCompat(a.chart, a.free, b.chart, b.free);
  const again = analyzeCompat(a.chart, a.free, b.chart, b.free);
  assert.equal(res.score, again.score);
  assert.ok(res.score >= 42 && res.score <= 96);
  assert.ok(res.points.length >= 2);
  const html = R.compatResultHTML(res, a.summary, b.summary, {});
  assert.ok(html.includes('궁합'));
  assert.ok(html.includes('서버에 저장하지 않아요'));
  assert.equal(/undefined|NaN/.test(html), false);
});

test('주제 결과 + 잠금 자리: 가격·관심 버튼, 실제 결제 문구 없음', () => {
  const { chart, free, summary } = setup(rawA, '테스트');
  const res = analyzeTopic(chart, free, 'love');
  const html = R.topicResultHTML(res, summary, { topicPrices: { love: 990 } });
  assert.ok(html.includes('연애운'));
  assert.ok(html.includes('₩990'));
  assert.ok(html.includes('data-action="interest"'));
  assert.ok(html.includes('상세 리포트 열리면 알려드릴까요?'));
  assert.ok(html.includes('지금은 결제하지 않아요'));
  assert.equal(/undefined|NaN/.test(html), false);
  /* config 가격이 없으면 기본 가격 사용 */
  assert.equal(R.topicPrice('compat', {}), topicByKey('compat').price);
  assert.equal(R.topicPrice('compat', { topicPrices: { compat: 1500 } }), 1500);
});

test('쿠팡 링크: 검색 주소도 config 한 곳에서 바꿀 수 있고 고지는 유지', () => {
  const it = { nm: '디퓨저', q: '화이트 디퓨저', pr: '', emoji: '🕯️' };
  const def = R.itemLink(it, 'water', 0, {});
  assert.ok(def.url.startsWith('https://www.coupang.com/np/search?q='));
  assert.equal(def.isAffiliate, false);
  const custom = R.itemLink(it, 'water', 0, { coupangSearchBase: 'https://example.com/s?q=' });
  assert.ok(custom.url.startsWith('https://example.com/s?q='));
  const aff = R.itemLink(it, 'water', 0, { coupangLinks: { water: ['https://link.coupang.com/a/x'] } });
  assert.equal(aff.isAffiliate, true);
});
