import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../public/js/render.js';
import { buildDeepReport } from '../functions/_lib/deep.js';
import { buildShareText, buildShareUrl, shareHost } from '../public/js/share-card.js';

const BIRTH = { cal: 'solar', y: 1995, m: 3, d: 14, leap: false, hour: 8, minute: 0, longCorr: false, jasi: '23', name: '미리보기' };
const ctxFree = { mode: 'free_viral', adfitUnitIds: {}, coupangLinks: {} };
const ctxPaid = { mode: 'paid_toss', adfitUnitIds: { landing: 'DAN-abc', resultMid: 'DAN-mid', resultBottom: 'DAN-bot' }, coupangLinks: { water: ['https://link.coupang.com/a/xyz1', '', '', ''] , wood: [], fire: [], earth: [], metal: [] } };

function collect(report, ctx) {
  return [
    R.topHTML(report, ctx), R.freeHTML(report, ctx), R.deepHTML(report, ctx),
    R.shareSectionHTML(report, ctx), R.footHTML(report), R.lockedHTML(report),
    R.planSectionHTML('free_viral'), R.planSectionHTML('paid_toss'),
    R.sajuTableHTML(report), R.elemBarsHTML(report)
  ].join('\n');
}

function assertClean(html, label) {
  assert.equal(/undefined/.test(html), false, `${label}: undefined 포함`);
  assert.equal(/NaN/.test(html), false, `${label}: NaN 포함`);
  assert.equal(/\[object /.test(html), false, `${label}: [object] 포함`);
  assert.equal(/null/.test(html), false, `${label}: null 포함`);
}

test('렌더 결과물에 undefined·NaN·null 없음 (양력/음력/시간모름/보정)', () => {
  const variants = [
    { cal: 'solar', y: 1995, m: 3, d: 14, hour: 8, minute: 0, longCorr: false, jasi: '23', name: '미리보기' },
    { cal: 'solar', y: 1988, m: 12, d: 31, hour: 23, minute: 40, longCorr: true, jasi: '00', name: '' },
    { cal: 'lunar', y: 1976, m: 8, d: 15, leap: true, hour: null, minute: null, longCorr: false, jasi: '23', name: '영희' },
    { cal: 'lunar', y: 2025, m: 6, d: 15, leap: true, hour: 12, minute: 30, longCorr: true, jasi: '23', name: '철수' },
    { cal: 'solar', y: 1940, m: 1, d: 1, hour: 0, minute: 0, longCorr: false, jasi: '23', name: '' },
    { cal: 'solar', y: 2026, m: 12, d: 31, hour: null, minute: null, longCorr: false, jasi: '23', name: '가나다라마바사' }
  ];
  for (const v of variants) {
    for (const mode of ['free_viral', 'paid_toss']) {
      const report = buildDeepReport(v);
      const ctx = Object.assign({}, mode === 'paid_toss' ? ctxPaid : ctxFree);
      const html = collect(report, ctx);
      assertClean(html, `${v.y}-${v.m}-${v.d} ${mode}`);
      assert.ok(R.topHTML(report, ctx).includes('2027 개운력'));
    }
  }
});

test('deepHTML: 12개월 카드 · 개운일 5 · 쉬어갈 날 3 · 루틴 3 · 챌린지 3 · 아이템 4', () => {
  const report = buildDeepReport(BIRTH);
  const html = R.deepHTML(report, ctxFree);
  assert.equal((html.match(/class="month /g) || []).length, 12);
  assert.equal((html.match(/class="day good"/g) || []).length, 5);
  assert.equal((html.match(/class="day caution"/g) || []).length, 3);
  assert.equal((html.match(/class="routine"/g) || []).length, 3);
  assert.equal((html.match(/data-chk/g) || []).length, 3);
  assert.equal((html.match(/class="aff"/g) || []).length, 4);
  assert.ok(html.includes('쿠팡 파트너스 활동의 일환'));
  assert.ok(html.includes('무료 공개'));
  assertClean(html, 'deepHTML');
});

test('쿠팡 링크: 설정되면 제휴 링크(rel=sponsored), 없으면 검색 링크로 연결', () => {
  const report = buildDeepReport(BIRTH);
  const ctx = { mode: 'free_viral', adfitUnitIds: {}, coupangLinks: { water: ['https://link.coupang.com/a/xyz1', '', '', ''] } };
  const html = R.deepHTML(report, ctx);
  const { typeKey, items } = report;
  // 설정된 링크가 있는 유형이면 첫 아이템에 제휴 링크
  if (typeKey === 'water') {
    assert.ok(R.itemHTML(items[0], typeKey, 0, ctx).includes('https://link.coupang.com/a/xyz1'));
    assert.ok(R.itemHTML(items[0], typeKey, 0, ctx).includes('rel="sponsored noopener noreferrer"'));
    assert.ok(R.itemHTML(items[0], typeKey, 0, ctx).includes('쿠팡에서 보기'));
  }
  const fallback = R.itemHTML(items[1], typeKey, 1, ctx);
  assert.ok(fallback.includes('https://www.coupang.com/np/search?q='));
  assert.ok(fallback.includes(encodeURIComponent(items[1].q)));
  assert.ok(fallback.includes('쿠팡에서 찾아보기'));
  assert.ok(html.includes('rel="sponsored ') || html.includes('np/search?q='));
  assertClean(html, 'coupangHTML');
});

test('AdFit 슬롯: 단위 ID가 있으면 ins 태그, 없으면 플레이스홀더', () => {
  const withIds = R.adSlotHTML('resultMid', '광고', { adfitUnitIds: { resultMid: 'DAN-123456' } });
  assert.ok(withIds.includes('<ins class="kakao_ad_area"'));
  assert.ok(withIds.includes('data-ad-unit="DAN-123456"'));
  assert.ok(withIds.includes('data-ad-width="320"'));
  const without = R.adSlotHTML('resultMid', '광고 영역 · 320×100', { adfitUnitIds: {} });
  assert.ok(without.includes('class="ad-slot"'));
  assert.ok(without.includes('320×100'));
  assert.ok(without.includes('<span class="ad-k">AD</span>'));
  // 랜딩/결과 중간/결과 하단 3슬롯
  const report = buildDeepReport(BIRTH);
  assert.ok(R.freeHTML(report, ctxPaid).includes('data-ad="resultMid"'));
  assert.ok(R.deepHTML(report, ctxPaid).includes('data-ad="resultBottom"'));
});

test('paid_toss 잠금 미리보기: 실제 데이터(개운일·점수)를 노출하지 않는다', () => {
  const report = buildDeepReport(BIRTH);
  const locked = R.lockedHTML(report);
  assert.ok(locked.includes('잠김'));
  assert.ok(locked.includes('₩4,900'));
  for (const d of report.luckyDays) assert.equal(locked.includes(d.iso), false, `잠금 화면에 실제 개운일 ${d.iso} 노출`);
  for (const m of report.months) {
    if (m.note) assert.equal(locked.includes(m.note), false, `잠금 화면에 실제 월별 문구 노출: ${m.note}`);
  }
  assertClean(locked, 'lockedHTML');
});

test('생년월일 요약: 양력/음력/시간 모름/보정 표기', () => {
  assert.equal(R.birthSummary(buildDeepReport(BIRTH)), '양력 1995.03.14 · 08:00생');
  const lunar = buildDeepReport({ cal: 'lunar', y: 1995, m: 3, d: 14, hour: null, minute: null, longCorr: false, jasi: '23', name: '' });
  assert.ok(R.birthSummary(lunar).startsWith('음력 1995.03.14 → 양력 1995.04.13 · 시간 모름'));
  const corr = buildDeepReport({ cal: 'solar', y: 1995, m: 3, d: 14, hour: 23, minute: 10, longCorr: true, jasi: '23', name: '' });
  assert.ok(R.birthSummary(corr).includes('23:10생(서울 보정 22:40)'));
  const leap = buildDeepReport({ cal: 'lunar', y: 2025, m: 6, d: 15, leap: true, hour: 9, minute: 0, longCorr: false, jasi: '23', name: '' });
  assert.ok(R.birthSummary(leap).includes('음력 2025.06.15 (윤달) → 양력 2025.08.08'));
});

test('랜딩 모드 블록: free_viral은 전면 무료 안내, paid_toss는 가격 안내', () => {
  const free = R.planSectionHTML('free_viral');
  assert.ok(free.includes('전면 무료'));
  assert.ok(free.includes('개운일 5일'));
  assert.equal(free.includes('₩4,900'), false);
  const paid = R.planSectionHTML('paid_toss');
  assert.ok(paid.includes('₩4,900'));
  assert.ok(paid.includes('무료'));
});

test('공유 문구·링크', () => {
  const report = buildDeepReport(BIRTH);
  const url = buildShareUrl('https://gaeun-ilryeok.pages.dev/', 'water');
  assert.equal(url, 'https://gaeun-ilryeok.pages.dev/?ref=water');
  const text = buildShareText(report, url);
  assert.ok(text.includes('2027 정미년, 내 개운력은 ' + report.score + '점'));
  assert.ok(text.includes(report.type.name));
  assert.ok(text.includes(url));
  assert.equal(shareHost('https://gaeun-ilryeok.pages.dev/path'), 'gaeun-ilryeok.pages.dev');
  assert.equal(shareHost('not a url'), 'gaeun-ilryeok.pages.dev');
});
